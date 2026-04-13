// 用户看板逻辑
if (!requireLogin()) throw new Error('not logged in');
Filter.restore();
renderNavbar('user');
renderRoleBar();
renderFilterBar(loadAll);

async function loadAll() {
  await Promise.all([loadGrowth(), loadProfile(), loadRetention(), loadFunnel()]);
}

async function loadGrowth() {
  const res = await request('/users/trend', { params: Filter.params() });
  if (!res) return;
  const rows = res.data;
  const chart = initChart('chart-growth');
  chart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { show: false },
    grid: { top: 12, right: 60, bottom: 40, left: 56 },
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
    yAxis: [
      { type: 'value', name: '人数', axisLabel: { fontSize: 10 } },
      { type: 'value', name: '激活率', axisLabel: { formatter: v => (v*100).toFixed(0)+'%', fontSize: 10 }, splitLine: { show: false } }
    ],
    series: [
      { name: '新增用户', type: 'bar', data: rows.map(r => r.new_users),
        itemStyle: { color: '#1E40AF' }, barMaxWidth: 20 },
      { name: '激活率', type: 'line', yAxisIndex: 1, data: rows.map(r => r.activation_rate),
        smooth: true, lineStyle: { color: '#F59E0B', width: 2 }, symbol: 'none' }
    ]
  });
  window.addEventListener('resize', () => chart.resize());
}

async function loadProfile() {
  const res = await request('/users/profile');
  if (!res) return;
  const d = res.data;
  const colors = ['#1E40AF','#3B82F6','#60A5FA','#93C5FD','#BFDBFE'];

  function makePie(id, data, title) {
    const chart = initChart(id);
    chart.setOption({
      tooltip: { trigger: 'item', formatter: '{b}: {d}%' },
      legend: { bottom: 0, textStyle: { fontSize: 10 } },
      series: [{ name: title, type: 'pie', radius: ['30%','60%'], center: ['50%','42%'],
        data: data.map((item,i) => ({ ...item, itemStyle: { color: colors[i % colors.length] } })),
        label: { fontSize: 10 } }]
    });
    window.addEventListener('resize', () => chart.resize());
  }

  makePie('chart-gender',  d.gender,  '性别');
  makePie('chart-age',     d.age,     '年龄');
  makePie('chart-consume', d.consume, '消费层级');

  // 地域分布 - 横向柱状图
  const regionChart = initChart('chart-region');
  regionChart.setOption({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { top: 10, right: 60, bottom: 10, left: 10, containLabel: true },
    xAxis: { type: 'value', axisLabel: { formatter: v => v + '%', fontSize: 11 } },
    yAxis: { type: 'category', data: d.region.map(r => r.name), axisLabel: { fontSize: 11 } },
    series: [{ name: '用户占比', type: 'bar', data: d.region.map(r => r.value),
      itemStyle: { color: '#1E40AF' }, barMaxWidth: 24,
      label: { show: true, position: 'right', formatter: '{c}%', fontSize: 11 } }]
  });
  window.addEventListener('resize', () => regionChart.resize());
}

async function loadRetention() {
  const res = await request('/users/retention', { params: Filter.params() });
  if (!res) return;
  const rows = res.data;
  const chart = initChart('chart-retention');
  chart.setOption({
    tooltip: { trigger: 'axis', formatter: params =>
      params.map(p => `${p.seriesName}: ${(p.value*100).toFixed(1)}%`).join('<br>') },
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
    yAxis: { type: 'value', axisLabel: { formatter: v => (v*100).toFixed(0)+'%', fontSize: 11 } },
    series: [
      { name: '次日留存', type: 'line', data: rows.map(r => r.d1),
        smooth: true, lineStyle: { color: '#1E40AF', width: 2 }, symbol: 'none' },
      { name: '7日留存', type: 'line', data: rows.map(r => r.d7),
        smooth: true, lineStyle: { color: '#3B82F6', width: 2 }, symbol: 'none' },
      { name: '30日留存', type: 'line', data: rows.map(r => r.d30),
        smooth: true, lineStyle: { color: '#93C5FD', width: 1.5, type: 'dashed' }, symbol: 'none' },
    ]
  });
  window.addEventListener('resize', () => chart.resize());
}

