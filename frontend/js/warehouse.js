// 仓库看板逻辑
if (!requireLogin()) throw new Error('not logged in');
Filter.restore();
renderNavbar('warehouse');
renderRoleBar();
renderFilterBar(loadAll);

async function loadAll() {
  await Promise.all([loadOverview(), loadTrend(), loadTurnover(), loadStale(), loadEfficiency(), loadLoss()]);
}

async function loadOverview() {
  const res = await request('/warehouse/overview');
  if (!res) return;
  const d = res.data;
  const sensitive = Auth.roleKey === 'admin' || Auth.roleKey === 'wh_manager';
  const cards = [
    { label: '总库存', value: fmtNum(d.total_stock), unit: '件', tip: '所有在库商品总件数' },
    { label: '库存金额', value: sensitive ? fmtMoney(d.total_cost) : '***', unit: '元', tip: '库存总价值', locked: !sensitive },
    { label: '平均周转率', value: d.avg_turnover_rate, unit: '次/年', tip: '销售成本/平均库存' },
    { label: '库存健康度', value: d.health, unit: '', tip: '库存是否在合理区间' },
  ];
  document.getElementById('wh-kpi').innerHTML = cards.map(c => `
    <div class="kpi-card" onclick="${c.locked ? "showPermModal('库存金额仅仓储主管/管理员可查看')" : ''}" title="${c.tip}">
      <div class="kpi-label">${c.label}${c.locked ? '<span class="lock-icon">🔒</span>' : ''}</div>
      <div class="kpi-value ${c.locked ? 'masked' : ''}">${c.value}<span style="font-size:12px;font-weight:400;margin-left:4px">${c.unit}</span></div>
      <div style="font-size:11px;color:var(--muted);margin-top:4px">${c.tip}</div>
    </div>
  `).join('');
}

async function loadTrend() {
  const res = await request('/warehouse/trend', { params: Filter.params() });
  if (!res) return;
  const rows = res.data;
  const chart = initChart('chart-inout');
  chart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { show: false },
    grid: { top: 12, right: 16, bottom: 40, left: 56 },
    xAxis: { type: 'category', data: rows.map(r => r.date),
      axisLabel: {
        fontSize: 11,
        rotate: rows.length > 14 ? 45 : 0,
        interval: rows.length > 60 ? 6 : rows.length > 30 ? 2 : rows.length > 14 ? 1 : 0,
        formatter: v => v.slice(5),
        hideOverlap: true,
      },
      axisTick: { alignWithLabel: true },
    },
    yAxis: { type: 'value', axisLabel: { fontSize: 11 } },
    series: [
      { name: '入库量', type: 'line', data: rows.map(r => r.inbound),
        smooth: true, lineStyle: { color: '#1E40AF', width: 2 }, symbol: 'none' },
      { name: '出库量', type: 'line', data: rows.map(r => r.outbound),
        smooth: true, lineStyle: { color: '#3B82F6', width: 2 }, symbol: 'none' },
      { name: '退换货入库', type: 'line', data: rows.map(r => r.return_inbound),
        smooth: true, lineStyle: { color: '#F59E0B', width: 1.5, type: 'dashed' }, symbol: 'none' },
    ]
  });
  window.addEventListener('resize', () => chart.resize());
}

function loadTurnover() {
  const cats  = ['T恤', '衬衫', '裤子', '卫衣', '毛衣'];
  const rates = [4.2, 3.8, 3.1, 2.6, 2.1];
  const days  = rates.map(r => +(365 / r).toFixed(0));
  const chart = initChart('chart-turnover');
  chart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { data: ['周转率(次/年)', '周转天数'], bottom: 0, textStyle: { fontSize: 11 } },
    grid: { top: 16, right: 50, bottom: 36, left: 50 },
    xAxis: { type: 'category', data: cats, axisLabel: { fontSize: 11 } },
    yAxis: [
      { type: 'value', name: '次/年', axisLabel: { fontSize: 10 } },
      { type: 'value', name: '天', axisLabel: { fontSize: 10 }, splitLine: { show: false } },
    ],
    series: [
      { name: '周转率(次/年)', type: 'bar', data: rates, itemStyle: { color: '#1E40AF' }, barMaxWidth: 32 },
      { name: '周转天数', type: 'line', yAxisIndex: 1, data: days,
        lineStyle: { color: '#F59E0B', width: 2 }, symbol: 'circle', symbolSize: 6 },
    ]
  });
  window.addEventListener('resize', () => chart.resize());
}

async function loadStale() {
  const res = await request('/warehouse/overview');
  if (!res) return;
  const staleRatio = res.data.stale_ratio;
  const chart = initChart('chart-stale');
  chart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {d}%' },
    legend: { bottom: 0, textStyle: { fontSize: 11 } },
    series: [{
      name: '库存结构', type: 'pie', radius: ['38%', '65%'], center: ['50%', '44%'],
      data: [
        { name: '正常库存', value: +(1 - staleRatio).toFixed(4), itemStyle: { color: '#1E40AF' } },
        { name: '滞销库存(>30天未动销)', value: +staleRatio.toFixed(4), itemStyle: { color: '#EF4444' } },
      ],
      label: { formatter: '{b}\n{d}%', fontSize: 11 }
    }]
  });
  window.addEventListener('resize', () => chart.resize());
}

function loadEfficiency() {
  const metrics = [
    { label: '拣货平均时长',     value: '18.5 min',  change: '-2.1min', up: true },
    { label: '打包平均时长',     value: '8.2 min',   change: '-0.8min', up: true },
    { label: '发货及时率',       value: '94.3%',     change: '+1.2%',   up: true },
    { label: '人均处理订单',     value: '86 单/天',  change: '+3单',    up: true },
    { label: '异常订单处理时长', value: '2.4 h',     change: '-0.3h',   up: true },
  ];
  document.getElementById('wh-efficiency').innerHTML = metrics.map(m => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)">
      <span style="font-size:13px;color:var(--text)">${m.label}</span>
      <div style="text-align:right">
        <span style="font-size:16px;font-weight:700;color:var(--primary)">${m.value}</span>
        <span style="font-size:11px;color:${m.up ? 'var(--success)' : 'var(--danger)'};margin-left:6px">${m.up ? '▲' : '▼'} ${m.change}</span>
      </div>
    </div>
  `).join('');
}

function loadLoss() {
  const chart = initChart('chart-loss');
  chart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {d}%' },
    legend: { bottom: 0, textStyle: { fontSize: 11 } },
    series: [{
      name: '损耗原因', type: 'pie', radius: ['30%', '60%'], center: ['50%', '42%'],
      data: [
        { name: '仓储操作不当', value: 42, itemStyle: { color: '#EF4444' } },
        { name: '物流破损',     value: 31, itemStyle: { color: '#F59E0B' } },
        { name: '过期/变质',    value: 15, itemStyle: { color: '#1E40AF' } },
        { name: '盘点差异',     value: 12, itemStyle: { color: '#3B82F6' } },
      ],
      label: { fontSize: 11 }
    }]
  });
  window.addEventListener('resize', () => chart.resize());
}

loadAll();
