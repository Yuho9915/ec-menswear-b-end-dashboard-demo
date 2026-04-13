// 商品看板逻辑
if (!requireLogin()) throw new Error('not logged in');
Filter.restore();
renderNavbar('product');
renderRoleBar();
renderFilterBar(loadAll);

let rankAsc = false;
let _rankData = [];

async function loadAll() {
  await Promise.all([loadRank(), loadCategory(), loadWarnings(), loadActiveRate(), loadPromo(), loadRefund()]);
  renderProductTable();
}

// ── 商品销量排行 ────────────────────────────────────────────
async function loadRank() {
  const res = await request('/products/rank');
  if (!res) return;
  _rankData = res.data;
  renderRankChart();
}

function renderRankChart() {
  const data = _rankData.slice(0, 10);
  const sorted = rankAsc ? [...data].reverse() : [...data];
  const chart = initChart('chart-rank');
  chart.setOption({
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: params => {
        const p = params[0];
        const item = sorted[sorted.length - 1 - p.dataIndex];
        return `${item.name}<br/>销量: <b>${item.sold}</b> 件<br/>售价: ¥${item.price}<br/>库存: ${item.stock} 件`;
      }
    },
    grid: { top: 10, right: 80, bottom: 10, left: 10, containLabel: true },
    xAxis: { type: 'value', axisLabel: { fontSize: 11 } },
    yAxis: {
      type: 'category',
      data: sorted.map(p => p.name).reverse(),
      axisLabel: { fontSize: 11, width: 90, overflow: 'truncate' }
    },
    series: [{
      name: '销量',
      type: 'bar',
      data: sorted.map(p => p.sold).reverse(),
      itemStyle: {
        color: params => {
          const colors = ['#1E40AF','#1E40AF','#2d54c7','#3B82F6','#3B82F6','#4f90f8','#60A5FA','#74b5fb','#93C5FD','#BFDBFE'];
          return colors[params.dataIndex] || '#BFDBFE';
        }
      },
      barMaxWidth: 28,
      label: { show: true, position: 'right', fontSize: 11, formatter: '{c} 件' }
    }]
  });
  window.addEventListener('resize', () => chart.resize());
}

function toggleRankSort() {
  rankAsc = !rankAsc;
  renderRankChart();
  Toast.show(rankAsc ? '已切换为升序' : '已切换为降序', 'info');
}

// ── 类目销售额占比 ──────────────────────────────────────────
async function loadCategory() {
  const res = await request('/products/category');
  if (!res) return;
  const data = res.data;
  const colors = ['#1E40AF','#3B82F6','#60A5FA','#93C5FD','#BFDBFE','#DBEAFE'];
  const chart = initChart('chart-category');
  chart.setOption({
    tooltip: {
      trigger: 'item',
      formatter: p => {
        const item = data.find(d => d.category === p.name);
        const profitTip = Auth.isSensitive()
          ? `<br/>毛利率: ${(item.profit_rate * 100).toFixed(1)}%`
          : '<br/>毛利率: <span style="color:#9CA3AF">🔒 权限不足</span>';
        return `${p.name}<br/>销售额占比: ${(p.percent).toFixed(1)}%${profitTip}<br/>库存: ${item.stock} 件`;
      }
    },
    legend: { bottom: 0, textStyle: { fontSize: 11 } },
    series: [{
      name: '类目占比',
      type: 'pie',
      radius: ['38%', '68%'],
      center: ['50%', '44%'],
      data: data.map((item, i) => ({
        name: item.category,
        value: item.sales,
        itemStyle: { color: colors[i % colors.length] }
      })),
      label: {
        formatter: '{b}\n{d}%',
        fontSize: 11
      },
      emphasis: { itemStyle: { shadowBlur: 8, shadowColor: 'rgba(0,0,0,.15)' } }
    }]
  });
  window.addEventListener('resize', () => chart.resize());
}