async function loadFunnel() {
  const res = await request('/users/funnel');
  if (!res) return;
  const data = res.data;
  const rp = res.repurchase;
  const total = data[0].count;
  const colors = ['#1E40AF','#3B82F6','#60A5FA','#93C5FD','#BFDBFE'];
  const chart = initChart('chart-funnel');
  chart.setOption({
    tooltip: { trigger: 'item',
      formatter: p => {
        const idx = data.findIndex(d => d.stage === p.name);
        const prev = idx > 0 ? data[idx-1].count : null;
        const convRate = prev ? (p.value/prev*100).toFixed(1)+'%' : '—';
        const extra = p.name === '复购' ? `<br/>平均复购间隔: ${rp.avg_interval} 天<br/><small style="color:#6B7280">定义：支付后再次下单（非当日）</small>` : '';
        return `${p.name}: ${fmtNum(p.value)} 人<br/>占浏览: ${(p.value/total*100).toFixed(1)}%<br/>环节转化: ${convRate}${extra}`;
      }
    },
    series: [{
      name: '转化漏斗', type: 'funnel',
      left: '8%', width: '84%', top: 16, bottom: 20,
      sort: 'descending', gap: 3,
      data: data.map((d, i) => ({
        name: d.stage, value: d.count,
        itemStyle: { color: colors[i] || '#DBEAFE' }
      })),
      label: {
        formatter: p => {
          const isNew = p.name === '复购';
          return `${p.name}${isNew ? ' 🆕' : ''}\n${fmtNum(p.value)}人`;
        },
        fontSize: 12
      }
    }]
  });
  window.addEventListener('resize', () => chart.resize());

  // 复购辅助区
  renderRepurchaseKpi(rp);
  _repurchaseData = rp;
  renderRepurchaseDim('level');
}

let _repurchaseData = null;
let _repurchaseDim = 'level';

function renderRepurchaseKpi(rp) {
  const cards = [
    { label: '复购用户数', value: fmtNum(rp.orders), unit: '人', tip: '支付后再次下单的用户数（聚合数据）' },
    { label: '复购转化率', value: (rp.rate*100).toFixed(1), unit: '%', tip: '复购用户数 / 支付用户数' },
    { label: '平均复购间隔', value: rp.avg_interval, unit: '天', tip: '首次支付到再次下单的平均天数' },
  ];
  document.getElementById('repurchase-kpi').innerHTML = cards.map(c => `
    <div class="kpi-card" style="cursor:default;padding:10px" title="${c.tip}">
      <div class="kpi-label">${c.label}</div>
      <div class="kpi-value" style="font-size:18px">${c.value}<span style="font-size:12px;font-weight:400;margin-left:3px">${c.unit}</span></div>
      <div style="font-size:11px;color:var(--muted);margin-top:2px">${c.tip}</div>
    </div>
  `).join('');
}

function setRepurchaseDim(dim) {
  _repurchaseDim = dim;
  document.getElementById('btn-repurchase-level').className = 'btn btn-sm ' + (dim==='level' ? 'btn-primary' : 'btn-outline');
  document.getElementById('btn-repurchase-cat').className   = 'btn btn-sm ' + (dim==='category' ? 'btn-primary' : 'btn-outline');
  renderRepurchaseDim(dim);
}

function renderRepurchaseDim(dim) {
  if (!_repurchaseData) return;
  const raw = dim === 'level' ? _repurchaseData.by_level : _repurchaseData.by_category;
  const names  = raw.map(d => d.level || d.name);
  const values = raw.map(d => d.count);
  const colors = ['#1E40AF','#3B82F6','#60A5FA','#93C5FD','#BFDBFE'];
  const chart = initChart('chart-repurchase-dim');
  chart.setOption({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: params => `${params[0].name}: ${fmtNum(params[0].value)} 人` },
    grid: { top: 10, right: 16, bottom: 24, left: 10, containLabel: true },
    xAxis: { type: 'category', data: names, axisLabel: { fontSize: 11 } },
    yAxis: { type: 'value', axisLabel: { fontSize: 11 } },
    series: [{ type: 'bar', data: values.map((v,i) => ({ value: v, itemStyle: { color: colors[i] } })),
      barMaxWidth: 36,
      label: { show: true, position: 'top', fontSize: 11, formatter: p => fmtNum(p.value) + ' 人' }
    }]
  });
  window.addEventListener('resize', () => chart.resize());
}

loadAll();
