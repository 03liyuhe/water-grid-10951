# 设计规范：水脉 AQUA GRID · 城市供水管网 GIS 压力与漏损监控台

## 1. 视觉基调

- 关键词：深夜调度中心、水务、精密仪控、低调但信息密度高。
- 深海军蓝底（#04101A）+ 青色强调（#22D3EE）+ 蓝色辅助（#60A5FA）；6 个 DMA 各有固定色（用于拓扑与漏损条）；告警用玫红（#FB7185）、警告用琥珀（#FBBF24）。
- 所有数字用等宽字体（Cascadia Mono / Consolas），避免跳动；不打包字体文件。

## 2. 设计 Token

| Token | 值 | 用途 |
|---|---|---|
| `--bg` | `#04101A` | 页面底色（叠两处径向渐变） |
| `--panel` | `#0A1B27 → #06141F` | 卡片背景渐变 |
| `--line` | `rgba(125,211,252,0.13)` | 卡片 / 控件描边 |
| `--text / --muted` | `#E6F1FA / #8FA9BE` | 主文字 / 次级文字 |
| `--accent / --accent-2` | `#22D3EE / #60A5FA` | 压力线 / 流量线、选中态 |
| `--green / --amber / --danger` | `#34D399 / #FBBF24 / #FB7185` | 正常 / 警告 / 告警 |
| DMA 色 | DMA-01 `#22D3EE`、DMA-02 `#60A5FA`、DMA-03 `#34D399`、DMA-04 `#FBBF24`、DMA-05 `#F472B6`、DMA-06 `#A78BFA` | 拓扑节点 / 管段 / 漏损条 / legend |

## 3. 布局与栅格

- 顶栏 56px：左为水滴 logo +「水脉 · AQUA GRID」+ 副标题；右为回放状态胶囊（回放就绪/回放中）+ 当前回放时间（等宽）。
- KPI 条：6 列网格（≥1180px），每卡：11px 标签 + 21px 等宽数字 + 10px 说明；≤1180px 3 列；≤640px 2 列。漏损率 ≥10.5 显示红色、≥8.5 琥珀色；告警数 >0 红色。
- 工具栏：7 个分区 chip（全部 + DMA-01…06，带色点）；右侧「重置视图」。≤640px chip 自动换行。
- 主区 `grid-template-columns: minmax(0,1fr) 352px`：
  - 左列：GIS 拓扑卡（SVG 1000×560 viewBox，自适应宽高比）、24h 趋势卡（canvas 高 216px + 回放条）。
  - 右侧：DMA 漏损排行卡、告警流卡（列表最大高 236px 滚动）、调度推演卡、节点/管段详情卡。
  - ≤960px：单栏，侧栏改 2 列网格；≤640px：全部 1 列。
- 页脚一行小字说明数据合成与 `window.__aqua`。

## 4. 数据与字段（与 02_assets/data/scada.json 一致）

- 顶层：`meta`（seed/interval_min/points=1008/window_points=144/window_start/window_end）、`zones`（6 个：id/name/color/leakage_rate/mnf）、`nodes`（48 个：id/name/type/zone/x/y/elevation_m）、`pipes`（72 条：id/from/to/dn/length_m/zone/design_flow）、`pumps`（4 座：id/node/zone/name）、`windowTimes`（144 个时间标签）、`series`（按节点 id：pressure/flow/chlorine/turbidity 各 1008 点）、`alerts`（6 条：id/type/level/node/zone/startIdx/endIdx/startTime/metric/value/unit/message）。
- 窗口：`timeIndex` ∈ [0,143] 映射到全序列 `OFFSET + timeIndex`，`OFFSET = 1008 − 144 = 864`。
- 预置告警（窗口内索引）：A01 浊度超标 N07 (20–28)；A02 压力骤降 N18 (50–62)；A03 余氯偏低 N40 (100–112)；A04–A06 余氯偏低 N41 (100–100, 102–106, 108–112)。

## 5. 交互规格

### 5.1 拓扑（SVG）

- 节点渲染为 `<g class="node" data-id data-zone tabindex="0" role="button" aria-label>` + `<circle r>`：泵站 r=7.5、水厂 r=8.5、阀门 r=5.4、监测点 r=4.4；泵站/水厂额外显示 8.5px 编号文字。点击或 Enter/Space → `selectNode(id)`。
- 管段 `<line class="pipe" data-id data-zone>`，线宽按 DN：600→4.4、500→3.2、400→2.2、300→1.5，颜色取所属 DMA 色；点击 → `selectPipe(id)`。
- 状态类：`is-dim`（分区筛选下不属于当前区，opacity .14 / 管段 .07 且不可点）、`is-selected`（白色描边 / 管段变白加发光）、`is-alarm`（未确认且 startIdx ≤ t ≤ endIdx 的节点，或已注入骤降的节点：玫红填充 + 呼吸动画）。

