# 数据字典：scada.json

## 1. 文件与生成

- 路径：`02_assets/data/scada.json`（运行时由 `tools/gen_data.py` 生成，同源生成 `03_reference/js/scada-data.js`）。
- 生成参数：`python tools/gen_data.py --seed 20261228 --points 1008 --window 144 --out 02_assets/data/scada.json`。
- 生成器为确定性：同一 seed 重复生成字节一致（无时间戳、无随机数以外的系统信息）。
- 数据全部为合成数据，不含任何真实供水数据或个人信息。

## 2. 顶层字段

| 字段 | 类型 | 说明 |
|---|---|---|
| `meta.seed` | int | 固定种子（默认 20261228；若要复现请显式传 `--seed 20261228 --points 1008 --window 144`） |
| `meta.interval_min` | int | 10（分钟 / 帧） |
| `meta.points` | int | 1008（7 天） |
| `meta.window_points` | int | 144（24 小时回放窗口） |
| `meta.window_start / window_end` | str | 回放窗口起止本地时间标签 |
| `zones[]` | array | 6 个 DMA：`id, name, color, leakage_rate, mnf` |
| `nodes[]` | array | 48 个节点：`id, name, type, zone, x, y, elevation_m` |
| `pipes[]` | array | 72 条管段：`id, from, to, dn, length_m, zone, design_flow` |
| `pumps[]` | array | 4 座泵站：`id, node, zone, name`（P1→N01、P2→N05、P3→N17、P4→N33） |
| `windowTimes[]` | str[144] | 「YYYY-MM-DD HH:MM」本地时间，对应窗口内第 0–143 帧 |
| `series` | object | 键为节点 id → `{pressure[1008], flow[1008], chlorine[1008], turbidity[1008]}` |
| `alerts[]` | array | 6 条预置告警 |
| `faults[]` | array | 3 段故障注入的原始定义（浊度 / 爆管 / 余氯），便于对照 |

## 3. 节点与管段规则

- 网格：8 列 × 6 行 = 48 节点；`x = 80 + col×120 + jitter(-14,14)`，`y = 60 + row×88 + jitter(-12,12)`。
- 分区：DMA-01/02（第 0–1 行 × 左/右 4 列）、DMA-03/04（第 2–3 行）、DMA-05/06（第 4–5 行），每区 8 节点。
- 节点类型：泵站 N01/N05/N17/N33；水厂 N25/N45；阀门 N07/N23/N39/N47；其余为监测点。
- 管段：水平 6 行 × 7 条 = 42；垂直 5 行 × 6 条 = 30；合计 72。
- 管径：DN300/400/500/600 四档；设计流量 120–960 m³/h。

## 4. 指标体系

| 指标 | 单位 | 典型范围 | 说明 |
|---|---|---|---|
| pressure | MPa | 0.30 – 0.55 | 节点压力；日周期 + 小噪声；故障时骤降 |
| flow | m³/h | 12 – 52 | 节点流量；早高峰高、凌晨低 |
| chlorine | mg/L | 0.30 – 0.50 | 余氯；故障时降至 0.22 左右 |
| turbidity | NTU | 0.10 – 0.30 | 浊度；故障时升至约 1.1 |

## 5. 窗口内预置告警（timeIndex ∈ [0,143]）

| id | 类型 | 级别 | 节点 | 区 | startIdx–endIdx | 起始时刻（windowTimes） |
|---|---|---|---|---|---|---|
| A01 | 浊度超标 | critical | N07 | DMA-01 | 20–28 | 见 windowTimes[20] |
| A02 | 压力骤降 | critical | N18 | DMA-03 | 50–62 | 见 windowTimes[50] |
| A03 | 余氯偏低 | warning | N40 | DMA-06 | 100–112 | 见 windowTimes[100] |
| A04 | 余氯偏低 | warning | N41 | DMA-06 | 100–100 | 见 windowTimes[100] |
| A05 | 余氯偏低 | warning | N41 | DMA-06 | 102–106 | 见 windowTimes[102] |
| A06 | 余氯偏低 | warning | N41 | DMA-06 | 108–112 | 见 windowTimes[108] |

- `startTime` 为 `windowTimes[startIdx]` 的「MM-DD HH:MM」；`value/unit` 为区间内极值（压力/余氯取最小，浊度取最大）。

## 6. 哈希

- `scada.json` 的 SHA-256 记录在仓库根 `checksums.txt`；`scada-data.js` 为「`window.SCADA_DATA = <同内容 JSON>;`」。

