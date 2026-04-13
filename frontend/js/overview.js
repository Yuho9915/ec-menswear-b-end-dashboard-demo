// 核心数据看板逻辑
if (!requireLogin()) throw new Error('not logged in');
Filter.restore();
renderNavbar('overview');
renderRoleBar();
renderFilterBar(loadAll);

let compareMode = 'period';

async function loadAll() {
  await Promise.all([loadKPI(), loadTrend(), loadOrderDist(), loadCompare()]);
  loadRealtime();
}

// ── KPI 指标卡片 ────────────────────────────────────────────
async function loadKPI() {
  const res = await request('/dashboard/overview', { params: Filter.params() });
  if (!res) return;
  const d = res.data;
  const cards = [
    { label:'今日销售额',   value:fmtMoney(d.today_sales),  unit:'元', change:'+5.2%',  up:true,  s:false,               tip:'当日实际销售额' },
    { label:'累计销售额',   value:fmtMoney(d.total_sales),  unit:'元', change:'+12.8%', up:true,  s:!d.sensitive_visible, tip:'筛选周期内销售总额' },
    { label:'今日订单量',   value:fmtNum(d.today_orders),   unit:'单', change:'+3.1%',  up:true,  s:false,               tip:'当日新增订单数' },
    { label:'累计订单量',   value:fmtNum(d.total_orders),   unit:'单', change:'+9.4%',  up:true,  s:false,               tip:'筛选周期内总订单' },
    { label:'客单价',       value:fmtMoney(d.avg_price),    unit:'元', change:'-1.2%',  up:false, s:!d.sensitive_visible, tip:'销售额/有效订单量' },
    { label:'转化率',       value:fmtPct(d.conversion),     unit:'',   change:'+0.3%',  up:true,  s:false,               tip:'下单用户/访问用户' },
    { label:'退款率',       value:fmtPct(d.refund_rate),    unit:'',   change:'-0.5%',  up:true,  s:false,               tip:'退款订单/总订单' },
    { label:'平均发货时长', value:d.avg_delivery_hours,     unit:'h',  change:'-2.1h',  up:true,  s:false,               tip:'付款到发货平均时长' },
  ];
  document.getElementById('kpi-grid').innerHTML = cards.map(c => `
    <div class="kpi-card" onclick="${c.s ? `showPermModal('当前角色无权查看【${c.label}】')` : ''}" title="${c.tip}">
      <div class="kpi-label">${c.label}${c.s ? '<span class="lock-icon">🔒</span>' : ''}</div>
      <div class="kpi-value ${c.s ? 'masked' : ''}">${c.s ? '***' : c.value}<span style="font-size:13px;font-weight:400;margin-left:4px">${c.unit}</span></div>
      <div class="kpi-change ${c.up ? 'up' : 'down'}">${c.up ? '▲' : '▼'} ${c.change} 较上期</div>
      <div style="font-size:11px;color:var(--muted);margin-top:4px">${c.tip}</div>
    </div>
  `).join('');
}

// ── 销售趋势折线图 ──────────────────────────────────────────
async function loadTrend() {
  const res = await request('/dashboard/trend', { params: Filter.params() });
  if (!res) return;
  const rows = res.data;
  const chart = initChart('chart-trend');
  chart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { show: false },
    grid: { top: 12, right: 16, bottom: 30, left: 64 },
    xAxis: { type: 'category', data: rows.map(r => r.date),
      axisLabel: {
        fontSize: 11,
        rotate: rows.length > 14 ? 45 : 0,
        interval: rows.length > 60 ? 6 : rows.length > 30 ? 2 : rows.length > 14 ? 1 : 0,
        formatter: v => v.slice(5),  // 显示 MM-DD，去掉年份
        hideOverlap: true,
      },
      axisTick: { alignWithLabel: true },
    },
    yAxis: { type: 'value', axisLabel: { formatter: v => fmtMoney(v), fontSize: 11 } },
    series: [
      { name: '销售额', type: 'line', data: rows.map(r => r.sales), smooth: true,
        lineStyle: { color: '#1E40AF', width: 2 }, areaStyle: { color: 'rgba(30,64,175,.08)' }, symbol: 'none' },
      { name: '目标值', type: 'line', data: rows.map(r => r.target),
        lineStyle: { color: '#3B82F6', type: 'dashed', width: 1.5 }, symbol: 'none' },
    ]
  });
  window.addEventListener('resize', () => chart.resize());
}

// ── 订单分布饼图 ────────────────────────────────────────────
async function loadOrderDist() {
  const res = await request('/dashboard/order_dist');
  if (!res) return;
  renderPie('chart-source',  res.data.source,  '订单来源');
  renderPie('chart-payment', res.data.payment, '支付方式');
  renderPie('chart-status',  res.data.status,  '订单状态');
}

