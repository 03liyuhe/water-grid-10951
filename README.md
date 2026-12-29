# 水脉 AQUA GRID · 城市供水管网 GIS 压力与漏损监控台（基准题交付）

Visual Coding 数据看板 · 运维监控 · 专家 ｜ 订单 #10951 ｜ 一道完整可评测的「看板类」基准题四件套。

## 仓库导航

| 路径 | 内容 | 对应平台验收标准 |
|---|---|---|
| `01_request/` | `README_zh.md`（背景 / 角色 / 6 条用户故事 / v1→v2 两轮演进 / 边界）、`design_spec.md`（token、布局、交互、API）、`acceptance.md`（AC1–AC5 对照 + 15 项自动验收表） | 1、2 |
| `02_assets/` | `data/scada.json`（48 节点 × 72 管段 × 7 天 × 10min 合成 SCADA 数据 + 6 条预置告警）、`docs/scada_sop.md`、`docs/data_dictionary.md`、`mock/*.png` 三档参考图 | 1、4 |
| `03_reference/` | 可运行参考成品（纯静态 `index.html` + `css/` + `js/`）、`README.md`、`screenshots/`、`verify/verify.mjs`（15 项自动验收）、真实运行输出 `verify/run_output.txt`、环境 `verify/env.txt` | 2 |
| `04_rubric/` | `rubric.md`（34 条是/否判定项：视觉 7 / 功能 10 / 定量 7 / 交互 5 / 无障碍 5）+ `checklist.csv` | 3 |
| `05_provenance/` | `source.md` 逐文件来源 + `LICENSES`（MIT + CC0，覆盖训练 / 评测 / 改写授权） | 4 |
| `docs/duplication_check.md` | 公开任务队列比对与去重结论（主题词重叠 0） | 5 |
| `tools/` | `gen_data.py`（合成数据生成器，固定种子）、`check_unique.py`（去重脚本） | — |
| `checksums.txt` | 全仓文件 SHA-256（`sha256sum -c checksums.txt` 可复核） | — |

## 60 秒跑起来

```bash
cd 03_reference
python -m http.server 8080
# 打开 http://localhost:8080
```

不需要安装任何依赖，不要构建，无 CDN、无第三方 JS 库、离线可跑（也可直接双击 `03_reference/index.html`）。

## 自动验收

```bash
cd 03_reference
node verify/verify.mjs
```

2026-12-29 在 Windows 11 / Node v24.19.0 / Playwright 1.66.1 / Edge 159.0.4402.78 实跑：**15 PASS / 0 FAIL**（完整原始输出见 `03_reference/verify/run_output.txt`，环境见 `verify/env.txt`）。

干净机器先安装依赖：

```bash
cd 03_reference/verify
npm install
npx playwright install chromium
node verify.mjs
```

## 核心事实（供快速核对）

- 拓扑：48 个节点（泵站 N01/N05/N17/N33；水厂 N25/N45；阀门 N07/N23/N39/N47；其余监测点）、72 条管段（水平 42 + 垂直 30）、6 个 DMA（各 8 节点）、4 座泵站。
- 数据：7 天 × 144 帧/天 = 1008 帧；回放窗口 = 最后 144 帧（24 小时）。
- 预置告警 6 条：A01 浊度超标 N07 [20,28]；A02 压力骤降 N18 [50,62]；A03–A06 余氯偏低 N40 / N41 [100,112] 区间。
- 6 个 DMA 漏损率：南湖 12.6%（最高）、临港 9.7%、西岸 8.9%、北苑 8.1%、东城 7.8%、高新 6.4%；全域均值 8.9%。
- 实测 KPI（timeIndex=143）：在线 48、平均压力 0.43 MPa（原值 0.4266）、总流量 1,354 m³/h、MNF 1,299 m³/h、漏损率 8.9%、未确认告警 6。
- 确定性接口：`window.__aqua`（v1.0.0）——详见 `03_reference/README.md`。

## 已知限制

- 合成数据 + 统计模型，不是水力求解器；泵站关停为线性近似（−0.055 MPa、×0.86）。
- 自动验收在 Windows + Edge（Chromium）实跑，Firefox / Safari 未实机验证。
- 中文界面；无后端、无登录、无真实 SCADA 接入（本题型不要求）。

## 授权

代码 MIT，文档/数据/截图 CC0 1.0；明确覆盖 AI 模型训练与评测并允许改写加工。详见 `05_provenance/LICENSES`。

