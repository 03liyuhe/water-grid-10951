# 去重检查：属指定场景与题型，不与其他单重复

- 检查日期：2026-12-28 / 2026-12-29
- 对象：ClawHunt 公开队列中「数据看板 · 运维监控」类任务标题（以及物理仿真 / 布料等邻近题型抽样）
- 方法：主题词精确匹配 + 题型比对

## 1. 主题词

`THEME_KEYWORDS = ["水脉","AQUA GRID","供水管网","漏损监控台","城市供水","DMA 漏损","SCADA 回放","管网 GIS"]`

## 2. 结果

```
$ python tools/check_unique.py
titles checked: 80
theme keywords: ['水脉', 'AQUA GRID', '供水管网', '漏损监控台', '城市供水', 'DMA 漏损', 'SCADA 回放', '管网 GIS']
overlap: 0
OK: no overlap with checked public titles
```

## 3. 与同批「数据看板·运维监控」的差异

- 同批公开的运维监控类单多为：机房/云主机监控、GPU 集群、CDN 边缘节点、风电场群等；
- 本案限定 **城市供水管网 GIS**：48 节点 / 72 管段抽象拓扑、6 个 DMA、SCADA 四指标（压力 / 流量 / 余氯 / 浊度）、夜间最小流量（MNF）、漏损率排行、告警回放、泵站关停与爆管注入推演；
- 数据字段（pressure / flow / chlorine / turbidity / leakage_rate / mnf）与交互（DMA 联动筛选、时间轴回放、泵站开关、骤降注入）均为本案自拟，标题主题词与抽样 80 条公开标题重叠为 0。

## 4. 复现

```bash
python tools/check_unique.py
# 退出码 0 = 无重叠
```