// ── 库存预警 ────────────────────────────────────────────────
async function loadWarnings() {
  const res = await request('/products/warning');
  if (!res) return;
  const warnings = res.data;
  const el = document.getElementById('warning-list');
  if (!warnings.length) {
    el.innerHTML = '<div style="color:var(--muted);font-size:13px;padding:12px 0">✅ 当前无库存预警</div>';
    return;
  }
  el.innerHTML = warnings.map(w => `
    <div class="warning-item ${w.level}">
      <span class="warning-icon">${w.level === 'red' ? '🚨' : '⚠️'}</span>
      <div class="warning-content">
        <div class="name">${w.name} <span class="type" style="margin-left:6px">${w.type}</span></div>
        <div class="msg">${w.msg}</div>
        <div style="font-size:11px;color:var(--muted);margin-top:2px">类目：${w.category} · 当前库存：${w.stock} 件</div>
      </div>
    </div>
  `).join('');
}

// ── 商品动销率 ──────────────────────────────────────────────
function loadActiveRate() {
  const cats  = ['T恤', '衬衫', '裤子', '卫衣', '毛衣'];
  const rates = [0.91, 0.84, 0.78, 0.70, 0.62];
  const chart = initChart('chart-active');
  chart.setOption({
    tooltip: {
      trigger: 'axis',
      formatter: params => `${params[0].name}<br/>动销率: ${(params[0].value * 100).toFixed(1)}%`
    },
    grid: { top: 16, right: 16, bottom: 24, left: 56 },
    xAxis: { type: 'category', data: cats, axisLabel: { fontSize: 11 } },
    yAxis: {
      type: 'value',
      min: 0, max: 1,
      axisLabel: { formatter: v => (v * 100).toFixed(0) + '%', fontSize: 11 }
    },
    series: [{
      name: '动销率',
      type: 'bar',
      data: rates,
      itemStyle: {
        color: params => rates[params.dataIndex] < 0.7 ? '#EF4444' : '#1E40AF'
      },
      barMaxWidth: 36,
      label: {
        show: true, position: 'top',
        formatter: p => (p.value * 100).toFixed(1) + '%',
        fontSize: 11
      }
    }]
  });
  window.addEventListener('resize', () => chart.resize());
}

// ── 促销效果分析 ────────────────────────────────────────────
function loadPromo() {
  const promoTypes = ['满减活动', '折扣活动', '赠品活动'];
  const salesLift  = [38, 52, 24];  // 销售额提升率 %
  const roi        = [2.8, 3.5, 1.9]; // ROI
  const chart = initChart('chart-promo');
  chart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { data: ['销售额提升率(%)', 'ROI'], bottom: 0, textStyle: { fontSize: 11 } },
    grid: { top: 16, right: 50, bottom: 36, left: 50 },
    xAxis: { type: 'category', data: promoTypes, axisLabel: { fontSize: 11 } },
    yAxis: [
      { type: 'value', name: '提升率%', axisLabel: { fontSize: 10 } },
      { type: 'value', name: 'ROI', axisLabel: { fontSize: 10 }, splitLine: { show: false } }
    ],
    series: [
      {
        name: '销售额提升率(%)',
        type: 'bar',
        data: salesLift,
        itemStyle: { color: '#1E40AF' },
        barMaxWidth: 32,
        label: { show: true, position: 'top', formatter: '{c}%', fontSize: 11 }
      },
      {
        name: 'ROI',
        type: 'line',
        yAxisIndex: 1,
        data: roi,
        lineStyle: { color: '#F59E0B', width: 2 },
        symbol: 'circle', symbolSize: 7,
        itemStyle: { color: '#F59E0B' },
        label: { show: true, position: 'top', formatter: '{c}x', fontSize: 11 }
      }
    ]
  });
  window.addEventListener('resize', () => chart.resize());
}

