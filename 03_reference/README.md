# 参考成品说明：水脉 AQUA GRID

纯静态、零依赖、离线可运行的城市供水管网监控看板参考实现。

## 1. 启动（无需构建）

```bash
cd 03_reference
python -m http.server 8080
# 浏览器打开 http://localhost:8080
```

也可以直接双击 `index.html`（数据内嵌在 `js/scada-data.js`，无 fetch、无 CDN、无第三方库）。

文件结构：

- `index.html` — 页面骨架（顶栏 / 6 KPI / 分区 chip / 拓扑 / 趋势图 / 回放 / 4 个侧栏卡片）
- `css/style.css` — 设计 token、布局、响应式（三档）、无障碍焦点样式
- `js/scada-data.js` — 合成数据（由 `tools/gen_data.py` 从 `02_assets/data/scada.json` 同步生成）
- `js/app.js` — 渲染与交互 + `window.__aqua` 验收接口
- `verify/verify.mjs` — Playwright 自动验收 15 项
- `verify/capture.mjs` — 重新生成三档截图
- `verify/package.json` / `verify/env.txt` / `verify/run_output.txt` — 依赖、真实环境、真实运行输出
- `screenshots/` — desktop-1440.png / tablet-1024.png / mobile-390.png

## 2. 操作方式

| 操作 | 说明 |
|---|---|
| 分区 chip（全部 + 6 DMA） | 切换后拓扑 / KPI / 趋势图 / 告警流 / 排行联动；非当前区节点与管段变暗 |
| 点击节点 / 管段（或 Tab + Enter） | 详情卡显示：节点（编号/名称/类型/高程/区/压力/流量/余氯/浊度/告警）或管段（起终点/DN/长度/设计流量） |
| 告警条目 | 点击定位节点；右侧「确认」→ 未确认数 −1 |
| DMA 漏损排行 | 点击某个 DMA 行 → 进入该分区筛选 |
| 播放 / 暂停（或空格） | 以 600ms/帧 回放 24h 数据（144 帧，循环） |
| 时间滑杆 | 0–143，拖到任意帧：全部视图按该帧重算 |
| 泵站开关 P1–P4 | 关停 → 所属 DMA 压力 −0.055 MPa、流量 ×0.86；再开恢复 |
| 模拟压力骤降 | 对当前选中节点（未选则 N18 / 分区默认节点）注入 −0.15 MPa 与 1 条模拟告警 |
| 重置视图 | 恢复默认：全部分区、无选中、泵站全开、注入清空、确认清空、timeIndex=143 |

## 3. 自动验收（真实命令与输出）

```bash
cd 03_reference
node verify/verify.mjs
```

本次真实运行（Windows 11 / Node v24.19.0 / Playwright 1.66.1 / Microsoft Edge 159.0.4402.78 headless）输出见 `verify/run_output.txt`，摘要：

- `RESULT 15 PASS / 0 FAIL (total 15)`
- 关键实测：T02 平均压力 0.4266（与原始数据均值一致）；T03 DMA-03 筛选 40 节点变暗、平均压力 0.4022；T08 告警 6→7；T09 关停 P1 平均压力 0.4266→0.4174（Δ=0.0092）；T12 390px scrollWidth=390；T14 刷新平均 0.79 ms。

在完全干净的机器上复跑：

```bash
cd 03_reference/verify
npm install
npx playwright install chromium
node verify.mjs
```

`verify.mjs` 会先尝试 Playwright 自带 Chromium；若未安装则自动回退系统 Edge（`channel: 'msedge'`，可用 `PW_CHANNEL` 覆盖）。

## 4. 确定性接口 `window.__aqua`

- `version` = `"1.0.0"`
- `getState()` → `{zone, selectedNode, selectedPipe, timeIndex, playing, pumps, alertCount, injected, acked}`
- `getMetrics()` → `{online, avgPressure, totalFlow, mnf, leakageRate, alertsTotal, alertsUnacked}`
- `getTopology()` → `{nodes: 48, pipes: 72, zones: 6, pumps: 4}`
- `getAlerts()` → 当前可见告警（按分区过滤）
- `setZone(id)` / `selectNode(id)` / `selectPipe(id)` / `setTimeIndex(i)`
- `play()` / `pause()` / `setPump(id, on)` / `injectAlert()` / `injectAlertAt(nodeId)` / `ackAlert(id)` / `reset()`
- `perf(n)` → `{samples, ms, msPer}` 连续 n 次完整刷新耗时

## 5. 已知限制

- 数据为合成；压力 / 流量为统计合成模型，不是水力学求解结果。
- 泵站关停效果是线性近似（−0.055 MPa、×0.86），不做管网水力平衡重算。
- 趋势图历史序列不叠加泵站 / 注入推演（推演只作用于当前时刻的 KPI、详情与拓扑告警态）。
- 自动验收在 Windows + Edge（Chromium）实跑；Firefox / Safari 未实机验证。
- 360px 以下超窄屏未在本仓库测试（rubric 以 390px 为准）。

