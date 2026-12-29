# 验收 rubric：水脉 AQUA GRID · 城市供水管网 GIS 压力与漏损监控台

> 共 **34 条**是/否判定项：视觉还原 7、功能正确 10、定量指标 7、交互边界 5、无障碍 5（1:1 对应 `04_rubric/checklist.csv`）。

## 判定规则

- 每条二值判定：**是（1）/ 否（0）**，按 `判定方法 / 证据` 列观察到的客观事实判定，不做主观扣分。
- **Blocking（一票否决）**：V-01、F-01、Q-01、Q-02、E-01 任一为「否」即不通过。
- 建议通过线：≥ 30 / 34 且 Blocking 全过。
- 所有自动项均可用 `03_reference/verify/verify.mjs` 复跑（15 项，真实输出见 `verify/run_output.txt`）。

## 视觉还原（7 条）

| ID | 是/否判定项（通过条件） | 对应需求 | 判定方法 / 证据 |
|---|---|---|---|
| V-01 | 深色调色板与 DMA 固定色：页面底色为深海军蓝，拓扑上 6 个 DMA 使用 6 种固定色（#22D3EE/#60A5FA/#34D399/#FBBF24/#F472B6/#A78BFA）且与图例一致 | REQ-N01 | 截图取色 / 检查 CSS 变量与 SVG stroke |
| V-02 | 1440×900 布局：KPI 6 列；主区两栏（左主区 ≥900px、右侧栏 352±16px）；页面无横向滚动 | REQ-N01/N02 | 浏览器 1440×900 量测 |
| V-03 | 拓扑：48 节点 + 72 管段全部绘制；泵站 / 水厂 / 阀门 / 监测点半径分别为 7.5 / 8.5 / 5.4 / 4.4，泵站与水厂显示编号文字 | REQ-D02 | DOM / SVG 属性检查，截图核对 |
| V-04 | 管段线宽按 DN 分档：DN600→4.4、DN500→3.2、DN400→2.2、DN300→1.5；管段颜色跟随所属 DMA | REQ-D02 | 检查 line[stroke-width] 分布 |
| V-05 | 漏损排行按漏损率降序：南湖 12.6% 第一并标红，其余 6 项条形比例正确；告警条目含级别色点、类型、节点、时刻、数值 | REQ-D09/D07 | 截图核对 + DOM 文本 |
| V-06 | 趋势图双轴：左轴压力 4 档、右轴流量 4 档、压力青色折线 + 流量蓝色面积、当前时刻虚线 + 压力圆点、x 轴 HH:MM | REQ-D05 | 截图核对 / Canvas 采样 |
| V-07 | 三档截图无破版：1440×900 / 1024×768 / 390×844 与 screenshots/ 一致；无文字重叠、无控件截断、无横向滚动 | REQ-N02 | 逐张核对 screenshots/ 与 mock/ |

## 功能正确（10 条）

| ID | 是/否判定项（通过条件） | 对应需求 | 判定方法 / 证据 |
|---|---|---|---|
| F-01 | 加载即用：window.__aqua.version === '1.0.0'；getTopology()={48,72,6,4}；DOM 有 48 个 .node、72 个 .pipe；加载无 JS 错误 | REQ-D10 | verify T01 / T15 |
| F-02 | 点节点 N18 → selectedNode=N18、标题含 N18、.node.is-selected 出现、详情含压力/流量/余氯/浊度；点管段 P05 → 详情含 DN / 设计流量 | REQ-D03 | verify T04 / T05 |
| F-03 | 点分区 chip「DMA-03 南湖」→ zone=DMA-03、40 个节点变暗、平均压力变为该区均值、图表范围标签含 DMA-03；重置后恢复全部 | REQ-D04 | verify T03 / T11 |
| F-04 | 回放：timeIndex=10 时点「回放」，950ms 后 timeIndex>10 且 playing=true；再点暂停后 700ms 内 timeIndex 不变；按钮文案在「▶ 回放 / ⏸ 暂停」间切换 | REQ-D06 | verify T06 |
| F-05 | 时间滑杆拖到 100 → state.timeIndex=100；时间标签=windowTimes[100].slice(5)；平均压力按第 100 帧重算且与原始数据一致（±0.001） | REQ-D06 | verify T07 |
| F-06 | 点第一条告警 → 选中其节点（详情显示该节点）；再点其「确认」→ 未确认数 −1、条目变「已确认」样式 | REQ-D07 | verify T10 |
| F-07 | 点「模拟压力骤降」→ alertCount 6→7、告警列表 6→7、KPI 未确认=7、该节点 .is-alarm 高亮 | REQ-D08 | verify T08 |
| F-08 | 泵站 P1 开关：点击后 pumps.P1=false、平均压力 0.4266→0.4174；再点恢复 true 且 0.4266 | REQ-D08 | verify T09 |
| F-09 | 点 DMA 排行首行（南湖 DMA-03）→ zone=DMA-03；点「重置视图」→ zone=all | REQ-D09/D08 | verify T11 |
| F-10 | 重置完整性：选节点 + 注入 + 关 P1 + 确认 1 条 + 滑杆拖到 42 后点重置 → zone=all、selectedNode=null、selectedPipe=null、timeIndex=143、pumps 全 true、injected=0、acked=[]、alertCount=6 | REQ-D08/D06 | __aqua.reset() 后 getState() |