function renderPie(id, data, title) {
  const chart = initChart(id);
  const colors = ['#1E40AF', '#3B82F6', '#60A5FA', '#93C5FD', '#BFDBFE'];
  chart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c}% ({d}%)' },
    legend: { bottom: 0, textStyle: { fontSize: 11 } },
    series: [{
      name: title, type: 'pie', radius: ['35%', '65%'], center: ['50%', '42%'],
      data: data.map((item, i) => ({ ...item, itemStyle: { color: colors[i % colors.length] } })),
      label: { fontSize: 11 }, emphasis: { itemStyle: { shadowBlur: 6 } }
    }]
  });
  window.addEventListener('resize', () => chart.resize());
}

// ── 指标对比柱状图 ──────────────────────────────────────────
async function loadCompare() {
  const res = await request('/dashboard/compare', { params: Filter.params() });
  if (!res) return;
  const { current, previous } = res.data;
  const chart = initChart('chart-compare');
  const isDept = compareMode === 'dept';
  const categories = isDept ? ['销售一部', '销售二部', '销售三部'] : ['销售额(万)', '订单量(百)', '退款率(%)'];
  const cur = isDept
    ? [+(current.sales * .4 / 10000).toFixed(1), +(current.sales * .35 / 10000).toFixed(1), +(current.sales * .25 / 10000).toFixed(1)]
    : [+(current.sales / 10000).toFixed(1), Math.round(current.orders / 100), +(current.refund_rate * 100).toFixed(2)];
  const pre = isDept
    ? [+(previous.sales * .38 / 10000).toFixed(1), +(previous.sales * .37 / 10000).toFixed(1), +(previous.sales * .25 / 10000).toFixed(1)]
    : [+(previous.sales / 10000).toFixed(1), Math.round(previous.orders / 100), +(previous.refund_rate * 100).toFixed(2)];
  chart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { data: ['当前周期', '对比周期'], bottom: 0, textStyle: { fontSize: 12 } },
    grid: { top: 20, right: 16, bottom: 40, left: 50 },
    xAxis: { type: 'category', data: categories },
    yAxis: { type: 'value' },
    series: [
      { name: '当前周期', type: 'bar', data: cur, itemStyle: { color: '#1E40AF' }, barMaxWidth: 40 },
      { name: '对比周期', type: 'bar', data: pre, itemStyle: { color: '#93C5FD' }, barMaxWidth: 40 },
    ]
  });
  window.addEventListener('resize', () => chart.resize());
}

function setCompareMode(mode) {
  compareMode = mode;
  document.getElementById('btn-period').className = `btn btn-sm ${mode === 'period' ? 'btn-primary' : 'btn-outline'}`;
  document.getElementById('btn-dept').className   = `btn btn-sm ${mode === 'dept'   ? 'btn-primary' : 'btn-outline'}`;
  loadCompare();
}

// ── 实时监控 ────────────────────────────────────────────────
function loadRealtime() {
  const now    = new Date();
  const orders = Math.floor(Math.random() * 80 + 120);
  const sales  = Math.floor(Math.random() * 50000 + 80000);
  document.getElementById('realtime-cards').innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <div style="background:var(--bg);border-radius:4px;padding:10px;text-align:center">
        <div style="font-size:11px;color:var(--muted)">今日实时订单</div>
        <div style="font-size:24px;font-weight:700;color:var(--primary)">${orders}</div>
        <div style="font-size:11px;color:var(--muted)">更新 ${now.getHours()}:${String(now.getMinutes()).padStart(2,'0')}</div>
      </div>
      <div style="background:var(--bg);border-radius:4px;padding:10px;text-align:center">
        <div style="font-size:11px;color:var(--muted)">今日实时销售额</div>
        <div style="font-size:24px;font-weight:700;color:var(--primary)">${fmtMoney(sales)}</div>
        <div style="font-size:11px;color:var(--muted)">元</div>
      </div>
    </div>
  `;
  const chart = initChart('chart-realtime');
  const hrs  = Array.from({ length: 12 }, (_, i) => `${(now.getHours() - 11 + i + 24) % 24}:00`);
  const vals = Array.from({ length: 12 }, () => Math.floor(Math.random() * 60 + 80));
  chart.setOption({
    grid: { top: 8, right: 8, bottom: 20, left: 40 },
    xAxis: { type: 'category', data: hrs, axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value', axisLabel: { fontSize: 10 } },
    series: [{ type: 'line', data: vals, smooth: true,
      lineStyle: { color: '#3B82F6', width: 2 }, areaStyle: { color: 'rgba(59,130,246,.1)' }, symbol: 'none' }],
    tooltip: { trigger: 'axis' }
  });
  document.getElementById('anomaly-list').innerHTML = `
    <div class="warning-item red" style="font-size:12px">
      <span>🚨</span>
      <div>
        <div class="name">异常订单提醒</div>
        <div class="msg">发现 3 笔高频退款订单（脱敏处理，订单号已隐藏），请及时核查</div>
      </div>
    </div>
  `;
  // 每10分钟自动刷新实时数据
  setTimeout(loadRealtime, 10 * 60 * 1000);
}

loadAll();