### 5.2 KPI 计算规则（与 verify 对齐）

- 在线节点：固定 48。
- 平均压力：`nodesInScope` 的 `effPressure` 算术平均，保留两位小数。
- 总流量：`nodesInScope` 的 `effFlow` 求和，取整并千分位。
- 夜间最小流量（mnf）：`nodesInScope` 在 144 帧内总流量的最小值（取整）。按分区缓存。
- 漏损率：`nodesInScope` 对应 DMA 的 `leakage_rate` 的算术平均，保留 1 位小数。
- 告警：`visibleAlerts`（按分区过滤）中未确认条数为主数字；副标题为 `可见告警总数 + " 条 / 24h"`。

### 5.3 调度推演规则（effPressure / effFlow）

- 泵站关停：该泵站所属 DMA 的所有节点 `pressure − 0.055 MPa`、`flow × 0.86`（不改变原始 SCADA 序列与历史趋势图，只作用于当前 KPI / 详情 / 当前时刻拓扑告警判断）。
- 模拟压力骤降（`injectAlertAt(node)`）：在当前 `timeIndex` 起对该节点 `pressure − 0.15 MPa`，并新增一条 `sim=true` 告警（`id = X1, X2…`、`startIdx=当前帧`、`endIdx=143`、等级 critical）。
- 重置视图：清空分区、选择、泵站全开、注入清空、确认清空、告警恢复 6 条预置、timeIndex 回到 143（窗口末帧）。

### 5.4 回放

- `play()`：`setInterval` 600ms，`timeIndex = (timeIndex + 1) % 144`；`pause()` 清除 interval；按钮文字「▶ 回放 / ⏸ 暂停」；状态胶囊「回放就绪 / 回放中 · 10min/帧」。
- 滑杆 `input#time-slider`（0–143）：`input` 事件 → `setTimeIndex(value)`。
- 任意时刻刷新：KPI、拓扑 alarm/选中、告警 future/active/acked 状态、DMA 高亮、详情数值、趋势图游标统一重算。

### 5.5 趋势图（Canvas）

- 画布随容器尺寸 + DPR（上限 2）；`pad = {l:44,r:48,t:12,b:24}`。
- 左轴压力（青色 #22D3EE 折线，2px），右轴流量（#60A5FA 1.4px 折线 + 0.28→0.02 渐变面积）；4 条水平网格线；x 轴每 36 帧一个 HH:MM 标签。
- 数据范围：选中节点 → 该节点 24h 序列；否则 `nodesInScope` 均值（压力）/ 合计（流量）。
- 当前时刻白色虚线 + 压力圆点；悬浮时灰色竖线 + `#chart-tip` tooltip（MM-DD HH:MM · 压力 x.xx MPa · 流量 n m³/h）。

### 5.6 键盘与无障碍

- `Space`（焦点不在按钮/输入时）切换回放；节点 Enter/Space 选中；所有按钮 / 滑杆 / 节点有 `aria-label` 或可见文本；分区 chip 用 `role=tab` + `aria-selected`；泵站开关 `role=switch` + `aria-checked`；`:focus-visible` 2px 青色 outline。

## 6. 确定性接口 `window.__aqua`（v1.0.0）

| 成员 | 说明 |
|---|---|
| `getState()` | `{zone, selectedNode, selectedPipe, timeIndex, playing, pumps, alertCount, injected, acked}` |
| `getMetrics()` | `{online, avgPressure, totalFlow, mnf, leakageRate, alertsTotal, alertsUnacked}` |
| `getTopology()` | `{nodes:48, pipes:72, zones:6, pumps:4}` |
| `getAlerts()` | 可见告警数组（含 startIdx/endIdx/acked） |
| `setZone(id)` / `selectNode(id)` / `selectPipe(id)` | 状态切换，返回新值 |
| `setTimeIndex(i)` | 0–143 |
| `play()` / `pause()` | 回放控制 |
| `setPump(id,on)` / `injectAlert()` / `injectAlertAt(id)` / `ackAlert(id)` | 推演与告警 |
| `reset()` | 等价于「重置视图」 |
| `perf(n)` | 连续 n 次完整刷新，返回 `{samples, ms, msPer}` |

