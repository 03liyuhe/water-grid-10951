#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Deterministic synthetic SCADA data generator for task #10951.

Run from repository root:
    python tools/gen_data.py
Writes:
    02_assets/data/scada.json
    03_reference/js/scada-data.js
"""
import datetime as dt
import hashlib
import json
import math
import os
import random

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEED = 20261228
COLS, ROWS = 8, 6
NODES = COLS * ROWS
PIPES = 72
STEPS = 1008          # 7 days * 144 (10-minute interval)
WIN = 144             # 24 h replay window
START = dt.datetime(2026, 12, 21, 18, 0, 0)
STEP_MIN = 10

ZONES = [
    {"id": "DMA-01", "name": "东城", "color": "#22D3EE", "leakage_rate": 7.8, "mnf": 165},
    {"id": "DMA-02", "name": "西岸", "color": "#60A5FA", "leakage_rate": 8.9, "mnf": 148},
    {"id": "DMA-03", "name": "南湖", "color": "#34D399", "leakage_rate": 12.6, "mnf": 121},
    {"id": "DMA-04", "name": "北苑", "color": "#FBBF24", "leakage_rate": 8.1, "mnf": 152},
    {"id": "DMA-05", "name": "高新", "color": "#F472B6", "leakage_rate": 6.4, "mnf": 98},
    {"id": "DMA-06", "name": "临港", "color": "#A78BFA", "leakage_rate": 9.7, "mnf": 137},
]

ZONE_BASE_P = {"DMA-01": 0.44, "DMA-02": 0.41, "DMA-03": 0.40,
               "DMA-04": 0.43, "DMA-05": 0.46, "DMA-06": 0.42}
ZONE_BASE_F = {"DMA-01": 46.0, "DMA-02": 41.0, "DMA-03": 38.0,
               "DMA-04": 42.0, "DMA-05": 34.0, "DMA-06": 39.0}

PUMPS = [
    {"id": "P1", "node": "N01", "zone": "DMA-01", "name": "东城加压泵站"},
    {"id": "P2", "node": "N05", "zone": "DMA-02", "name": "西岸加压泵站"},
    {"id": "P3", "node": "N17", "zone": "DMA-03", "name": "南湖加压泵站"},
    {"id": "P4", "node": "N33", "zone": "DMA-05", "name": "高新加压泵站"},
]
PUMP_NODES = {p["node"] for p in PUMPS}
PLANTS = {"N25", "N45"}
VALVES = {"N07", "N23", "N39", "N47"}


def zone_of(row, col):
    band = row // 2
    half = 0 if col < 4 else 1
    return ZONES[band * 2 + half]["id"]


def zone_short(zid):
    return next(z["name"] for z in ZONES if z["id"] == zid)


def node_type(nid, row, col):
    if nid in PUMP_NODES:
        return "泵站"
    if nid in PLANTS:
        return "水厂"
    if nid in VALVES:
        return "阀门"
    return "监测点"


def build_topology(rng):
    nodes, positions = [], {}
    for r in range(ROWS):
        for c in range(COLS):
            idx = r * COLS + c + 1
            nid = "N%02d" % idx
            zid = zone_of(r, c)
            x = round(80 + c * 120 + rng.uniform(-14, 14), 1)
            y = round(60 + r * 88 + rng.uniform(-12, 12), 1)
            positions[nid] = (x, y)
            ntype = node_type(nid, r, c)
            local = (idx - 1) % 8 + 1
            nodes.append({
                "id": nid, "name": "%s·%d号%s" % (zone_short(zid), local, ntype),
                "type": ntype, "zone": zid, "x": x, "y": y,
                "elevation_m": round(rng.uniform(6, 38), 1),
            })
    pipes = []
    pid = 0
    # 42 horizontal edges
    for r in range(ROWS):
        for c in range(COLS - 1):
            a = r * COLS + c + 1
            b = a + 1
            pid += 1
            pipes.append(make_pipe(pid, a, b, rng))
    # 30 vertical edges (c % 4 != 3)
    for r in range(ROWS - 1):
        for c in range(COLS):
            if c % 4 == 3:
                continue
            a = r * COLS + c + 1
            b = a + COLS
            pid += 1
            pipes.append(make_pipe(pid, a, b, rng))
    assert len(pipes) == PIPES
    return nodes, pipes


def make_pipe(pid, a, b, rng):
    dn = rng.choice([300, 300, 400, 400, 500, 600])
    return {
        "id": "P%02d" % pid, "from": "N%02d" % a, "to": "N%02d" % b,
        "dn": dn,
        "length_m": round(rng.uniform(180, 640), 0),
        "zone": zone_of((a - 1) // COLS, (a - 1) % COLS),
        "design_flow": round(dn * rng.uniform(0.16, 0.24), 1),
    }


def build_series(rng, nodes):
    series = {}
    win_start = STEPS - WIN
    for n in nodes:
        nid, zid = n["id"], n["zone"]
        p0 = ZONE_BASE_P[zid] + rng.uniform(-0.015, 0.015)
        f0 = ZONE_BASE_F[zid] + rng.uniform(-3.0, 3.0)
        c0 = 0.38 + rng.uniform(-0.02, 0.02)
        t0 = 0.18 + rng.uniform(-0.02, 0.02)
        P, F, C, T = [], [], [], []
        for t in range(STEPS):
            minute_of_day = (t * STEP_MIN + 18 * 60) % 1440
            d = minute_of_day / 1440.0
            p = p0 + 0.020 * math.cos(2 * math.pi * (d - 0.58)) - 0.010 + rng.gauss(0, 0.0035)
            day = 0.58 + 0.26 * (0.5 + 0.5 * math.cos(2 * math.pi * (d - 0.34))) \
                + 0.16 * (0.5 + 0.5 * math.cos(4 * math.pi * (d - 0.34)))
            f = f0 * day + rng.gauss(0, 0.8)
            c = c0 + 0.05 * math.sin(2 * math.pi * (d - 0.10)) + rng.gauss(0, 0.010)
            tu = t0 + 0.05 * math.sin(2 * math.pi * (d - 0.40)) + rng.gauss(0, 0.016)
            if nid == "N18" and win_start + 50 <= t <= win_start + 62:
                p -= 0.140
                f += 30.0
            if nid in ("N40", "N41") and win_start + 100 <= t <= win_start + 112:
                c -= 0.190
            if nid == "N07" and win_start + 20 <= t <= win_start + 28:
                tu = 1.05 + 0.08 * math.sin((t - win_start) * 0.9)
            P.append(round(max(0.05, p), 3))
            F.append(round(max(0.0, f), 1))
            C.append(round(max(0.02, c), 3))
            T.append(round(max(0.01, tu), 3))
        series[nid] = {"pressure": P, "flow": F, "chlorine": C, "turbidity": T}
    return series


def build_alerts(nodes, series, win_start):
    rules = [
        ("压力骤降", "critical", "pressure", lambda v: v < 0.30, "MPa", "压力低于 0.30 MPa"),
        ("压力偏高", "warning", "pressure", lambda v: v > 0.60, "MPa", "压力高于 0.60 MPa"),
        ("余氯偏低", "warning", "chlorine", lambda v: v < 0.25, "mg/L", "余氯低于 0.25 mg/L"),
        ("浊度超标", "critical", "turbidity", lambda v: v > 0.85, "NTU", "浊度高于 0.85 NTU"),
    ]
    alerts = []
    for n in nodes:
        nid = n["id"]
        for atype, level, metric, cond, unit, msg in rules:
            arr = series[nid][metric]
            run = None
            for t in range(win_start, STEPS):
                v = arr[t]
                hit = cond(v)
                if hit and run is None:
                    run = [t, t, v]
                elif hit and run is not None:
                    run[1] = t
                    run[2] = min(run[2], v) if metric != "turbidity" else max(run[2], v)
                elif (not hit) and run is not None:
                    alerts.append(make_alert(n, atype, level, metric, unit, msg, run, win_start))
                    run = None
            if run is not None:
                alerts.append(make_alert(n, atype, level, metric, unit, msg, run, win_start))
    alerts.sort(key=lambda a: (a["startIdx"], a["node"], a["type"]))
    for i, a in enumerate(alerts, 1):
        a["id"] = "A%02d" % i
    return alerts


def make_alert(n, atype, level, metric, unit, msg, run, win_start):
    st, en, v = run
    ts = START + dt.timedelta(minutes=STEP_MIN * st)
    return {
        "type": atype, "level": level, "node": n["id"], "zone": n["zone"],
        "startIdx": st - win_start, "endIdx": en - win_start,
        "startTime": ts.strftime("%m-%d %H:%M"), "metric": metric,
        "value": v, "unit": unit, "message": msg,
    }


def main():
    rng = random.Random(SEED)
    nodes, pipes = build_topology(rng)
    win_start = STEPS - WIN
    series = build_series(rng, nodes)
    alerts = build_alerts(nodes, series, win_start)
    times = [(START + dt.timedelta(minutes=STEP_MIN * t)).strftime("%Y-%m-%d %H:%M") for t in range(STEPS)]
    window_times = times[win_start:]
    data = {
        "meta": {
            "seed": SEED, "interval_min": STEP_MIN, "points": STEPS, "window_points": WIN,
            "window_start": window_times[0], "window_end": window_times[-1],
            "generated_by": "tools/gen_data.py",
        },
        "zones": ZONES, "nodes": nodes, "pipes": pipes, "pumps": PUMPS,
        "windowTimes": window_times,
        "series": series,
        "alerts": alerts,
    }
    out_json = os.path.join(ROOT, "02_assets", "data", "scada.json")
    os.makedirs(os.path.dirname(out_json), exist_ok=True)
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    with open(out_json, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(raw)
    out_js = os.path.join(ROOT, "03_reference", "js", "scada-data.js")
    os.makedirs(os.path.dirname(out_js), exist_ok=True)
    with open(out_js, "w", encoding="utf-8", newline="\n") as fh:
        fh.write("window.SCADA_DATA = " + raw + ";\n")
    print("nodes=%d pipes=%d alerts=%d json_bytes=%d json_sha256=%s" % (
        len(nodes), len(pipes), len(alerts), len(raw.encode("utf-8")),
        hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]))
    for a in alerts:
        print("  %s %s %s %s t=%d..%d value=%s %s" % (
            a["id"], a["type"], a["node"], a["zone"], a["startIdx"], a["endIdx"], a["value"], a["unit"]))


if __name__ == "__main__":
    main()

