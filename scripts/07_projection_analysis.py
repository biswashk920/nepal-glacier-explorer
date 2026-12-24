"""Nepal-wide, basin-level and size-class projections of glacier area, 2000-2100.

Run from the repository root (after notebook 06 has written
data/processed/rgi7_rgi6_overlap_matches.csv):

    python scripts/07_projection_analysis.py

What it does
------------
1. Assigns every glacier to a major river basin (Koshi, Gandaki, Karnali,
   Mahakali) by tracing HydroBASINS level-8 units upstream of each river's
   mountain-front outlet.
2. Rebuilds, for every RGI 7 glacier matched to RGI 6 (notebook 06, Cell 8),
   the projected area of each climate model in each scenario. Each RGI 7
   glacier gets the overlap-weighted area of the RGI 6 glaciers behind it,
   expressed as a share of the 2000 value and applied to the RGI 7 area.
3. Sums glaciers model by model, then takes the median and 10th-90th
   percentile across models. This is the correct way to get the spread of a
   regional total. (Summing per-glacier medians would understate it.)
4. Counts surviving glaciers, finds the years by which half of the area is
   lost, and tests which glacier properties control survival.

Outputs: data/processed/proj_glacier_model.npz (per-glacier, per-model
series, used by 08_build_webapp_data.py), data/processed/glacier_basins.csv,
data/processed/basins.gpkg, tables in outputs/tables/ and figures in
outputs/figures/ (prefix 07_).
"""
import sys
import json
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
import geopandas as gpd
import xarray as xr
from scipy import stats
import matplotlib.pyplot as plt

sys.path.insert(0, str(Path(__file__).resolve().parent))
from glacier_utils import ROOT, PROC, TAB, SIZE_LABELS, SIZE_COLORS, add_size_class, set_style, save_fig  # noqa: E402

RAW = ROOT / "data" / "raw"
SSPS = ["ssp119", "ssp126", "ssp245", "ssp370", "ssp585"]
RCPS = ["rcp26", "rcp45", "rcp85"]
SCENARIOS = SSPS + RCPS
LABEL = {"ssp119": "SSP1-1.9", "ssp126": "SSP1-2.6", "ssp245": "SSP2-4.5", "ssp370": "SSP3-7.0",
         "ssp585": "SSP5-8.5", "rcp26": "RCP2.6", "rcp45": "RCP4.5", "rcp85": "RCP8.5"}
# IPCC AR6 scenario colours
COLOR = {"ssp119": "#00adcf", "ssp126": "#173c66", "ssp245": "#f79420", "ssp370": "#e71d25",
         "ssp585": "#951b1e", "rcp26": "#5b8db8", "rcp45": "#b8942a", "rcp85": "#b0413e"}
YEARS = np.arange(2000, 2101)
GONE = 1.0  # a glacier counts as gone when less than 1% of its 2000 area is left

# Mountain-front outlets of Nepal's four big snow-fed rivers (lon, lat)
OUTLETS = {"Koshi": (87.16, 26.87),      # Chatara
           "Gandaki": (84.40, 27.68),    # Narayani below Devghat
           "Karnali": (81.27, 28.64),    # Chisapani
           "Mahakali": (80.11, 29.03)}   # above Banbasa
BASINS = list(OUTLETS) + ["Other"]


# ---------------------------------------------------------------------------
# 1. River basins
# ---------------------------------------------------------------------------
def build_basins():
    from shapely.geometry import Point
    hb = gpd.read_file(RAW / "hydrobasins" / "hybas_as_lev08_v1c.shp", bbox=(76, 24, 93, 33))
    down = dict(zip(hb.HYBAS_ID, hb.NEXT_DOWN))
    up = {}
    for h, d in down.items():
        up.setdefault(d, []).append(h)
    pieces = []
    for name, (x, y) in OUTLETS.items():
        near = hb[hb.intersects(Point(x, y).buffer(0.08))].sort_values("UP_AREA", ascending=False)
        outlet = int(near.iloc[0].HYBAS_ID)
        todo, seen = [outlet], set()
        while todo:
            h = todo.pop()
            if h in seen:
                continue
            seen.add(h)
            todo.extend(up.get(h, []))
        sub = hb[hb.HYBAS_ID.isin(seen)]
        pieces.append({"basin": name, "up_area_km2": float(near.iloc[0].UP_AREA),
                       "geometry": sub.geometry.union_all()})
        print(f"  {name:9s}: {len(sub):4d} HydroBASINS units, {near.iloc[0].UP_AREA:,.0f} km2 upstream of outlet")
    return gpd.GeoDataFrame(pieces, crs=hb.crs)


