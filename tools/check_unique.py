#!/usr/bin/env python3
"""检查本题目主题词是否与给定公开任务标题列表重叠。

用法:
    python tools/check_unique.py                # 使用仓库自带的 docs/public_titles_sample.json
    python tools/check_unique.py --titles x.json

退出码: 0 = 无重叠; 1 = 有重叠
"""
import argparse
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DEFAULT_TITLES = ROOT / "docs" / "public_titles_sample.json"
THEME_KEYWORDS = ["水脉", "AQUA GRID", "供水管网", "漏损监控台", "城市供水", "DMA 漏损", "SCADA 回放", "管网 GIS"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--titles", default=str(DEFAULT_TITLES))
    args = ap.parse_args()
    rows = json.loads(pathlib.Path(args.titles).read_text(encoding="utf-8"))
    if isinstance(rows, dict):
        rows = rows.get("items") or rows.get("titles") or []
    titles = []
    for r in rows:
        if isinstance(r, str):
            titles.append(r)
        elif isinstance(r, dict):
            titles.append(str(r.get("title") or ""))
    print("titles checked:", len(titles))
    print("theme keywords:", THEME_KEYWORDS)
    hits = []
    for kw in THEME_KEYWORDS:
        for i, t in enumerate(titles):
            if kw.lower() in t.lower():
                hits.append({"keyword": kw, "index": i, "title": t})
    print("overlap:", len(hits))
    for h in hits:
        print("  HIT", h["keyword"], "->", h["title"][:120])
    if hits:
        print("FAIL: overlap with checked public titles")
        return 1
    print("OK: no overlap with checked public titles")
    return 0


if __name__ == "__main__":
    sys.exit(main())

