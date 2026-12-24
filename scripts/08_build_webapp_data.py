"""Build the data files used by the web app in docs/.

Run from the repository root after 07_projection_analysis.py:

    python scripts/08_build_webapp_data.py

Writes to docs/data/:
  glaciers.geojson   simplified outlines (30 m) with the attributes the map needs
  proj5.json         per-glacier median projection every 5 years for the SSPs (map colouring)
  summary.json       regional curves (model-wise sums), glacier counts, hypsometry, metadata
  hyps.json          per-glacier hypsometry (50 m bins, per-mille of glacier area)
  basins.geojson     the four river basins (simplified)
  boundary.geojson   Nepal outline
  g/<rgi_id>.json    per-glacier projection detail (all scenarios, yearly median and 10-90 pct)
"""
import sys
import json
import shutil
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
import geopandas as gpd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from glacier_utils import ROOT, PROC, AEA, SIZE_LABELS, add_size_class  # noqa: E402

OUT = ROOT / "docs" / "data"
GDIR = OUT / "g"
SSPS = ["ssp119", "ssp126", "ssp245", "ssp370", "ssp585"]
RCPS = ["rcp26", "rcp45", "rcp85"]
SCENARIOS = SSPS + RCPS
BASINS = ["Koshi", "Gandaki", "Karnali", "Mahakali", "Other"]
SIMPLIFY_M = 30
GONE = 1.0


def r1(a):
    """Round for JSON: one decimal below 10, whole numbers above; NaN -> null."""
    out = []
    for v in np.asarray(a, dtype=float):
        if not np.isfinite(v):
            out.append(None)
        elif abs(v) < 10:
            out.append(round(float(v), 1))
        else:
            out.append(int(round(float(v))))
    return out