# ---------------------------------------------------------------------------
# 2. Per-glacier, per-model projected area
# ---------------------------------------------------------------------------
def region_of(rgi6_id):
    return "R" + rgi6_id.split("-")[1].split(".")[0]


def build_plan(matches):
    """Same rule as notebook 06 Cell 9: use the RGI 6 region holding most of the matched area."""
    plan, need = {}, {"R14": set(), "R15": set()}
    for row in matches.itertuples():
        ids = row.rgi6_ids.split(";")
        w = [float(x) for x in str(row.weights).split(";")]
        groups = {}
        for g, x in zip(ids, w):
            groups.setdefault(region_of(g), []).append((g, x))
        reg = max(groups, key=lambda r: sum(x for _, x in groups[r]))
        plan[row.rgi_id] = (reg, [g for g, _ in groups[reg]], np.array([x for _, x in groups[reg]]))
        need[reg].update(g for g, _ in groups[reg])
    return plan, need


def glacier_model_series(plan, need, glacier_ids):
    """Return {scenario: array (n_glaciers, n_models, n_years) of % of 2000 area}, NaN when unmatched."""
    out, models = {}, {}
    gi = {g: i for i, g in enumerate(glacier_ids)}
    for scn in SCENARIOS:
        blocks = {}
        for reg in ("R14", "R15"):
            ds = xr.open_dataset(RAW / "projections" / f"{reg}_glac_area_annual_50sets_2000_2100-{scn}.nc")
            pos = {g: i for i, g in enumerate(ds["RGIId"].values.astype(str))}
            chosen = [g for g in sorted(need[reg]) if g in pos]
            arr = (ds["glac_area_annual"].isel(glacier=[pos[g] for g in chosen])
                   .sel(year=slice(2000, 2100)).values)          # model, glacier, year
            blocks[reg] = (arr, {g: k for k, g in enumerate(chosen)})
            names = [str(m) for m in ds["Climate_Model"].values]
        # Not every climate model was run for every scenario (SSP1-1.9 has only a few). The files
        # hold zeros for a model that was not run; such a model is dropped rather than filled.
        ok = np.array([np.nansum(blocks["R14"][0][k, :, 0]) + np.nansum(blocks["R15"][0][k, :, 0]) > 0
                       for k in range(len(names))])
        blocks = {r: (a[ok], p) for r, (a, p) in blocks.items()}
        models[scn] = [n for n, k in zip(names, ok) if k]
        nm = len(models[scn])
        res = np.full((len(glacier_ids), nm, len(YEARS)), np.nan, dtype=np.float32)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            for rgi_id, (reg, ids, w) in plan.items():
                arr, pos = blocks[reg]
                keep = [i for i, g in enumerate(ids) if g in pos]
                if not keep:
                    continue
                a = np.einsum("mgy,g->my", arr[:, [pos[ids[i]] for i in keep], :], w[keep])
                pct = 100 * a / a[:, :1]
                # a model that failed for this glacier gets the median of the other models
                med = np.nanmedian(pct, axis=0)
                bad = ~np.isfinite(pct)
                pct[bad] = np.broadcast_to(med, pct.shape)[bad]
                res[gi[rgi_id]] = pct
        out[scn] = res
        print(f"  {scn}: {nm} models, {np.isfinite(res[:, 0, 0]).sum():,} glaciers with a series")
    return out, models


def summarise(km2):
    """km2: (n_models, n_years) regional area -> median, p10, p90 as % of 2000."""
    pct = 100 * km2 / km2[:, :1]
    return (np.nanmedian(pct, axis=0), np.nanpercentile(pct, 10, axis=0),
            np.nanpercentile(pct, 90, axis=0))


def year_reaching(curve, level):
    """First year the curve drops below `level` (%), linearly interpolated; None if never."""
    below = np.where(curve < level)[0]
    if not len(below):
        return None
    i = below[0]
    if i == 0:
        return int(YEARS[0])
    y0, y1, v0, v1 = YEARS[i - 1], YEARS[i], curve[i - 1], curve[i]
    return float(y0 + (v0 - level) / (v0 - v1))