// ── 商品明细表 ──────────────────────────────────────────────
async function renderProductTable() {
  const res = await request('/products/rank');
  if (!res) return;
  const data = res.data;
  const tbody = document.getElementById('product-tbody');
  tbody.innerHTML = data.map(p => `
    <tr>
      <td style="font-weight:500;color:var(--title)">${p.name}</td>
      <td><span style="background:var(--bg);padding:2px 8px;border-radius:3px;font-size:12px">${p.category}</span></td>
      <td>¥${p.price}</td>
      <td style="font-weight:600;color:var(--primary)">${p.sold.toLocaleString()}</td>
      <td class="${p.stock < 100 ? 'stock-danger' : p.stock < 300 ? 'stock-warn' : ''}">${p.stock}</td>
      <td class="${p.cost === '***' ? 'masked-val' : ''}">${p.cost === '***' ? '***' : '¥' + p.cost}</td>
      <td class="${p.profit_rate === '***' ? 'masked-val' : ''}">${p.profit_rate === '***' ? '***' : (p.profit_rate * 100).toFixed(1) + '%'}</td>
    </tr>
  `).join('');
}

loadAll();

// ── 退款订单模块 ────────────────────────────────────────────
let _refundData = null;

async function loadRefund() {
  const res = await request('/products/refund');
  if (!res) return;
  _refundData = res.data;
  renderRefundKpi();
  renderRefundTrend();
  renderRefundReason();
  renderRefundRank();
  renderRefundAlerts();
  renderRefundTable();
}

function renderRefundKpi() {
  const d = _refundData.kpi;
  const sensitive = Auth.isSensitive();
  const cards = [
    { label: '退款总量', value: d.total.toLocaleString(), unit: '单', tip: '筛选期内退款订单总数' },
    { label: '退款率',   value: (d.rate * 100).toFixed(1), unit: '%', tip: '退款订单数 / 总订单数', warn: d.rate > 0.1 },
    { label: '退款金额', value: sensitive ? '¥' + (d.amount / 10000).toFixed(1) + '万' : '***', unit: '', tip: sensitive ? '退款总金额' : '🔒 仅管理员/运营主管可见', locked: !sensitive },
    { label: '平均处理时长', value: d.avg_duration, unit: '天', tip: '申请至完成平均时长' },
  ];
  document.getElementById('refund-kpi').innerHTML = cards.map(c => `
    <div class="kpi-card" style="cursor:default" title="${c.tip}">
      <div class="kpi-label">${c.label}${c.locked ? '<span class="lock-icon">🔒</span>' : ''}</div>
      <div class="kpi-value ${c.locked ? 'masked' : c.warn ? 'text-danger' : ''}" style="font-size:18px">${c.value}<span style="font-size:12px;font-weight:400;margin-left:3px">${c.unit}</span></div>
      <div style="font-size:11px;color:var(--muted);margin-top:4px">${c.tip}</div>
    </div>
  `).join('');
}

function renderRefundTrend() {
  const rows = _refundData.trend;
  const chart = initChart('chart-refund-trend');
  chart.setOption({
    tooltip: { trigger: 'axis' },
    grid: { top: 10, right: 16, bottom: 24, left: 48 },
    xAxis: { type: 'category', data: rows.map(r => r.date), axisLabel: { fontSize: 11 } },
    yAxis: { type: 'value', axisLabel: { fontSize: 11 } },
    series: [{ name: '退款订单数', type: 'line', data: rows.map(r => r.count),
      smooth: true, lineStyle: { color: '#EF4444', width: 2 },
      areaStyle: { color: 'rgba(239,68,68,.08)' }, symbol: 'none' }]
  });
  window.addEventListener('resize', () => chart.resize());
}

