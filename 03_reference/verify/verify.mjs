// 水脉 AQUA GRID — 自动验收脚本 (verify.mjs)  14 项
// 用法: cd 03_reference && node verify/verify.mjs
import { chromium } from 'playwright';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const url = pathToFileURL(path.resolve(here, '..', 'index.html')).href;

const results = [];
function check(id, name, ok, detail) {
  results.push({ id, name, ok: !!ok, detail: detail === undefined ? '' : String(detail) });
  console.log((ok ? 'PASS' : 'FAIL') + ' [' + id + '] ' + name + (detail !== undefined ? ' — ' + detail : ''));
}

async function launch() {
  const opts = { headless: true };
  if (process.env.PW_CHANNEL) opts.channel = process.env.PW_CHANNEL;
  try { return await chromium.launch(opts); }
  catch (e) { return await chromium.launch({ ...opts, channel: 'msedge' }); }
}

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(url);
await page.waitForFunction(() => !!window.__aqua, null, { timeout: 15000 });

const ev = (fn, arg) => page.evaluate(fn, arg);

// T01 加载 / 拓扑
{
  const r = await ev(() => ({
    v: window.__aqua.version,
    topo: window.__aqua.getTopology(),
    nodeEls: document.querySelectorAll('#network .node').length,
    pipeEls: document.querySelectorAll('#network .pipe').length
  }));
  check('T01', '页面加载 + 48 节点 / 72 管段 / 6 DMA / 4 泵站 拓扑渲染', r.v === '1.0.0' && r.topo.nodes === 48 && r.topo.pipes === 72 && r.topo.zones === 6 && r.nodeEls === 48 && r.pipeEls === 72, JSON.stringify(r));
}

// helper in page: expected metrics at timeIndex
async function expectedAvgP(tIdx, zone) {
  return await ev(({ tIdx, zone }) => {
    const D = window.SCADA_DATA; const off = D.meta.points - D.meta.window_points;
    const ns = zone === 'all' ? D.nodes : D.nodes.filter((n) => n.zone === zone);
    let s = 0; for (const n of ns) s += D.series[n.id].pressure[off + tIdx];
    return s / ns.length;
  }, { tIdx, zone });
}

// T02 KPI 与数据一致
{
  const exp = await expectedAvgP(143, 'all');
  const r = await ev(() => ({
    m: window.__aqua.getMetrics(),
    text: document.getElementById('kpi-pressure').textContent,
    flow: document.getElementById('kpi-flow').textContent
  }));
  check('T02', 'KPI 与数据一致（平均压力/总流量）', Math.abs(r.m.avgPressure - exp) < 0.001 && r.text === r.m.avgPressure.toFixed(2) && r.flow.replace(/,/g, '') === String(Math.round(r.m.totalFlow)), "avgP=" + r.m.avgPressure.toFixed(4) + " exp=" + exp.toFixed(4) + " text=" + r.text);
}

// T03 分区筛选
{
  await page.click('#zone-filter [data-zone="DMA-03"]');
  const exp = await expectedAvgP(143, 'DMA-03');
  const r = await ev(() => ({
    st: window.__aqua.getState(), m: window.__aqua.getMetrics(),
    dim: document.querySelectorAll('#network .node.is-dim').length,
    scope: document.getElementById('chart-scope').textContent
  }));
  check('T03', 'DMA-03 筛选：40 节点变暗、KPI/图表范围切换', r.st.zone === 'DMA-03' && r.dim === 40 && Math.abs(r.m.avgPressure - exp) < 0.001 && r.scope.indexOf('DMA-03') >= 0, "dim=" + r.dim + " avgP=" + r.m.avgPressure.toFixed(4) + " scope=" + r.scope);
  await ev(() => window.__aqua.reset());
}

