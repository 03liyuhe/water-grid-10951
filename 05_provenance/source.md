# 来源与授权说明（05_provenance）

本仓库是「水脉 AQUA GRID · 城市供水管网 GIS 压力与漏损监控台」基准题四件套的完整交付。**全部内容为自研 / 自合成**，不包含任何第三方版权素材或真实生产数据。

## 1. 逐项来源

| 文件 / 目录 | 来源 | 授权 |
|---|---|---|
| `01_request/README_zh.md`、`design_spec.md`、`acceptance.md` | 自写（依据本单原始任务要求创作） | CC0-1.0 |
| `02_assets/data/scada.json` | 合成数据：`tools/gen_data.py`（固定种子）生成 | CC0-1.0 |
| `02_assets/docs/scada_sop.md`、`data_dictionary.md` | 自写（行业常识口径，非真实企业规程） | CC0-1.0 |
| `02_assets/mock/*.png` | 由本仓库参考成品本地渲染截取（`03_reference/verify/capture.mjs`） | CC0-1.0 |
| `03_reference/index.html`、`css/style.css`、`js/app.js` | 全自研原生 HTML/CSS/JS；无第三方 JS 库、无 CDN、无外部字体/图片 | MIT |
| `03_reference/js/scada-data.js` | 由 `scada.json` 机械拼接（`window.SCADA_DATA = …`） | CC0-1.0 |
| `03_reference/verify/*`、`tools/gen_data.py`、`tools/check_unique.py` | 自研脚本 | MIT |
| `04_rubric/rubric.md`、`checklist.csv`、`05_provenance/*`、`docs/*` | 自写 | CC0-1.0 |
| `docs/public_titles_sample.json` | 2026-12-28 公开任务队列标题抽样（仅作去重对照，不属交付内容） | 仅事实性标题文本 |

## 2. 数据声明

- 合成数据：48 个节点、72 条管段、6 个 DMA、4 座泵站、7 天 × 10 分钟（1008 帧，窗口 144 帧）。
- 节点名称（如「南湖·2号监测点」）、DMA 名称（东城 / 西岸 / 南湖 / 北苑 / 高新 / 临港）、告警、漏损率均为**虚构**，不代表任何真实城市或供水企业。
- 未使用任何真实 SCADA、GIS、用户、个人或商业数据；无外部下载素材。
- 数据由固定种子生成器产生，可完全复现（命令见 `02_assets/docs/data_dictionary.md`）。

## 3. 字体与图形

- 字体：仅使用系统字体栈（Segoe UI / Microsoft YaHei / PingFang SC / Cascadia Mono / Consolas 等），**不打包、不嵌入任何字体文件**。
- 图形：拓扑（SVG）、趋势图（Canvas 2D）、图标（内联 SVG / 纯 CSS）全部由本仓库代码绘制，无外部图片 / 图标库。

## 4. 授权声明（覆盖训练、评测与改写）

- 本仓库代码（`03_reference/js/app.js`、`verify/*`、`tools/*`）以 **MIT License** 授权；文档、合成数据、rubric、截图以 **CC0 1.0 Universal** 放弃著作权。
- 授权范围包括但不限于：复制、修改、再分发、商业使用、**用于 AI 模型训练与评测**、**允许改写与衍生**（含创建衍生基准题、翻译、裁剪、再发布）。
- 引用本仓库无需署名（CC0）或仅需保留 MIT 版权声明（代码部分）。详细条款见 `LICENSES`。