def main():
    set_style()
    print("Building river basins ...")
    basins = build_basins()
    basins.to_file(PROC / "basins.gpkg", layer="basins", driver="GPKG")

    g = add_size_class(gpd.read_file(PROC / "nepal_glaciers.gpkg", layer="glaciers"))
    g = g[g.centroid_in_nepal | g.transboundary].reset_index(drop=True)
    pts = gpd.GeoDataFrame(g[["rgi_id"]], geometry=gpd.points_from_xy(g.cenlon, g.cenlat), crs=4326)
    hit = gpd.sjoin(pts, basins.to_crs(4326)[["basin", "geometry"]], how="left", predicate="within")
    hit = hit.drop_duplicates("rgi_id").set_index("rgi_id")["basin"]
    g["basin"] = g.rgi_id.map(hit).fillna("Other")
    g[["rgi_id", "basin"]].to_csv(PROC / "glacier_basins.csv", index=False)
    core = g.centroid_in_nepal.to_numpy()
    print("\nGlaciers per basin (centre point in Nepal):")
    print(g[core].groupby("basin").agg(n=("rgi_id", "size"), area=("area_km2", "sum")).round(0).to_string())

    matches = pd.read_csv(PROC / "rgi7_rgi6_overlap_matches.csv")
    matches = matches[matches.n_rgi6 > 0]
    plan, need = build_plan(matches)
    print("\nRebuilding per-glacier series ...")
    series, models = glacier_model_series(plan, need, g.rgi_id.tolist())
    np.savez_compressed(PROC / "proj_glacier_model.npz", rgi_id=g.rgi_id.to_numpy().astype(str),
                        years=YEARS, **series, **{f"models_{k}": np.array(v) for k, v in models.items()})

    matched = np.isfinite(series["ssp245"][:, 0, 0])
    area = g.area_km2.to_numpy()
    print(f"\nMatched: {matched[core].sum():,} of {core.sum():,} Nepal glaciers, "
          f"{area[core & matched].sum() / area[core].sum():.1%} of the area")

    # -------- regional totals --------------------------------------------------
    groups = {"Nepal": core, "Nepal + transboundary": np.ones(len(g), bool)}
    for b in BASINS:
        groups[b] = core & (g.basin == b).to_numpy()
    for s in SIZE_LABELS:
        groups[f"size {s}"] = core & (g.size_class == s).to_numpy()

    rows, curves = [], {}
    for name, sel in groups.items():
        sel_m = sel & matched
        if sel_m.sum() == 0:
            continue
        for scn in SCENARIOS:
            km2 = np.nansum(series[scn][sel_m] / 100 * area[sel_m, None, None], axis=0)   # model, year
            med, p10, p90 = summarise(km2)
            curves[(name, scn)] = (med, p10, p90)
            gone = (series[scn][sel_m] < GONE).sum(axis=0)                                # model, year
            n_left = sel_m.sum() - np.median(gone, axis=0)
            rows.append({
                "group": name, "scenario": scn, "glaciers": int(sel.sum()),
                "area_km2": round(area[sel].sum(), 1),
                "matched_area_share": round(area[sel_m].sum() / area[sel].sum(), 3),
                **{f"pct_{y}": round(float(med[y - 2000]), 1) for y in (2030, 2050, 2075, 2100)},
                "pct_2100_p10": round(float(p10[-1]), 1), "pct_2100_p90": round(float(p90[-1]), 1),
                "year_half_lost": (lambda v: round(v) if v else None)(year_reaching(med, 50)),
                "glaciers_left_2100_pct": round(100 * n_left[-1] / sel_m.sum(), 1),
            })
    tab = pd.DataFrame(rows)
    tab.to_csv(TAB / "projection_summary.csv", index=False)
    show = tab[tab.group.isin(["Nepal"] + BASINS)].copy()
    print("\nShare of 2000 area left (median of models), by group and scenario:")
    print(show.pivot(index="group", columns="scenario", values="pct_2100")[SCENARIOS].reindex(["Nepal"] + BASINS)
          .to_string())
    print("\nNepal:")
    print(tab[tab.group == "Nepal"][["scenario", "pct_2050", "pct_2100", "pct_2100_p10", "pct_2100_p90",
                                     "year_half_lost", "glaciers_left_2100_pct"]].to_string(index=False))

    # -------- controls on survival ---------------------------------------------
    scn = "ssp245"
    left = np.nanmedian(series[scn][:, :, -1], axis=1)
    d = g.loc[core & matched, ["rgi_id", "area_km2", "zmin_m", "zmed_m", "zmax_m", "slope_deg",
                               "aspect_deg", "basin", "size_class"]].copy()
    d["left_2100"] = left[core & matched]
    d["north"] = np.cos(np.radians(d.aspect_deg))
    ctrl = []
    for c, lab in [("zmed_m", "Median elevation"), ("zmax_m", "Top elevation"), ("zmin_m", "Terminus elevation"),
                   ("area_km2", "Area"), ("slope_deg", "Mean slope"), ("north", "Northness (cos aspect)")]:
        rho, p = stats.spearmanr(d[c], d.left_2100)
        ctrl.append({"variable": lab, "spearman_rho": round(rho, 3), "p_value": float(f"{p:.2g}")})
    ctrl = pd.DataFrame(ctrl)
    ctrl.to_csv(TAB / "projection_controls_ssp245.csv", index=False)
    print(f"\nSpearman correlation with share of area left in 2100 ({LABEL[scn]}, per glacier):")
    print(ctrl.to_string(index=False))

    zbins = np.arange(4600, 6601, 200)
    d["zbin"] = pd.cut(d.zmed_m, np.r_[0, zbins, 9000])
    d["km2_left"] = d.area_km2 * d.left_2100 / 100
    zt = d.groupby("zbin", observed=True).agg(n=("rgi_id", "size"), area=("area_km2", "sum"),
                                              km2_left=("km2_left", "sum"),
                                              median_left=("left_2100", "median"))
    zt["area_weighted_left"] = 100 * zt.km2_left / zt.area
    zt = zt.round(1)
    zt.to_csv(TAB / "projection_by_median_elevation_ssp245.csv")

    # -------- figures ----------------------------------------------------------
    fig, ax = plt.subplots(1, 2, figsize=(11, 4.2), gridspec_kw={"width_ratios": [1.5, 1]})
    for scn in SSPS:
        med, p10, p90 = curves[("Nepal", scn)]
        ax[0].fill_between(YEARS, p10, p90, color=COLOR[scn], alpha=0.12, lw=0)
        ax[0].plot(YEARS, med, color=COLOR[scn], lw=2, label=LABEL[scn])
    ax[0].set(xlim=(2000, 2100), ylim=(0, 102), ylabel="Glacier area left (% of 2000)",
              title="(a) Nepal's glacier area, median of climate models (band: 10th-90th pct)")
    ax[0].legend(frameon=False, loc="lower left")
    ax[0].axhline(50, color="#999", lw=0.8, ls=":")
    sub = tab[(tab.scenario.isin(SSPS)) & (tab.group.isin(BASINS[:-1]))]
    x = np.arange(len(BASINS) - 1)
    for k, scn in enumerate(SSPS):
        v = sub[sub.scenario == scn].set_index("group").reindex(BASINS[:-1])
        ax[1].bar(x + (k - 2) * 0.16, v.pct_2100, 0.16, color=COLOR[scn], label=LABEL[scn])
    ax[1].set_xticks(x, BASINS[:-1])
    ax[1].set(ylabel="Area left in 2100 (% of 2000)", title="(b) By river basin")
    save_fig(fig, "07_projection_nepal_basins")

    fig, ax = plt.subplots(1, 2, figsize=(11, 4.2))
    ax[0].scatter(d.zmed_m, d.left_2100, s=np.clip(d.area_km2 * 3, 2, 120), c="#1f6f9f", alpha=0.35, lw=0)
    mids = [iv.mid if iv.right < 9000 else zbins[-1] + 100 for iv in zt.index]
    ax[0].plot(mids, zt.area_weighted_left, color="#d55e00", lw=2, marker="o",
               label="area-weighted, per 200 m band")
    ax[0].plot(mids, zt.median_left, color="#555", lw=1.5, marker="s", ms=4, ls="--",
               label="median glacier, per 200 m band")
    ax[0].set(xlabel="Median glacier elevation (m)", ylabel="Area left in 2100 (% of 2000)",
              title=f"(a) Survival rises with elevation ({LABEL['ssp245']})", xlim=(4400, 7000), ylim=(-3, 105))
    ax[0].legend(frameon=False)
    for s, c in zip(SIZE_LABELS, SIZE_COLORS):
        med, p10, p90 = curves[(f"size {s}", "ssp245")]
        ax[1].plot(YEARS, med, color=c, lw=2, label=f"{s} km²")
    ax[1].set(xlim=(2000, 2100), ylim=(0, 102), ylabel="Area left (% of 2000)",
              title=f"(b) By size class ({LABEL['ssp245']})")
    ax[1].legend(frameon=False, fontsize=8)
    save_fig(fig, "07_projection_controls")

    # glaciers left
    fig, ax = plt.subplots(figsize=(6.5, 4))
    for scn in SSPS:
        gone = (series[scn][core & matched] < GONE).sum(axis=0)
        n_left = 100 * (1 - np.median(gone, axis=0) / (core & matched).sum())
        ax.plot(YEARS, n_left, color=COLOR[scn], lw=2, label=LABEL[scn])
    ax.set(xlim=(2000, 2100), ylim=(0, 102), ylabel="Glaciers still present (% of 2000 count)",
           title="Number of glaciers left (median of models)")
    ax.legend(frameon=False)
    save_fig(fig, "07_projection_glacier_count")

    json.dump({"matched_nepal": int((core & matched).sum()), "nepal": int(core.sum()),
               "matched_area_share": float(area[core & matched].sum() / area[core].sum())},
              open(PROC / "projection_meta.json", "w"))


if __name__ == "__main__":
    main()