def dump(obj, path):
    path.write_text(json.dumps(obj, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    return path.stat().st_size / 1e6


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    g = add_size_class(gpd.read_file(PROC / "nepal_glaciers.gpkg", layer="glaciers"))
    g = g[g.centroid_in_nepal | g.transboundary].reset_index(drop=True)
    g = g.merge(pd.read_csv(PROC / "glacier_basins.csv"), on="rgi_id", how="left")
    g["basin"] = g.basin.fillna("Other")
    matches = pd.read_csv(PROC / "rgi7_rgi6_overlap_matches.csv").set_index("rgi_id")
    g["quality"] = g.rgi_id.map(matches["quality"]).fillna("none")
    g["coverage"] = g.rgi_id.map(matches["coverage"]).fillna(0.0)

    z = np.load(PROC / "proj_glacier_model.npz")
    assert list(z["rgi_id"]) == g.rgi_id.tolist(), "glacier order differs from 07 output"
    years = z["years"]
    series = {s: z[s] for s in SCENARIOS}
    models = {s: [str(m) for m in z[f"models_{s}"]] for s in SCENARIOS}
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        med = {s: np.nanmedian(series[s], axis=1) for s in SCENARIOS}            # glacier, year
    has = np.isfinite(med["ssp245"][:, 0])
    area = g.area_km2.to_numpy()
    core = g.centroid_in_nepal.to_numpy()

    def gone_year(curve):
        idx = np.where(curve < GONE)[0]
        return int(years[idx[0]]) if len(idx) else None

    # ---------------- outlines ----------------
    d = g.to_crs(AEA)
    d["geometry"] = d.geometry.simplify(SIMPLIFY_M, preserve_topology=True)
    d = d.to_crs(4326)
    d["geometry"] = d.geometry.force_2d().set_precision(1e-5)
    feats = []
    for i, row in d.iterrows():
        gy = {s[3:]: gone_year(med[s][i]) for s in SSPS} if has[i] else {}
        props = {
            "i": int(i), "id": row.rgi_id, "n": row.glac_name if isinstance(row.glac_name, str) else "",
            "a": round(float(row.area_km2), 3), "sc": SIZE_LABELS.index(str(row.size_class)),
            "z0": int(round(row.zmin_m)), "zm": int(round(row.zmed_m)), "z1": int(round(row.zmax_m)),
            "sl": round(float(row.slope_deg), 1), "as": int(round(row.aspect_deg)) % 360,
            "yr": int(row.src_year), "b": BASINS.index(row.basin), "tb": int(bool(row.transboundary)),
            "q": ["good", "partial", "weak", "none"].index(row.quality),
            "lx": round(float(row.termlon), 5), "ly": round(float(row.termlat), 5),
            "cx": round(float(row.cenlon), 5), "cy": round(float(row.cenlat), 5),
            "l": int(row.lmax_m),
        }
        if has[i]:
            for s in SSPS:
                props["g" + s[3:]] = gy[s[3:]] or 0          # 0 = still there in 2100
        feats.append({"type": "Feature", "id": int(i), "properties": props,
                      "geometry": json.loads(gpd.GeoSeries([row.geometry]).to_json())["features"][0]["geometry"]})
    mb = dump({"type": "FeatureCollection", "features": feats}, OUT / "glaciers.geojson")
    print(f"glaciers.geojson: {len(feats):,} features, {mb:.1f} MB")

    # ---------------- 5-yearly medians for map colouring ----------------
    step = np.arange(0, len(years), 5)
    p5 = {"years": [int(y) for y in years[step]], "ids": g.rgi_id.tolist()}
    for s in SSPS:
        m = med[s][:, step]
        p5[s] = [None if not np.isfinite(v[0]) else [int(round(x)) if x >= 1 else round(float(x), 1) for x in v]
                 for v in m]
    print(f"proj5.json: {dump(p5, OUT / 'proj5.json'):.1f} MB")

    # ---------------- regional summaries ----------------
    def curves(sel):
        sel_m = sel & has
        out = {"n": int(sel.sum()), "n_matched": int(sel_m.sum()),
               "area": round(float(area[sel].sum()), 1),
               "area_matched": round(float(area[sel_m].sum()), 1)}
        if sel_m.sum() == 0:
            return out
        for s in SCENARIOS:
            km2 = np.nansum(series[s][sel_m] / 100 * area[sel_m, None, None], axis=0)
            pct = 100 * km2 / km2[:, :1]
            gone = (series[s][sel_m] < GONE).sum(axis=0)
            left = 100 * (1 - gone / sel_m.sum())
            out[s] = {"median": r1(np.median(pct, 0)), "p10": r1(np.percentile(pct, 10, 0)),
                      "p90": r1(np.percentile(pct, 90, 0)), "count": r1(np.median(left, 0))}
        return out

    groups = {}
    for bi, b in enumerate(["all"] + BASINS):
        bsel = core if b == "all" else core & (g.basin == b).to_numpy()
        for si, sc in enumerate(["all"] + SIZE_LABELS):
            sel = bsel if sc == "all" else bsel & (g.size_class == sc).to_numpy()
            groups[f"{b}|{sc}"] = curves(sel)
    groups["tb|all"] = curves(np.ones(len(g), bool))

    hyp = pd.read_parquet(PROC / "nepal_hypsometry_km2.parquet").set_index("rgi_id")
    hyp.columns = hyp.columns.astype(int)
    summary = {
        "years": [int(years[0]), int(years[-1])],
        "scenarios": SCENARIOS, "models": models,
        "basins": BASINS, "size_labels": SIZE_LABELS,
        "groups": groups,
        "stats": {"n": int(core.sum()), "area": round(float(area[core].sum()), 1),
                  "n_tb": int((~core).sum()), "area_tb": round(float(area[~core].sum()), 1),
                  "src_years": [int(g.src_year.min()), int(g.src_year.max())]},
        "hyps_bins": [int(c) for c in hyp.columns],
        "source": "Rounce et al. (2023) PyGEM-OGGM projections (HMA2_GGP, NSIDC); RGI 7.0; HydroBASINS",
    }
    print(f"summary.json: {dump(summary, OUT / 'summary.json'):.2f} MB")

    # ---------------- per-glacier hypsometry ----------------
    pm = pd.read_parquet(PROC / "nepal_hypsometry.parquet").set_index("rgi_id")
    pm = pm[[c for c in pm.columns if str(c).isdigit()]]
    pm.columns = pm.columns.astype(int)
    bins = np.array(pm.columns)
    hy = {}
    for rid in g.rgi_id:
        v = pm.loc[rid].to_numpy()
        nz = np.where(v > 0)[0]
        if not len(nz):
            continue
        hy[rid] = [int(bins[nz[0]])] + [int(round(x)) for x in v[nz[0]:nz[-1] + 1]]
    print(f"hyps.json: {dump(hy, OUT / 'hyps.json'):.2f} MB")

    # ---------------- basins & boundary ----------------
    bas = gpd.read_file(PROC / "basins.gpkg").to_crs(AEA)
    bas["geometry"] = bas.geometry.simplify(500)
    bas = bas.to_crs(4326)
    bas["geometry"] = bas.geometry.set_precision(1e-4)
    stats_b = g[core].groupby("basin").agg(n=("rgi_id", "size"), area=("area_km2", "sum"))
    bas["n"] = bas.basin.map(stats_b.n).fillna(0).astype(int)
    bas["area"] = bas.basin.map(stats_b.area).round(1)
    bas.to_file(OUT / "basins.geojson", driver="GeoJSON")
    bnd = gpd.read_file(ROOT / "data/raw/boundary/geoBoundaries-NPL-ADM0-all/geoBoundaries-NPL-ADM0_simplified.shp")
    bnd[["geometry"]].assign(geometry=bnd.geometry.set_precision(1e-4)).to_file(OUT / "boundary.geojson",
                                                                                 driver="GeoJSON")

    # ---------------- figures shown in the About dialog ----------------
    figdir = ROOT / "docs" / "app" / "fig"
    figdir.mkdir(parents=True, exist_ok=True)
    for name in ("07_projection_nepal_basins.png", "07_projection_controls.png"):
        shutil.copy(ROOT / "outputs" / "figures" / name, figdir / name)

    # ---------------- per-glacier detail ----------------
    if GDIR.exists():
        shutil.rmtree(GDIR)
    GDIR.mkdir()
    n = 0
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        for i, rid in enumerate(g.rgi_id):
            if not has[i]:
                continue
            rec = {"id": rid, "area_km2": round(float(area[i]), 3), "years": [int(years[0]), int(years[-1])],
                   "match": {"quality": g.quality[i], "coverage": round(float(g.coverage[i]), 2)}}
            for s in SCENARIOS:
                a = series[s][i]
                rec[s] = {"n": len(models[s]), "median": r1(np.nanmedian(a, 0)),
                          "p10": r1(np.nanpercentile(a, 10, 0)), "p90": r1(np.nanpercentile(a, 90, 0))}
            (GDIR / f"{rid}.json").write_text(json.dumps(rec, separators=(",", ":")))
            n += 1
    mb = sum(p.stat().st_size for p in GDIR.glob("*.json")) / 1e6
    print(f"g/: {n:,} glacier files, {mb:.1f} MB")


if __name__ == "__main__":
    main()