function renderRefundReason() {
  const data = _refundData.reasons;
  const colors = ['#EF4444','#F59E0B','#1E40AF','#3B82F6'];
  const chart = initChart('chart-refund-reason');
  chart.setOption({
    tooltip: { trigger: 'item', formatter: p => `${p.name}: ${(p.percent).toFixed(1)}%（${p.value} 单）` },
    legend: { bottom: 0, textStyle: { fontSize: 10 } },
    series: [{ name: '退款原因', type: 'pie', radius: ['32%','62%'], center: ['50%','42%'],
      data: data.map((d, i) => ({ name: d.reason, value: d.count, itemStyle: { color: colors[i] } })),
      label: { fontSize: 10, formatter: '{b}\n{d}%' } }]
  });
  window.addEventListener('resize', () => chart.resize());
}

function renderRefundRank() {
  const data = _refundData.rank;
  const chart = initChart('chart-refund-rank');
  chart.setOption({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: params => { const p = params[0]; const item = data[data.length - 1 - p.dataIndex];
        return `${item.name}<br/>退款量: ${item.refund} 单<br/>退款率: ${(item.rate*100).toFixed(1)}%`; } },
    grid: { top: 10, right: 80, bottom: 10, left: 10, containLabel: true },
    xAxis: { type: 'value', axisLabel: { fontSize: 11 } },
    yAxis: { type: 'category', data: [...data].reverse().map(d => d.name), axisLabel: { fontSize: 11 } },
    series: [{ type: 'bar', data: [...data].reverse().map(d => ({
        value: d.refund,
        itemStyle: { color: d.rate >= 0.15 ? '#EF4444' : '#1E40AF' }
      })),
      barMaxWidth: 24,
      label: { show: true, position: 'right', fontSize: 11,
        formatter: p => { const item = [...data].reverse()[p.dataIndex]; return item.refund + ' 单 (' + (item.rate*100).toFixed(0) + '%)'; } }
    }]
  });
  window.addEventListener('resize', () => chart.resize());
}

function renderRefundAlerts() {
  const alerts = _refundData.alerts;
  const el = document.getElementById('refund-alerts');
  if (!alerts.length) { el.innerHTML = ''; return; }
  el.innerHTML = `
    <div style="font-size:13px;font-weight:600;color:var(--primary);margin-bottom:6px">退款预警
      <span style="font-size:11px;font-weight:400;color:var(--muted);margin-left:8px">仅推送给商品运营/运营主管/管理员</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:8px;margin-bottom:10px">
      ${alerts.map(a => `
        <div class="warning-item ${a.level}" style="cursor:pointer" title="${a.suggestion}">
          <span class="warning-icon">${a.level === 'red' ? '🚨' : '⚠️'}</span>
          <div class="warning-content">
            <div class="name">${a.name} <span class="type" style="margin-left:6px">${a.category}</span></div>
            <div class="msg">退款率 ${(a.rate*100).toFixed(1)}%・${a.duration}</div>
            <div style="font-size:11px;color:var(--muted);margin-top:2px">${a.suggestion}</div>
          </div>
        </div>`).join('')}
    </div>`;
}

function renderRefundTable() {
  const orders = _refundData.orders;
  const sensitive = Auth.isSensitive();
  const statusColor = { '已完成':'#10B981','处理中':'#F59E0B','待审核':'#3B82F6','已拒绝':'#EF4444' };
  document.getElementById('refund-tbody').innerHTML = orders.map(o => `
    <tr>
      <td style="font-family:monospace;color:var(--muted)">${o.id}</td>
      <td style="font-weight:500">${o.name}</td>
      <td><span style="background:var(--bg);padding:2px 8px;border-radius:3px;font-size:12px">${o.category}</span></td>
      <td class="${!sensitive ? 'masked-val' : ''}">${!sensitive ? '***' : '¥' + o.amount}</td>
      <td>${o.reason}</td>
      <td><span style="color:${statusColor[o.status]||'var(--text)'};font-weight:500">${o.status}</span></td>
      <td style="color:var(--muted)">${o.time}</td>
      <td>${sensitive ? o.owner : '***'}</td>
    </tr>
  `).join('');
}

function exportRefund() {
  document.getElementById('export-summary-flag').value = '0';
  document.getElementById('export-modal').classList.add('show');
}
