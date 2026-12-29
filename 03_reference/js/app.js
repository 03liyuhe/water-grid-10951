/* 水脉 AQUA GRID — 城市供水管网监控台 (app.js)
 * 数据：window.SCADA_DATA（由 tools/gen_data.py 生成，固定种子 20261228）
 * 对外暴露 window.__aqua 确定性验收接口。
 */
(function () {
  'use strict';

  var DATA = window.SCADA_DATA;
  if (!DATA) { console.error('SCADA_DATA missing'); return; }

  var ZONES = DATA.zones, NODES = DATA.nodes, PIPES = DATA.pipes, PUMPS = DATA.pumps;
  var WIN = DATA.meta.window_points, OFFSET = DATA.meta.points - WIN;
  var nodeById = {}, pipeById = {}, zoneById = {};
  NODES.forEach(function (n) { nodeById[n.id] = n; });
  PIPES.forEach(function (p) { pipeById[p.id] = p; });
  ZONES.forEach(function (z) { zoneById[z.id] = z; });

  function $(id) { return document.getElementById(id); }
  function zoneColor(zid) { return (zoneById[zid] || {}).color || '#38BDF8'; }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }
  function fmtInt(v) { return Math.round(v).toLocaleString('en-US'); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  var baseAlerts = DATA.alerts.map(function (a) {
    var o = {};
    Object.keys(a).forEach(function (k) { o[k] = a[k]; });
    o.sim = false;
    return o;
  });

  var state = {
    zone: 'all',
    selectedNode: null,
    selectedPipe: null,
    timeIndex: WIN - 1,
    playing: false,
    pumps: { P1: true, P2: true, P3: true, P4: true },
    injected: [],
    ack: {},
    alerts: baseAlerts.slice(),
    seq: 1,
    timer: null,
    hoverIdx: -1
  };

  // ---------- data helpers ----------
  function nodesInScope() {
    if (state.zone === 'all') return NODES;
    return NODES.filter(function (n) { return n.zone === state.zone; });
  }
  function effPressure(nid, tIdx) {
    var p = DATA.series[nid].pressure[OFFSET + tIdx];
    var z = nodeById[nid].zone;
    for (var i = 0; i < PUMPS.length; i++) {
      var pm = PUMPS[i];
      if (!state.pumps[pm.id] && pm.zone === z) p -= 0.055;
    }
    for (var j = 0; j < state.injected.length; j++) {
      var inj = state.injected[j];
      if (inj.node === nid && tIdx >= inj.at) p -= 0.15;
    }
    return Math.max(0.02, p);
  }
  function effFlow(nid, tIdx) {
    var f = DATA.series[nid].flow[OFFSET + tIdx];
    var z = nodeById[nid].zone;
    for (var i = 0; i < PUMPS.length; i++) {
      var pm = PUMPS[i];
      if (!state.pumps[pm.id] && pm.zone === z) f *= 0.86;
    }
    return Math.max(0, f);
  }
  var mnfCache = {};
  function zoneMnf(key) {
    if (mnfCache[key] != null) return mnfCache[key];
    var list = nodesInScope();
    var mn = Infinity;
    for (var t = 0; t < WIN; t++) {
      var s = 0;
      for (var i = 0; i < list.length; i++) s += DATA.series[list[i].id].flow[OFFSET + t];
      if (s < mn) mn = s;
    }
    mnfCache[key] = Math.round(mn);
    return mnfCache[key];
  }
  function leakageRate() {
    var zs = state.zone === 'all' ? ZONES : ZONES.filter(function (z) { return z.id === state.zone; });
    var s = 0;
    zs.forEach(function (z) { s += z.leakage_rate; });
    return s / Math.max(1, zs.length);
  }
  function visibleAlerts() {
    return state.alerts.filter(function (a) { return state.zone === 'all' || a.zone === state.zone; });
  }
  function getMetrics() {
    var list = nodesInScope();
    var sp = 0, sf = 0;
    for (var i = 0; i < list.length; i++) {
      sp += effPressure(list[i].id, state.timeIndex);
      sf += effFlow(list[i].id, state.timeIndex);
    }
    var vis = visibleAlerts();
    var unacked = 0;
    vis.forEach(function (a) { if (!state.ack[a.id]) unacked++; });
    return {
      online: NODES.length,
      avgPressure: sp / Math.max(1, list.length),
      totalFlow: sf,
      mnf: zoneMnf(state.zone),
      leakageRate: leakageRate(),
      alertsTotal: vis.length,
      alertsUnacked: unacked
    };
  }

  // ---------- build map ----------
  var svg = $('network');
  var NS = 'http://www.w3.org/2000/svg';
  var nodeEls = [], pipeEls = [];
  function buildMap() {
    var gPipes = document.createElementNS(NS, 'g');
    gPipes.setAttribute('id', 'pipes-layer');
    PIPES.forEach(function (p) {
      var a = nodeById[p.from], b = nodeById[p.to];
      var line = document.createElementNS(NS, 'line');
      line.setAttribute('class', 'pipe');
      line.setAttribute('data-id', p.id);
      line.setAttribute('data-zone', p.zone);
      line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
      line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
      var w = p.dn >= 600 ? 4.4 : p.dn >= 500 ? 3.2 : p.dn >= 400 ? 2.2 : 1.5;
      line.setAttribute('stroke-width', w);
      line.setAttribute('stroke', zoneColor(p.zone));
      var t = document.createElementNS(NS, 'title');
      t.textContent = p.id + ' · DN' + p.dn + ' · ' + p.from + '→' + p.to;
      line.appendChild(t);
      line.addEventListener('click', function () { selectPipe(p.id); });
      gPipes.appendChild(line);
      pipeEls.push(line);
    });
    svg.appendChild(gPipes);

    var gNodes = document.createElementNS(NS, 'g');
    gNodes.setAttribute('id', 'nodes-layer');
    NODES.forEach(function (n) {
      var g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'node');
      g.setAttribute('data-id', n.id);
      g.setAttribute('data-zone', n.zone);
      g.setAttribute('tabindex', '0');
      g.setAttribute('role', 'button');
      g.setAttribute('aria-label', n.id + ' ' + n.name + '，' + n.type + '，' + n.zone);
      var r = n.type === '泵站' ? 7.5 : n.type === '水厂' ? 8.5 : n.type === '阀门' ? 5.4 : 4.4;
      var c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', n.x); c.setAttribute('cy', n.y); c.setAttribute('r', r);
      c.setAttribute('fill', zoneColor(n.zone));
      c.setAttribute('stroke', '#04101A');
      c.setAttribute('stroke-width', '1.5');
      g.appendChild(c);
      if (n.type === '泵站' || n.type === '水厂') {
        var lb = document.createElementNS(NS, 'text');
        lb.setAttribute('class', 'node-label');
        lb.setAttribute('x', n.x); lb.setAttribute('y', n.y - r - 4);
        lb.textContent = n.id;
        g.appendChild(lb);
      }
      var tt = document.createElementNS(NS, 'title');
      tt.textContent = n.id + ' ' + n.name + ' · ' + n.zone;
      g.appendChild(tt);
      g.addEventListener('click', function () { selectNode(n.id); });
      g.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectNode(n.id); }
      });
      gNodes.appendChild(g);
      nodeEls.push(g);
    });
    svg.appendChild(gNodes);

    var lg = $('zone-legend');
    if (lg) {
      lg.innerHTML = ZONES.map(function (z) {
        return '<span><i style="background:' + z.color + '"></i>' + z.id + ' ' + z.name + '</span>';
      }).join('');
    }
  }

  // ---------- render dynamic DOM ----------
  function buildZoneChips() {
    var box = $('zone-filter');
    box.innerHTML = '';
    var all = [{ id: 'all', name: '全部', color: '#94A3B8' }].concat(ZONES);
    all.forEach(function (z) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'zone-chip';
      b.setAttribute('data-zone', z.id);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', state.zone === z.id ? 'true' : 'false');
      b.innerHTML = '<i style="background:' + z.color + '"></i>' + (z.id === 'all' ? '全部' : z.id + ' ' + z.name);
      b.addEventListener('click', function () { setZone(z.id); });
      box.appendChild(b);
    });
  }
  function refreshZoneChips() {
    var chips = $('zone-filter').querySelectorAll('.zone-chip');
    for (var i = 0; i < chips.length; i++) {
      chips[i].setAttribute('aria-selected', chips[i].getAttribute('data-zone') === state.zone ? 'true' : 'false');
    }
  }

  function refreshMap() {
    var t = state.timeIndex;
    var alarmSet = {};
    state.alerts.forEach(function (a) {
      if (!state.ack[a.id] && a.startIdx <= t && t <= a.endIdx) alarmSet[a.node] = true;
    });
    state.injected.forEach(function (inj) { if (t >= inj.at) alarmSet[inj.node] = true; });

    for (var i = 0; i < nodeEls.length; i++) {
      var el = nodeEls[i];
      var id = el.getAttribute('data-id');
      var zone = el.getAttribute('data-zone');
      var cls = 'node';
      if (state.zone !== 'all' && zone !== state.zone) cls += ' is-dim';
      if (state.selectedNode === id) cls += ' is-selected';
      if (alarmSet[id]) cls += ' is-alarm';
      el.setAttribute('class', cls);
    }
    for (var j = 0; j < pipeEls.length; j++) {
      var pe = pipeEls[j];
      var pcls = 'pipe';
      if (state.zone !== 'all' && pe.getAttribute('data-zone') !== state.zone) pcls += ' is-dim';
      if (state.selectedPipe === pe.getAttribute('data-id')) pcls += ' is-selected';
      pe.setAttribute('class', pcls);
    }
  }

  function updateKpis() {
    var m = getMetrics();
    $('kpi-online').textContent = String(m.online);
    $('kpi-pressure').textContent = m.avgPressure.toFixed(2);
    $('kpi-flow').textContent = fmtInt(m.totalFlow);
    $('kpi-mnf').textContent = fmtInt(m.mnf);
    $('kpi-leak').textContent = m.leakageRate.toFixed(1);
    $('kpi-alerts').textContent = String(m.alertsUnacked);
    $('kpi-alerts-sub').textContent = m.alertsTotal + ' 条 / 24h';
    var leakEl = $('kpi-leak');
    leakEl.className = m.leakageRate >= 10.5 ? 'bad' : m.leakageRate >= 8.5 ? 'warn' : '';
    var alEl = $('kpi-alerts');
    alEl.className = m.alertsUnacked > 0 ? 'bad' : '';
  }

  function renderDma() {
    var box = $('dma-list');
    var mx = 0;
    ZONES.forEach(function (z) { if (z.leakage_rate > mx) mx = z.leakage_rate; });
    var sorted = ZONES.slice().sort(function (a, b) { return b.leakage_rate - a.leakage_rate; });
    box.innerHTML = sorted.map(function (z) {
      var pct = Math.round(z.leakage_rate / mx * 100);
      var hi = z.leakage_rate >= 10 ? ' hi' : '';
      return '<li class="dma-item' + (state.zone === z.id ? ' is-active' : '') + '" data-zone="' + z.id + '">' +
        '<span class="dma-name">' + esc(z.name) + '<small>' + z.id + '</small></span>' +
        '<span class="dma-bar"><i style="width:' + pct + '%;background:' + z.color + '"></i></span>' +
        '<span class="dma-val' + hi + '">' + z.leakage_rate.toFixed(1) + '%</span></li>';
    }).join('');
  }

  function renderAlerts() {
    var box = $('alert-list');
    var list = visibleAlerts().slice().sort(function (a, b) { return a.startIdx - b.startIdx || (a.id < b.id ? -1 : 1); });
    var unacked = 0;
    list.forEach(function (a) { if (!state.ack[a.id]) unacked++; });
    $('alert-badge').textContent = String(unacked);
    if (!list.length) {
      box.innerHTML = '<li style="color:var(--muted);font-size:12px;padding:6px">当前分区 24h 内无告警</li>';
      return;
    }
    box.innerHTML = list.map(function (a) {
      var acked = !!state.ack[a.id];
      var active = !acked && state.timeIndex >= a.startIdx && state.timeIndex <= a.endIdx;
      var cls = 'alert-item' + (acked ? ' is-acked' : '') + (a.startIdx > state.timeIndex ? ' is-future' : '') + (active ? ' is-active' : '');
      return '<li class="' + cls + '" data-id="' + a.id + '" data-node="' + a.node + '">' +
        '<i class="al-dot ' + a.level + '"></i>' +
        '<div><p class="al-title">' + esc(a.type) + '<span class="al-node">' + a.node + '</span></p>' +
        '<p class="al-meta">' + esc(a.startTime) + ' · ' + esc(a.message) + ' · ' + a.value + a.unit + '</p></div>' +
        '<button class="al-ack' + (acked ? ' done' : '') + '" type="button" data-ack="' + a.id + '" aria-label="确认告警 ' + a.id + '">' + (acked ? '已确认' : '确认') + '</button></li>';
    }).join('');
  }

  function renderPumps() {
    var box = $('pump-list');
    box.innerHTML = PUMPS.map(function (pm) {
      var on = !!state.pumps[pm.id];
      return '<div class="pump-row"><div><p class="pump-name">' + esc(pm.name) + '</p>' +
        '<p class="pump-meta">' + pm.id + ' · ' + pm.node + ' · ' + pm.zone + '</p></div>' +
        '<button class="switch' + (on ? ' on' : '') + '" id="pump-' + pm.id + '" type="button" role="switch" aria-checked="' + on + '" aria-label="泵站 ' + pm.id + ' ' + esc(pm.name) + ' 开关"><span></span></button></div>';
    }).join('');
  }

  function renderDetail() {
    var title = $('detail-title'), body = $('detail-body'), clr = $('btn-clear-sel');
    var t = state.timeIndex;
    if (state.selectedNode && nodeById[state.selectedNode]) {
      var n = nodeById[state.selectedNode];
      clr.hidden = false;
      title.textContent = n.id + ' · ' + n.name;
      var p = effPressure(n.id, t), f = effFlow(n.id, t);
      var c = DATA.series[n.id].chlorine[OFFSET + t], tu = DATA.series[n.id].turbidity[OFFSET + t];
      var act = state.alerts.filter(function (a) {
        return a.node === n.id && state.timeIndex >= a.startIdx && state.timeIndex <= a.endIdx && !state.ack[a.id];
      });
      var pills = act.length
        ? act.map(function (a) { return '<span class="pill alarm">' + esc(a.type) + ' · ' + a.value + a.unit + '</span>'; }).join('')
        : '<span class="pill ok">当前时刻正常</span>';
      body.innerHTML =
        '<div class="detail-tags"><span class="dtag">' + n.id + '</span><span class="dtag zone">' + n.zone + ' ' + esc(zoneById[n.zone].name) + '</span><span class="dtag">' + esc(n.type) + '</span><span class="dtag">高程 ' + n.elevation_m + ' m</span></div>' +
        '<div class="metrics-4">' +
        '<div class="m4"><span>压力 MPa</span><b>' + p.toFixed(2) + '</b></div>' +
        '<div class="m4"><span>流量 m³/h</span><b>' + fmtInt(f) + '</b></div>' +
        '<div class="m4"><span>余氯 mg/L</span><b>' + c.toFixed(2) + '</b></div>' +
        '<div class="m4"><span>浊度 NTU</span><b>' + tu.toFixed(2) + '</b></div></div>' +
        '<div class="detail-status">状态 ' + pills + '</div>' +
        '<div class="detail-actions"><button class="btn danger sm" id="btn-inject-node" type="button">在此节点模拟骤降</button></div>';
      var injBtn = $('btn-inject-node');
      if (injBtn) injBtn.addEventListener('click', function () { injectAlertAt(n.id); });
    } else if (state.selectedPipe && pipeById[state.selectedPipe]) {
      var pp = pipeById[state.selectedPipe];
      var a = nodeById[pp.from], b = nodeById[pp.to];
      clr.hidden = false;
      title.textContent = pp.id + ' · 管段详情';
      body.innerHTML =
        '<div class="detail-tags"><span class="dtag">' + pp.id + '</span><span class="dtag zone">' + pp.zone + '</span><span class="dtag">DN' + pp.dn + '</span><span class="dtag">L=' + Math.round(pp.length_m) + ' m</span></div>' +
        '<p class="pipe-route"><b>' + a.id + '</b> ' + esc(a.name) + ' ⇄ <b>' + b.id + '</b> ' + esc(b.name) + '</p>' +
        '<div class="metrics-4">' +
        '<div class="m4"><span>设计流量 m³/h</span><b>' + pp.design_flow.toFixed(1) + '</b></div>' +
        '<div class="m4"><span>管径 DN</span><b>' + pp.dn + '</b></div>' +
        '<div class="m4"><span>长度 m</span><b>' + Math.round(pp.length_m) + '</b></div>' +
        '<div class="m4"><span>所属 DMA</span><b>' + pp.zone + '</b></div></div>' +
        '<div class="detail-actions"><button class="btn ghost sm" id="btn-pick-from" type="button">选起点 ' + pp.from + '</button>' +
        '<button class="btn ghost sm" id="btn-pick-to" type="button">选终点 ' + pp.to + '</button></div>';
      var bf = $('btn-pick-from'), bt = $('btn-pick-to');
      if (bf) bf.addEventListener('click', function () { selectNode(pp.from); });
      if (bt) bt.addEventListener('click', function () { selectNode(pp.to); });
    } else {
      clr.hidden = true;
      title.textContent = '节点 / 管段详情';
      body.innerHTML = '<p class="empty">点击 GIS 拓扑中的节点或管段查看详情</p>';
    }
  }

  // ---------- chart ----------
  var chartGeom = null;
  function chartSeries() {
    var p = [], f = [], t, i;
    if (state.selectedNode) {
      var s = DATA.series[state.selectedNode];
      for (t = 0; t < WIN; t++) { p.push(s.pressure[OFFSET + t]); f.push(s.flow[OFFSET + t]); }
      return { p: p, f: f };
    }
    var list = nodesInScope();
    for (t = 0; t < WIN; t++) {
      var sp = 0, sf = 0;
      for (i = 0; i < list.length; i++) {
        var sx = DATA.series[list[i].id];
        sp += sx.pressure[OFFSET + t];
        sf += sx.flow[OFFSET + t];
      }
      p.push(sp / list.length);
      f.push(sf);
    }
    return { p: p, f: f };
  }
  function drawChart() {
    var cvs = $('trend'), wrap = cvs.parentElement;
    var W = wrap.clientWidth, H = wrap.clientHeight;
    if (W < 10 || H < 10) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cvs.width !== Math.round(W * dpr) || cvs.height !== Math.round(H * dpr)) {
      cvs.width = Math.round(W * dpr);
      cvs.height = Math.round(H * dpr);
    }
    var ctx = cvs.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var pad = { l: 44, r: 48, t: 12, b: 24 };
    var pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    var ser = chartSeries(), p = ser.p, f = ser.f;
    var pMin = Infinity, pMax = -Infinity, fMax = 0, i;
    for (i = 0; i < WIN; i++) {
      if (p[i] < pMin) pMin = p[i];
      if (p[i] > pMax) pMax = p[i];
      if (f[i] > fMax) fMax = f[i];
    }
    var pPad = Math.max(0.02, (pMax - pMin) * 0.18);
    pMin -= pPad; pMax += pPad; fMax = fMax * 1.15 || 1;
    chartGeom = { pad: pad, pw: pw, ph: ph, W: W, H: H };

    ctx.font = '10px Consolas, monospace';
    ctx.textBaseline = 'middle';
    for (var g = 0; g <= 4; g++) {
      var y = pad.t + ph * g / 4;
      ctx.strokeStyle = 'rgba(125,211,252,0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
      var pv = pMax - (pMax - pMin) * g / 4, fv = fMax - fMax * g / 4;
      ctx.fillStyle = '#22D3EE'; ctx.textAlign = 'right';
      ctx.fillText(pv.toFixed(2), pad.l - 6, y);
      ctx.fillStyle = '#60A5FA'; ctx.textAlign = 'left';
      ctx.fillText(String(Math.round(fv)), pad.l + pw + 6, y);
    }
    ctx.fillStyle = '#8FA9BE'; ctx.textAlign = 'center';
    for (var k = 0; k < WIN; k += 36) {
      var x = pad.l + pw * k / (WIN - 1);
      ctx.fillText(DATA.windowTimes[k].slice(11), x, pad.t + ph + 12);
    }
    function fx(t) { return pad.l + pw * t / (WIN - 1); }
    function fyP(v) { return pad.t + ph * (1 - (v - pMin) / (pMax - pMin)); }
    function fyF(v) { return pad.t + ph * (1 - v / fMax); }

    ctx.beginPath();
    ctx.moveTo(fx(0), fyF(f[0]));
    for (i = 1; i < WIN; i++) ctx.lineTo(fx(i), fyF(f[i]));
    ctx.lineTo(fx(WIN - 1), pad.t + ph);
    ctx.lineTo(fx(0), pad.t + ph);
    ctx.closePath();
    var grad = ctx.createLinearGradient(0, pad.t, 0, pad.t + ph);
    grad.addColorStop(0, 'rgba(96,165,250,0.28)');
    grad.addColorStop(1, 'rgba(96,165,250,0.02)');
    ctx.fillStyle = grad; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(fx(0), fyF(f[0]));
    for (i = 1; i < WIN; i++) ctx.lineTo(fx(i), fyF(f[i]));
    ctx.strokeStyle = 'rgba(96,165,250,0.85)'; ctx.lineWidth = 1.4; ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(fx(0), fyP(p[0]));
    for (i = 1; i < WIN; i++) ctx.lineTo(fx(i), fyP(p[i]));
    ctx.strokeStyle = '#22D3EE'; ctx.lineWidth = 2; ctx.stroke();

    var cx = fx(state.timeIndex);
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(230,241,250,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx, pad.t); ctx.lineTo(cx, pad.t + ph); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(cx, fyP(p[state.timeIndex]), 4, 0, Math.PI * 2);
    ctx.fillStyle = '#22D3EE'; ctx.fill();
    ctx.strokeStyle = '#04101A'; ctx.lineWidth = 1.5; ctx.stroke();

    if (state.hoverIdx >= 0) {
      var hx = fx(state.hoverIdx);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(hx, pad.t); ctx.lineTo(hx, pad.t + ph); ctx.stroke();
    }
  }
  function onChartMove(ev) {
    if (!chartGeom) return;
    var rect = $('trend').getBoundingClientRect();
    var x = ev.clientX - rect.left;
    var pad = chartGeom.pad, pw = chartGeom.pw;
    var t = Math.round((x - pad.l) / pw * (WIN - 1));
    t = clamp(t, 0, WIN - 1);
    state.hoverIdx = t;
    var ser = chartSeries();
    var tip = $('chart-tip');
    tip.hidden = false;
    tip.textContent = DATA.windowTimes[t].slice(5) + ' · 压力 ' + ser.p[t].toFixed(2) + ' MPa · 流量 ' + Math.round(ser.f[t]) + ' m³/h';
    var px = pad.l + pw * t / (WIN - 1);
    tip.style.left = clamp(px, 90, chartGeom.W - 90) + 'px';
    tip.style.top = '54px';
    drawChart();
  }
  function onChartLeave() {
    state.hoverIdx = -1;
    $('chart-tip').hidden = true;
    drawChart();
  }

  // ---------- actions ----------
  function setZone(zid) {
    if (zid !== 'all' && !zoneById[zid]) return;
    state.zone = zid;
    updateView();
  }
  function selectNode(nid) {
    if (!nodeById[nid]) return;
    state.selectedNode = nid;
    state.selectedPipe = null;
    updateView();
  }
  function selectPipe(pid) {
    if (!pipeById[pid]) return;
    state.selectedPipe = pid;
    state.selectedNode = null;
    updateView();
  }
  function setTimeIndex(i) {
    var v = Number(i);
    if (isNaN(v)) return;
    state.timeIndex = clamp(Math.round(v), 0, WIN - 1);
    updateView();
  }
  function stopTimer() {
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
  }
  function play() {
    if (state.playing) return;
    state.playing = true;
    state.timer = setInterval(function () {
      state.timeIndex = (state.timeIndex + 1) % WIN;
      updateView();
    }, 600);
    updateView();
  }
  function pause() {
    state.playing = false;
    stopTimer();
    updateView();
  }
  function togglePlay() { if (state.playing) pause(); else play(); }
  function setPump(pid, on) {
    if (!state.pumps.hasOwnProperty(pid)) return;
    state.pumps[pid] = !!on;
    updateView();
  }
  function injectAlertAt(nid) {
    var n = nodeById[nid];
    if (!n) { n = nodeById['N18']; nid = 'N18'; }
    state.injected.push({ node: nid, at: state.timeIndex });
    state.alerts.push({
      id: 'X' + (state.seq++), sim: true, type: '压力骤降(模拟)', level: 'critical',
      node: nid, zone: n.zone, startIdx: state.timeIndex, endIdx: WIN - 1,
      startTime: '模拟注入', metric: 'pressure', unit: 'MPa',
      value: effPressure(nid, state.timeIndex).toFixed(2), message: '人工注入：' + nid + ' 压力骤降 0.15 MPa'
    });
    updateView();
  }
  function injectAlert() {
    var nid = state.selectedNode;
    if (!nid) {
      if (state.zone !== 'all') {
        var zs = NODES.filter(function (n) { return n.zone === state.zone; });
        nid = zs.length ? zs[Math.min(3, zs.length - 1)].id : 'N18';
      } else nid = 'N18';
    }
    injectAlertAt(nid);
  }
  function resetAll() {
    pause();
    state.zone = 'all';
    state.selectedNode = null;
    state.selectedPipe = null;
    state.timeIndex = WIN - 1;
    state.pumps = { P1: true, P2: true, P3: true, P4: true };
    state.injected = [];
    state.ack = {};
    state.alerts = baseAlerts.map(function (a) { var o = {}; Object.keys(a).forEach(function (k) { o[k] = a[k]; }); return o; });
    state.seq = 1;
    state.hoverIdx = -1;
    $('chart-tip').hidden = true;
    updateView();
  }
  function toggleAck(id) {
    state.ack[id] = !state.ack[id];
    updateView();
  }

  function updateView() {
    var t = state.timeIndex;
    $('clock').textContent = DATA.windowTimes[t];
    $('time-label').textContent = DATA.windowTimes[t].slice(5);
    var sl = $('time-slider');
    if (document.activeElement !== sl) sl.value = String(t);
    $('live-text').textContent = state.playing ? '回放中 · 10min/帧' : '回放就绪';
    $('live-chip').className = 'chip' + (state.playing ? ' is-playing' : '');
    $('btn-play').textContent = state.playing ? '⏸ 暂停' : '▶ 回放';
    refreshZoneChips();
    updateKpis();
    refreshMap();
    renderDma();
    renderAlerts();
    renderPumps();
    renderDetail();
    $('chart-scope').textContent = state.selectedNode
      ? (state.selectedNode + ' 单点')
      : (state.zone === 'all' ? '全域均值 / 合计' : state.zone + ' ' + zoneById[state.zone].name);
    drawChart();
    var off = [];
    PUMPS.forEach(function (pm) { if (!state.pumps[pm.id]) off.push(pm.id); });
    var note = off.length
      ? '已模拟关停：' + off.join('、') + '（所属 DMA 压力 -0.055 MPa）'
      : '关闭泵站会降低所属 DMA 压力；模拟骤降会在当前时刻新增一条告警。';
    if (state.injected.length) note += ' 已注入骤降 ' + state.injected.length + ' 处。';
    $('sim-note').textContent = note;
  }

  // ---------- API ----------
  var api = {
    version: '1.0.0',
    getState: function () {
      var pumps = {};
      Object.keys(state.pumps).forEach(function (k) { pumps[k] = state.pumps[k]; });
      return {
        zone: state.zone, selectedNode: state.selectedNode, selectedPipe: state.selectedPipe,
        timeIndex: state.timeIndex, playing: state.playing, pumps: pumps,
        alertCount: state.alerts.length, injected: state.injected.length,
        acked: Object.keys(state.ack).filter(function (k) { return state.ack[k]; })
      };
    },
    getMetrics: function () { return getMetrics(); },
    getTopology: function () {
      return { nodes: NODES.length, pipes: PIPES.length, zones: ZONES.length, pumps: PUMPS.length };
    },
    getAlerts: function () { return visibleAlerts().map(function (a) { return { id: a.id, type: a.type, node: a.node, zone: a.zone, startIdx: a.startIdx, endIdx: a.endIdx, value: a.value, acked: !!state.ack[a.id] }; }); },
    setZone: function (z) { setZone(z); return state.zone; },
    selectNode: function (id) { selectNode(id); return state.selectedNode; },
    selectPipe: function (id) { selectPipe(id); return state.selectedPipe; },
    setTimeIndex: function (i) { setTimeIndex(i); return state.timeIndex; },
    play: function () { play(); return true; },
    pause: function () { pause(); return true; },
    setPump: function (id, on) { setPump(id, on); return !!state.pumps[id]; },
    injectAlert: function () { injectAlert(); return state.alerts.length; },
    injectAlertAt: function (id) { injectAlertAt(id); return state.alerts.length; },
    ackAlert: function (id) { toggleAck(id); return !!state.ack[id]; },
    reset: function () { resetAll(); return true; },
    perf: function (n) {
      var count = Math.max(1, Math.floor(n || 60));
      var t0 = performance.now();
      for (var i = 0; i < count; i++) {
        updateKpis(); refreshMap(); renderDma(); renderAlerts(); drawChart();
      }
      var ms = performance.now() - t0;
      return { samples: count, ms: ms, msPer: ms / count };
    }
  };
  window.__aqua = api;

  // ---------- events ----------
  $('dma-list').addEventListener('click', function (ev) {
    var li = ev.target.closest ? ev.target.closest('.dma-item') : null;
    if (li) setZone(li.getAttribute('data-zone'));
  });
  $('alert-list').addEventListener('click', function (ev) {
    var ack = ev.target.closest ? ev.target.closest('.al-ack') : null;
    if (ack) { ev.stopPropagation(); toggleAck(ack.getAttribute('data-ack')); return; }
    var li = ev.target.closest ? ev.target.closest('.alert-item') : null;
    if (li) selectNode(li.getAttribute('data-node'));
  });
  $('pump-list').addEventListener('click', function (ev) {
    var sw = ev.target.closest ? ev.target.closest('.switch') : null;
    if (!sw) return;
    var pid = sw.id.replace('pump-', '');
    setPump(pid, !state.pumps[pid]);
  });
  $('btn-play').addEventListener('click', togglePlay);
  $('btn-reset').addEventListener('click', resetAll);
  $('btn-inject').addEventListener('click', injectAlert);
  $('btn-clear-sel').addEventListener('click', function () { state.selectedNode = null; state.selectedPipe = null; updateView(); });
  $('time-slider').addEventListener('input', function () {
    setTimeIndex(parseInt(this.value, 10));
  });
  var cvs = $('trend');
  cvs.addEventListener('mousemove', onChartMove);
  cvs.addEventListener('mouseleave', onChartLeave);
  window.addEventListener('resize', function () { drawChart(); });

  window.addEventListener('keydown', function (ev) {
    var t = ev.target;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    if (ev.code === 'Space' && t && t.tagName === 'BUTTON') return;
    if (ev.code === 'Space') { ev.preventDefault(); togglePlay(); }
  });

  // ---------- boot ----------
  buildZoneChips();
  buildMap();
  updateView();
})();