// T04 点击节点
{
  const r = await ev(() => {
    document.querySelector('#network .node[data-id="N18"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return {
      sel: window.__aqua.getState().selectedNode,
      title: document.getElementById('detail-title').textContent,
      body: document.getElementById('detail-body').textContent,
      selectedEl: !!document.querySelector('#network .node.is-selected')
    };
  });
  check('T04', '点击节点 N18 → 选中态 + 详情面板（压力/流量/余氯/浊度）', r.sel === 'N18' && r.title.indexOf('N18') >= 0 && r.selectedEl && r.body.indexOf('压力') >= 0 && r.body.indexOf('余氯') >= 0, r.title);
}

// T05 点击管段
{
  const r = await ev(() => {
    document.querySelector('#network .pipe[data-id="P05"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return { sel: window.__aqua.getState().selectedPipe, title: document.getElementById('detail-title').textContent, body: document.getElementById('detail-body').textContent };
  });
  check('T05', '点击管段 P05 → 选中态 + 管段详情（DN / 长度 / 设计流量）', r.sel === 'P05' && r.title.indexOf('P05') >= 0 && r.body.indexOf('DN') >= 0 && r.body.indexOf('设计流量') >= 0, r.title);
  await ev(() => window.__aqua.reset());
}

// T06 回放 播放/暂停
{
  await ev(() => { window.__aqua.setTimeIndex(10); });
  await page.click('#btn-play');
  await page.waitForTimeout(950);
  const during = await ev(() => window.__aqua.getState());
  await page.click('#btn-play');
  const paused = await ev(() => window.__aqua.getState());
  await page.waitForTimeout(700);
  const after = await ev(() => window.__aqua.getState());
  check('T06', '回放：播放后 timeIndex 前进，暂停后停住', during.playing === true && during.timeIndex > 10 && paused.playing === false && after.timeIndex === paused.timeIndex, "during=" + during.timeIndex + " paused=" + paused.timeIndex + " after=" + after.timeIndex);
}

// T07 时间轴拖动
{
  const r = await ev(() => {
    const sl = document.getElementById('time-slider');
    sl.value = '100';
    sl.dispatchEvent(new Event('input', { bubbles: true }));
    return { st: window.__aqua.getState(), m: window.__aqua.getMetrics(), label: document.getElementById('time-label').textContent };
  });
  const exp = await expectedAvgP(100, 'all');
  const expLabel = await ev(() => window.SCADA_DATA.windowTimes[100].slice(5));
  check('T07', '时间轴拖到 100 → timeIndex=100，KPI 按该时刻数据重算', r.st.timeIndex === 100 && Math.abs(r.m.avgPressure - exp) < 0.001 && r.label === expLabel, "t=" + r.st.timeIndex + " avgP=" + r.m.avgPressure.toFixed(4) + " exp=" + exp.toFixed(4) + " label=" + r.label);
}

// T08 注入告警
{
  await ev(() => window.__aqua.reset());
  const before = await ev(() => ({ n: window.__aqua.getState().alertCount, items: document.querySelectorAll('#alert-list .alert-item').length }));
  await page.click('#btn-inject');
  const after = await ev(() => ({ n: window.__aqua.getState().alertCount, items: document.querySelectorAll('#alert-list .alert-item').length, kpi: document.getElementById('kpi-alerts').textContent }));
  check('T08', '模拟压力骤降 → 告警数 +1、列表出现新告警', after.n === before.n + 1 && after.items === before.items + 1 && after.kpi === String(after.n), "before=" + JSON.stringify(before) + " after=" + JSON.stringify(after));
  await ev(() => window.__aqua.reset());
}

// T09 泵站推演
{
  const p0 = await ev(() => window.__aqua.getMetrics().avgPressure);
  await page.click('#pump-P1');
  const r = await ev(() => ({ off: window.__aqua.getState().pumps.P1, p: window.__aqua.getMetrics().avgPressure }));
  await page.click('#pump-P1');
  const back = await ev(() => ({ on: window.__aqua.getState().pumps.P1, p: window.__aqua.getMetrics().avgPressure }));
  check('T09', '关停 P1 泵站 → 平均压力下降；再开恢复', r.off === false && (p0 - r.p) > 0.005 && back.on === true && Math.abs(back.p - p0) < 0.001, "p0=" + p0.toFixed(4) + " off=" + r.p.toFixed(4) + " back=" + back.p.toFixed(4));
  await ev(() => window.__aqua.reset());
}

// T10 告警点击 + 确认
{
  const r = await ev(() => {
    const first = document.querySelector('#alert-list .alert-item');
    const node = first.getAttribute('data-node');
    first.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const sel = window.__aqua.getState().selectedNode;
    const unacked0 = window.__aqua.getMetrics().alertsUnacked;
    document.querySelector('#alert-list .al-ack').click();
    const unacked1 = window.__aqua.getMetrics().alertsUnacked;
    return { node, sel, unacked0, unacked1 };
  });
  check('T10', '点击告警定位节点；确认后未确认数 -1', r.sel === r.node && r.unacked1 === r.unacked0 - 1, JSON.stringify(r));
  await ev(() => window.__aqua.reset());
}

// T11 DMA 排行点击 + 重置
{
  const r0 = await ev(() => {
    document.querySelector('#dma-list .dma-item').click();
    return window.__aqua.getState().zone;
  });
  const r1 = await ev(() => { document.getElementById('btn-reset').click(); return window.__aqua.getState().zone; });
  check('T11', 'DMA 漏损排行点击进入分区；重置视图回到全部', r0 === 'DMA-03' && r1 === 'all', "zone1=" + r0 + " zone2=" + r1);
}

// T12 390 视口
{
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const r = await ev(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, mapW: document.getElementById('network').clientWidth, kpiCols: getComputedStyle(document.querySelector('.kpis')).gridTemplateColumns.split(' ').length }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(200);
  check('T12', '390px 视口无横向滚动且拓扑图可见（KPI 2 列）', r.sw <= r.iw + 1 && r.mapW > 250 && r.kpiCols === 2, JSON.stringify(r));
}

// T13 无障碍语义
{
  const r = await ev(() => {
    const btns = [...document.querySelectorAll('button')];
    const ranges = [...document.querySelectorAll('input[type=range]')];
    const unnamedBtn = btns.filter((b) => !(b.getAttribute('aria-label') || b.textContent.trim()));
    const unnamedRange = ranges.filter((x) => !x.getAttribute('aria-label'));
    const nodes = [...document.querySelectorAll('#network .node')];
    const badNodes = nodes.filter((n) => n.getAttribute('role') !== 'button' || n.getAttribute('tabindex') !== '0' || !n.getAttribute('aria-label'));
    return { btnCount: btns.length, rangeCount: ranges.length, unnamedBtn: unnamedBtn.length, unnamedRange: unnamedRange.length, nodes: nodes.length, badNodes: badNodes.length };
  });
  check('T13', '可访问名称：按钮/滑杆/48 个节点均具备 aria-label 或文本、节点 tabindex=0', r.unnamedBtn === 0 && r.unnamedRange === 0 && r.nodes === 48 && r.badNodes === 0, JSON.stringify(r));
}

// T14 性能
{
  const r = await ev(() => window.__aqua.perf(60));
  check('T14', '一次完整刷新（KPI+地图+列表+图表）平均 < 20ms', r.msPer < 20, 'avg=' + r.msPer.toFixed(2) + 'ms over ' + r.samples + ' samples');
}

// T15 零报错（额外）
{
  check('T15', '全流程无 JS 错误 / console.error', errors.length === 0, errors.length ? errors.slice(0, 4).join(' | ') : '0 errors');
}

console.log('');
console.log('RESULT ' + results.filter((x) => x.ok).length + ' PASS / ' + results.filter((x) => !x.ok).length + ' FAIL (total ' + results.length + ')');
await browser.close();
process.exit(results.some((x) => !x.ok) ? 1 : 0);