## 定量指标（7 条）

| ID | 是/否判定项（通过条件） | 对应需求 | 判定方法 / 证据 |
|---|---|---|---|
| Q-01 | 拓扑计数精确：48 节点、72 管段（水平 42 + 垂直 30）、6 DMA、4 泵站；每 DMA 8 节点 | REQ-D02 | verify T01 + 数据计算 |
| Q-02 | 平均压力：timeIndex=143、全域 = 0.4266 MPa（DOM 显示 0.43），与原始 series 均值误差 < 0.001 | REQ-P02 | verify T02 |
| Q-03 | 总流量：timeIndex=143、全域 = 1,353.8 → 显示 1,354（千分位），与原始求和一致 | REQ-P02 | verify T02 / 读数 |
| Q-04 | 夜间最小流量（MNF）：全域 = 1,299 m³/h；DMA-03 = 205 m³/h（= 区内 8 节点 144 帧总流量最小值） | REQ-D01/P02 | KPI 读数与数据重算 |
| Q-05 | 漏损率：全域 = 8.9%（6 DMA 算术平均）；南湖 12.6% 显示红色（≥10.5 标红） | REQ-D01/D09 | KPI 与排行读数 |
| Q-06 | 泵站关停压降：P1 属于 DMA-01（8 节点）；全域平均压降 = 8 × 0.055 / 48 = 0.00917（实测 0.4266→0.4174） | REQ-D08 | verify T09 |
| Q-07 | 性能：__aqua.perf(60).msPer < 20 ms（本机实测 0.79 ms）；15 项 verify 全部 PASS | REQ-P01 | verify T14 + run_output.txt |

## 交互边界（5 条）

| ID | 是/否判定项（通过条件） | 对应需求 | 判定方法 / 证据 |
|---|---|---|---|
| E-01 | 390×844 视口：scrollWidth=390 ≤ innerWidth+1；拓扑 SVG 宽 334px > 250；KPI 2 列 | REQ-N02 | verify T12 |
| E-02 | 1024×768 视口：无横向滚动；KPI 3 列；拓扑与侧栏均可操作（截图 tablet-1024.png） | REQ-N02 | verify 截图 / 量测 |
| E-03 | 极端时刻：timeIndex=0 与 143 均显示正常；注入后把滑杆拖回注入之前帧，不应用 −0.15 MPa 注入且无报错 | REQ-D06/D08 | 手工或脚本检查 |
| E-04 | 快速乱序操作：连点 6 个分区 chip 3 轮、点 10 次「模拟压力骤降」、连点 20 次回放/暂停 → 无 JS 错误、页面仍响应 | REQ-P03 | 手工或脚本压力操作 |
| E-05 | 连续确认全部 6 条告警 → 未确认数=0（不出现负数）；「告警（未确认）」显示 0 | REQ-D07 | 手工或脚本 |

## 无障碍（5 条）

| ID | 是/否判定项（通过条件） | 对应需求 | 判定方法 / 证据 |
|---|---|---|---|
| A-01 | 可访问名称：21 个 button 与 1 个 range 均有 aria-label 或可见文本；unnamed=0 | REQ-N03 | verify T13 |
| A-02 | 拓扑节点：48 个 .node 均 role=button、tabindex=0、aria-label 非空；Tab 可聚焦，Enter 可选中 | REQ-N03 | verify T13 + 键盘测试 |
| A-03 | 键盘操作：焦点元素有 focus-visible 2px 青色描边；空格切换回放（焦点不在按钮/输入时） | REQ-N03 | 键盘检查 |
| A-04 | 状态语义：分区 chip role=tab + aria-selected 同步；泵站开关 role=switch + aria-checked 同步 | REQ-N03 | DOM 属性检查 |
| A-05 | 不只靠颜色传达状态：告警有类型文字 + 数值；KPI 有文字标签 + 数字；状态胶囊显示「回放就绪 / 回放中」文字 | REQ-N03 | 页面检查 |

## 平台验收标准映射

| 平台标准 | 对应 rubric 组 |
|---|---|
| 1 四件套齐全 | 全部（交付结构见根 README.md） |
| 2 干净环境可运行、逐条对应 | F-01–F-10、Q-01–Q-07（verify 15 项） |
| 3 视觉/功能/定量可判定 | V-01–V-07、F-01–F-10、Q-01–Q-07 |
| 4 来源与授权 | 见 05_provenance/source.md、LICENSES |
| 5 不重复 | 见 docs/duplication_check.md |

