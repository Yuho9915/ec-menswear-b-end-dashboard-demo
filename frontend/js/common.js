/* ============================================================
   全局工具函数 & API 封装
============================================================ */

const API_BASE = 'http://127.0.0.1:5000/api';

// ── Token 管理 ──────────────────────────────────────────────
const Auth = {
  get token()    { return localStorage.getItem('token') || ''; },
  get username() { return localStorage.getItem('username') || ''; },
  get role()     { return localStorage.getItem('role') || ''; },
  get roleKey()  { return localStorage.getItem('role_key') || ''; },
  save(data) {
    localStorage.setItem('token',    data.token);
    localStorage.setItem('username', data.username);
    localStorage.setItem('role',     data.role);
    localStorage.setItem('role_key', data.role_key);
  },
  clear() {
    ['token','username','role','role_key'].forEach(k => localStorage.removeItem(k));
  },
  isLoggedIn() { return !!this.token; },
  isAdmin()    { return this.roleKey === 'admin'; },
  isSensitive(){ return ['admin','manager','analyst'].includes(this.roleKey); },
};

// ── HTTP 请求封装 ────────────────────────────────────────────
async function request(path, opts = {}) {
  const url = API_BASE + path + (opts.params ? '?' + new URLSearchParams(opts.params).toString() : '');
  try {
    const res = await fetch(url, {
      method: opts.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Token': Auth.token,
        ...(opts.headers || {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const json = await res.json();
    if (json.code === 401) {
      Auth.clear();
      location.href = '../index.html';
      return null;
    }
    return json;
  } catch (e) {
    Toast.show('网络请求失败，请检查后台服务是否启动', 'error');
    return null;
  }
}

// ── Toast 通知 ───────────────────────────────────────────────
const Toast = {
  container: null,
  init() {
    if (!this.container) {
      this.container = document.createElement('div');
      this.container.className = 'toast-wrap';
      document.body.appendChild(this.container);
    }
  },
  show(msg, type = 'info', duration = 3000) {
    this.init();
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    this.container.appendChild(el);
    setTimeout(() => el.remove(), duration);
  },
};

// ── 日期工具 ─────────────────────────────────────────────────
const DateUtil = {
  fmt(d) {
    return d instanceof Date
      ? d.toISOString().slice(0, 10)
      : d;
  },
  today()     { return this.fmt(new Date()); },
  yesterday() { const d = new Date(); d.setDate(d.getDate()-1); return this.fmt(d); },
  daysAgo(n)  { const d = new Date(); d.setDate(d.getDate()-n); return this.fmt(d); },
  monthStart(){
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`;
  },
  lastMonthRange() {
    const d = new Date();
    const y = d.getFullYear(), m = d.getMonth();
    const start = new Date(y, m-1, 1), end = new Date(y, m, 0);
    return { start: this.fmt(start), end: this.fmt(end) };
  },
  quarterStart() {
    const d = new Date();
    const q = Math.floor(d.getMonth()/3);
    return `${d.getFullYear()}-${String(q*3+1).padStart(2,'0')}-01`;
  },
  yearStart() { return `${new Date().getFullYear()}-01-01`; },
};

// ── 筛选器状态 ───────────────────────────────────────────────
const Filter = {
  start: DateUtil.daysAgo(6),
  end:   DateUtil.today(),
  compare: false,
  preset: '7d',

  apply(preset) {
    this.preset = preset;
    const t = DateUtil.today();
    switch(preset) {
      case 'today':   this.start = t;                    this.end = t; break;
      case 'yesterday': this.start = DateUtil.yesterday(); this.end = DateUtil.yesterday(); break;
      case '7d':      this.start = DateUtil.daysAgo(6);  this.end = t; break;
      case '30d':     this.start = DateUtil.daysAgo(29); this.end = t; break;
      case 'month':   this.start = DateUtil.monthStart(); this.end = t; break;
      case 'lmonth':  { const r = DateUtil.lastMonthRange(); this.start=r.start; this.end=r.end; break; }
      case 'quarter': this.start = DateUtil.quarterStart(); this.end = t; break;
      case 'year':    this.start = DateUtil.yearStart();   this.end = t; break;
    }
    localStorage.setItem('filter_start', this.start);
    localStorage.setItem('filter_end',   this.end);
    localStorage.setItem('filter_preset', this.preset);
  },

  restore() {
    this.start  = localStorage.getItem('filter_start')  || DateUtil.daysAgo(6);
    this.end    = localStorage.getItem('filter_end')    || DateUtil.today();
    this.preset = localStorage.getItem('filter_preset') || '7d';
  },

  params() { return { start: this.start, end: this.end }; },
};

// ── 权限检查 ─────────────────────────────────────────────────
function requireLogin() {
  if (!Auth.isLoggedIn()) {
    location.href = '../index.html';
    return false;
  }
  return true;
}

function renderRoleBar() {
  const bar = document.getElementById('role-bar');
  if (!bar) return;
  const accessMap = {
    admin:      '全部数据（含敏感数据）',
    manager:    '全部看板，含销售成本',
    operator:   '基础运营数据，不含成本/毛利',
    wh_manager: '仓库全数据',
    wh_staff:   '基础仓库数据',
    analyst:    '全部数据分析权限',
  };
  bar.innerHTML = `
    <span>当前角色：</span>
    <span class="tag">${Auth.role} · ${Auth.username}</span>
    <span>可访问数据：</span>
    <span class="tag">${accessMap[Auth.roleKey] || '基础数据'}</span>
    ${Auth.isAdmin() ? '<span class="tag" style="color:var(--danger)">⚡ 管理员权限</span>' : ''}
  `;
}

function renderNavbar(active) {
  const nav = document.getElementById('navbar');
  if (!nav) return;
  const isHttp = location.protocol !== 'file:';
  const inPages = location.pathname.replace(/\\\\/g, '/').includes('/pages/');
  function pageHref(page) {
    if (isHttp) return '/frontend/pages/' + page;
    return inPages ? page : 'frontend/pages/' + page;
  }
  function rootHref() {
    if (isHttp) return '/';
    return inPages ? '../index.html' : 'index.html';
  }
  const links = [
    { key: 'overview',  label: '📊 核心数据', page: 'overview.html' },
    { key: 'product',   label: '👕 商品看板', page: 'product.html' },
    { key: 'warehouse', label: '🏭 仓库看板', page: 'warehouse.html' },
    { key: 'user',      label: '👤 用户看板', page: 'user.html' },
  ];
  nav.innerHTML = `
    <a class="navbar-brand" href="${rootHref()}" style="text-decoration:none">📦 男装数据看板 DEMO</a>
    <nav class="navbar-nav">
      ${links.map(l => `<a href="${pageHref(l.page)}" class="${l.key===active?'active':''}"> ${l.label}</a>`).join('')}
    </nav>
    <div class="navbar-right">
      <a href="${pageHref('logs.html')}">📋 操作日志</a>
      <a href="${pageHref('help.html')}">❓ 帮助中心</a>
      <span class="role-badge">${Auth.role}</span>
      <a onclick="logout()" style="cursor:pointer">退出</a>
    </div>
  `;
}

function logout() {
  Auth.clear();
  if (location.protocol !== 'file:') {
    location.href = '/';
  } else {
    location.href = location.pathname.includes('/pages/') || location.pathname.includes('\\pages\\') ? '../index.html' : 'index.html';
  }
}

// ── 筛选栏渲染 ──────────────────────────────────────────────
function renderFilterBar(onConfirm) {
  const bar = document.getElementById('filter-bar');
  if (!bar) return;
  const presets = [
    ['today','今日'],['yesterday','昨日'],['7d','近7天'],['30d','近30天'],
    ['month','本月'],['lmonth','上月'],['quarter','本季度'],['year','本年度'],
  ];
  bar.innerHTML = `
    ${presets.map(([k,l]) => `<button class="filter-btn ${Filter.preset===k?'active':''}" onclick="applyPreset('${k}')">${l}</button>`).join('')}
    <input class="filter-input" type="date" id="f-start" value="${Filter.start}" max="${DateUtil.today()}">
    <span class="filter-sep">~</span>
    <input class="filter-input" type="date" id="f-end"   value="${Filter.end}"  max="${DateUtil.today()}">
    <label class="compare-label"><input type="checkbox" id="f-compare" ${Filter.compare?'checked':''}> 同期对比</label>
    <button class="btn btn-primary btn-sm" onclick="confirmFilter()">确认</button>
    <div class="spacer"></div>
    <button class="btn btn-outline btn-sm" onclick="showExportModal()">⬇ 导出数据</button>
    ${Auth.isAdmin() ? '<button class="btn btn-outline btn-sm" onclick="showExportModal(true)">📦 导出汇总</button>' : ''}
  `;
  window._onFilterConfirm = onConfirm;
}

function applyPreset(key) {
  Filter.apply(key);
  renderFilterBar(window._onFilterConfirm);
  if (window._onFilterConfirm) window._onFilterConfirm();
}

function confirmFilter() {
  const s = document.getElementById('f-start')?.value;
  const e = document.getElementById('f-end')?.value;
  Filter.compare = document.getElementById('f-compare')?.checked || false;
  if (s && e) {
    if (s > e) { Toast.show('开始日期不能晚于结束日期', 'error'); return; }
    Filter.start = s; Filter.end = e; Filter.preset = 'custom';
    localStorage.setItem('filter_start', s);
    localStorage.setItem('filter_end', e);
  }
  if (window._onFilterConfirm) window._onFilterConfirm();
  Toast.show('筛选条件已更新', 'success');
}

// ── 导出弹窗 ─────────────────────────────────────────────────
function showExportModal(summary = false) {
  document.getElementById('export-modal').classList.add('show');
  document.getElementById('export-summary-flag').value = summary ? '1' : '0';
}
function closeExportModal() {
  document.getElementById('export-modal').classList.remove('show');
  document.getElementById('export-pwd').value = '';
}
async function doExport() {
  const pwd = document.getElementById('export-pwd').value;
  const fmt = document.querySelector('input[name="export-fmt"]:checked')?.value || 'json';
  const summary = document.getElementById('export-summary-flag').value === '1';
  if (!pwd) { Toast.show('请输入登录密码进行身份验证', 'error'); return; }
  // 简单验证：重新请求登录接口
  const res = await request('/login', { method: 'POST', body: { username: Auth.username, password: pwd } });
  if (!res || res.code !== 200) { Toast.show('密码错误，请重新输入', 'error'); return; }
  const result = await request('/export', { params: { ...Filter.params(), format: fmt, board: summary ? 'all' : 'current' } });
  if (result && result.code === 200) {
    Toast.show('数据导出成功（DEMO模式）', 'success');
    closeExportModal();
  }
}

// ── 权限弹窗 ─────────────────────────────────────────────────
function showPermModal(msg = '') {
  const el = document.getElementById('perm-modal');
  if (!el) return;
  document.getElementById('perm-msg').textContent = msg || `当前角色「${Auth.role}」无权查看此数据`;
  el.classList.add('show');
}
function closePermModal() {
  document.getElementById('perm-modal')?.classList.remove('show');
}

// ── ECharts 图表初始化工具 ──────────────────────────────────
function initChart(id) {
  const el = document.getElementById(id);
  if (!el) return null;
  const existing = echarts.getInstanceByDom(el);
  if (existing) existing.dispose();
  return echarts.init(el);
}

// ── 数字格式化 ───────────────────────────────────────────────
function fmtMoney(v) {
  if (v === '***') return '***';
  const n = Number(v);
  if (n >= 10000) return (n/10000).toFixed(1) + '万';
  return n.toLocaleString();
}
function fmtPct(v) {
  if (v === '***') return '***';
  return (Number(v)*100).toFixed(2) + '%';
}
function fmtNum(v) {
  if (v === '***') return '***';
  return Number(v).toLocaleString();
}
