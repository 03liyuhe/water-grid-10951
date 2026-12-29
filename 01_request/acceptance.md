# 验收标准：水脉 AQUA GRID · 城市供水管网 GIS 压力与漏损监控台

本文件把平台验收标准（AC1–AC5）拆成可判定条目，与 `04_rubric/rubric.md`、`03_reference/verify/verify.mjs` 一一对应。

## 0. 平台验收标准 → 本仓库交付对照

| 平台标准 | 本仓库对应 |
|---|---|
| 1. 一道完整的「运维监控·Visual Coding 数据看板·专家」题：原始需求、输入素材、参考成品、rubric 四部分齐全，放一个目录/仓库 | `01_request/`、`02_assets/`、`03_reference/`、`04_rubric/`、`05_provenance/` 五目录同仓；根 `README.md` 导航 |
| 2. 参考成品能在干净环境启动运行，与原始需求逐条对应，达可交付水准 | 纯静态零依赖 `python -m http.server 8080` 即开；verify 15 项全 PASS；需求 ID（REQ-*）贯穿 01_request / design_spec / rubric |
| 3. rubric 对视觉、功能、定量结果各有可判定（是/否）的达标条件 | `04_rubric/rubric.md` 34 条是/否项分五组；`checklist.csv` 可逐条打勾 |
| 4. 附素材来源与授权说明（覆盖训练并允许改写） | `05_provenance/source.md` + `LICENSES`：全部自研合成，CC0 + MIT，覆盖 AI 训练与评测并允许改写 |
| 5. 属指定场景与题型，不与其他单重复 | `docs/duplication_check.md` + `tools/check_unique.py`：与公开数据看板 / 物理仿真单比对，主题词重叠 0 |

## 1. 参考成品验收项（自动可测，对应 verify.mjs T01–T15）

| 编号 | 验收内容 | 通过条件 | verify |
|---|---|---|---|
| A-01 | 加载 / 拓扑 | `__aqua.version === "1.0.0"`；拓扑 48 节点 / 72 管段 / 6 DMA；DOM 中 48 个 `.node`、72 个 `.pipe` | T01 |
| A-02 | KPI 与数据一致 | timeIndex=143：平均压力 = 原始数据均值（±0.001）；页面压力文本 = toFixed(2)；总流量文本 = 取整合计 | T02 |
| A-03 | DMA-03 筛选 | `setZone('DMA-03')` 后：40 个节点 `is-dim`；平均压力 = 南湖 8 节点均值；chart-scope 含 DMA-03 | T03 |
| A-04 | 点节点 | 点击 N18 → selectedNode=N18、详情标题含 N18、出现 `.node.is-selected`、详情含压力/余氯 | T04 |
| A-05 | 点管段 | 点击 P05 → selectedPipe=P05、标题含 P05、详情含 DN / 设计流量 | T05 |
| A-06 | 回放播放 / 暂停 | timeIndex=10 点回放 → 950ms 后 timeIndex>10 且 playing=true；再点暂停 → 700ms 后 timeIndex 不变 | T06 |
| A-07 | 时间轴拖动 | 滑杆设 100 → state.timeIndex=100；平均压力 = 第 100 帧原始均值；时间标签 = windowTimes[100].slice(5) | T07 |
| A-08 | 注入告警 | 点「模拟压力骤降」→ alertCount 6→7、告警列表 6→7、KPI 未确认同步为 7 | T08 |
| A-09 | 泵站推演 | 点 P1 开关 → pumps.P1=false、平均压力下降 >0.005（0.4266→0.4174）；再点恢复 | T09 |
| A-10 | 告警定位 + 确认 | 点第一条告警 → selectedNode=其节点；点其「确认」→ 未确认数 −1 | T10 |
| A-11 | DMA 排行点击 + 重置 | 点排行第一项（南湖 DMA-03）→ zone=DMA-03；点「重置视图」→ zone=all | T11 |
| A-12 | 390 宽适配 | scrollWidth ≤ innerWidth+1；拓扑 SVG 宽 >250；KPI 2 列 | T12 |
| A-13 | 无障碍名称 | 21 个 button、1 个 range、48 个 node 全部有 aria-label 或文本；node role=button & tabindex=0；unnamed=0 | T13 |
| A-14 | 性能 | `__aqua.perf(60).msPer < 20ms`（实测 0.79ms） | T14 |
| A-15 | 零报错 | 全流程无 pageerror / console.error | T15 |

## 2. 定量与人工判定条目（对应 rubric Q / V / E / A）

- **Q01** 拓扑数值：48 / 72 / 6 / 4；管段数 = 水平 42 + 垂直 30 = 72。
- **Q02** 平均压力：所有显示值保留两位小数，与 144 帧数据的均值误差 <0.001 MPa。
- **Q03** 总流量：取整千分位；时刻切换后误差 <1 m³/h。
- **Q04** MNF：全时段总流量最小值（全域 1,299 m³/h；DMA-03 205 m³/h）。
- **Q05** 漏损率：6 DMA 均值 8.9%（全域）；南湖 12.6% 显示红色。
- **Q06** 泵站关停压降：所属 DMA −0.055 MPa（全域平均 0.4266→0.4174，Δ=0.0092）。
- **Q07** 模拟骤降：当前节点压力 −0.15 MPa 且新增 1 条告警。
- **Q08** 告警窗口：6 条预置告警均在 0–143 帧内，起止索引与数据一致。
- **Q09** 性能：perf(60) 平均 <20ms；Edge 159 实测 0.79ms。
- **Q10** 版本：__aqua.version 固定 "1.0.0"。

## 3. 评分规则（rubric 用法）

1. 34 条逐条判「是 / 否」，每条等权；总分 = 「是」条数 / 34。
2. **Blocking（一票否决）**：V-01、F-01、Q-01、Q-02、E-01 任一为「否」即不合格。
3. 建议通过线：≥ 30/34 且 Blocking 全过。
4. 数据与命令须可在断网环境复跑，见 `03_reference/README.md`。

