# Nepal Glacier Inventory and Hypsometry Explorer

**Interactive explorer:** https://biswashk920.github.io/nepal-glacier-explorer/ (the original Folium map is kept at [`classic.html`](https://biswashk920.github.io/nepal-glacier-explorer/classic.html))

An analysis of glacier size, elevation and aspect in Nepal using the Randolph Glacier Inventory (RGI) 7.0, extended with glacier-by-glacier projections of area loss to 2100 under eight climate scenarios, and an interactive web explorer.

## Research questions

1. How are Nepal's glaciers distributed by size, elevation and aspect (the compass direction they face)?
2. How much of that ice is projected to survive to 2100, how does this differ between river basins and emission scenarios, and which glacier properties control survival?

The RGI is a snapshot with outlines dating from roughly 1992 to 2010, so question 1 describes where the ice is. Question 2 uses the PyGEM-OGGM model projections of Rounce et al. (2023), matched to the RGI 7.0 outlines.

## The web explorer

- **Time slider and scenarios:** drag from 2000 to 2100, or press play to animate glacier loss under SSP1-1.9 to SSP5-8.5.
- **Map colours:** projected ice left, year of disappearance, size class, median elevation, aspect, slope or river basin. Terrain hillshade, satellite imagery and a 3D terrain view are available.
- **Linked dashboard:** a projection curve with the climate-model range, a basin comparison, an elevation profile of the ice in 2000 and in the selected year, and size and aspect charts. Filtering by river basin or size class updates every chart and the map.
- **Glacier detail:** click or search any glacier to see its projection under all eight scenarios, its area-elevation profile and an animated schematic of its retreat. *Fly to 3D view* looks up the glacier from its terminus.
- **Shareable views:** the URL stores the scenario, year, filters and selected glacier.

## Main findings

1. Under the centre-point rule (see Methods), Nepal has 4,480 glaciers covering 4,245 km². A further 199 transboundary glaciers add 1,042 km² (about 25%). These totals depend on the boundary rule and the inventory dates, so they will differ from other published inventories of Nepal. (Table 1)
2. 82.6% of glaciers are smaller than 1 km² but hold only 22.2% of the area. The median glacier is 0.23 km². Half of the ice area is held by 172 glaciers (3.8%). (Table 1, Figure 1)
3. Half of the glacier area lies above 5,550 m. The 5th to 95th percentile range is 4,666 to 6,658 m, and area peaks in the 5,400 to 5,500 m band (7.5% of the total). (Figure 2)
4. Larger glaciers span a wider elevation range, from a median of 327 m for glaciers under 0.5 km² to 3,143 m for those over 50 km². Size correlates with terminus elevation (Spearman ρ = -0.38) and top elevation (ρ = +0.42) but not with median elevation (ρ = +0.02, not significant). Median elevation rises only in the largest size classes. (Table 2, Figure 3)
5. Aspect shows a weak preference. North is the most common sector (17.0% of glaciers). North-facing sectors (NW, N, NE) hold 44.2% of glaciers and south-facing sectors (SE, S, SW) hold 34.1%. The mean direction is about 319°, with low concentration (R = 0.11, where 0 means no preference and 1 means all glaciers face the same way). (Table 3, Figure 4)
6. Aspect varies weakly with elevation (Cramér's V = 0.128) and hardly at all with size class (V = 0.047, not significant). The lowest-elevation glaciers are the most north-facing (area-weighted mean 359°, R = 0.26). (Figure 5)
7. **About 30% of the 2000 glacier area is lost by 2050 under every scenario.** The scenarios only diverge after the 2040s. By 2100, 46% of the area is left under SSP1-1.9 and 16% under SSP5-8.5. Half of the area is lost by 2086 under SSP1-1.9 and by 2062 under SSP5-8.5. (Table 4, Figure 6)
8. **The Karnali basin loses its ice fastest.** Under SSP2-4.5 it keeps 20% of its area in 2100, and half is gone by about 2055. The Gandaki keeps 40%, the Koshi 28% and the Mahakali 26%. (Table 5)
9. **Small glaciers go first.** Under SSP2-4.5, glaciers below 0.5 km² keep 3% of their area and 87% of them disappear. Glaciers over 10 km² keep about half. Only 29% of Nepal's glaciers still exist in 2100 under SSP2-4.5, and 14% under SSP5-8.5. (Figure 7)
10. **Height and size control survival, not aspect.** Per glacier, the share of area left in 2100 correlates most with top elevation (Spearman ρ = 0.58) and area (ρ = 0.52), less with median elevation (0.26) and slope (0.16), and hardly with aspect (northness −0.08). Among glaciers with a median elevation below 6,000 m, the median glacier is gone by 2100 under SSP2-4.5. Above 6,200 m, about three-quarters of the area survives. (Table 6, Figure 7)

## Data

- **RGI 7.0**, glacier (G) product, regions 14 (South Asia West) and 15 (South Asia East): shapefiles plus attribute and hypsometry CSVs, from NSIDC-0770 (https://doi.org/10.5067/f6jmovy5navz). Used for outlines, area, elevation, aspect and area-elevation distributions.
- **geoBoundaries** Nepal ADM0 (https://www.geoboundaries.org): country boundary used to select glaciers.
- **Glacier projections** HMA2_GGP from NSIDC (Rounce et al. 2023): annual area of every RGI 6.0 glacier in regions 14 and 15, 2000 to 2100, for 12 CMIP6 models (SSP1-2.6 to SSP5-8.5; only 4 models were run for SSP1-1.9) and 10 CMIP5 models (RCP2.6 to RCP8.5). A free NASA Earthdata login is required.
- **RGI 6.0** outlines for regions 14 and 15 (https://www.glims.org/RGI/), used to link the projections to RGI 7.0.
- **HydroBASINS** level 8, Asia (https://www.hydrosheds.org/products/hydrobasins), used to define the river basins.

No DEM was needed. RGI 7.0 includes a per-glacier area-elevation table (the hypsometry CSV files) in 50 m elevation bins.

**Citations**

RGI 7.0 Consortium, 2023. *Randolph Glacier Inventory - A Dataset of Global Glacier Outlines, Version 7.0.* Boulder, Colorado USA. NSIDC: National Snow and Ice Data Center. doi:10.5067/f6jmovy5navz

Runfola, D. et al., 2020. geoBoundaries: A global database of political administrative boundaries. *PLoS ONE* 15(4): e0231866.

Rounce, D.R. et al., 2023. Global glacier change in the 21st century: Every increase in temperature matters. *Science* 379(6627): 78-83. doi:10.1126/science.abo1324

Lehner, B. and Grill, G., 2013. Global river hydrography and network routing: baseline data and new approaches to study the world's large river systems. *Hydrological Processes* 27(15): 2171-2186.

## Methods

1. **Load and QA** (`01_data_qa`). Regions 14 and 15 were loaded and merged (56,149 glaciers). Checks covered CRS (EPSG:4326), duplicate IDs, invalid or empty geometries, nulls, impossible values (negative areas or elevations, minimum above maximum), and the date and DEM source of each outline. The only column with nulls was the glacier name.
2. **Selecting Nepal's glaciers.** A glacier belongs to Nepal if its RGI centre point (`cenlon`, `cenlat`, a point inside the outline) falls inside the Nepal boundary. Glaciers that overlap Nepal but have their centre point outside are flagged `transboundary` and reported separately. Outlines are never clipped, so area and median elevation always describe whole glaciers. Of the 4,480 glaciers, 10 are from region 14 and the rest from region 15.
3. **Areas.** Areas were recomputed in an Albers equal-area projection centred on Nepal (`+proj=aea +lat_1=27 +lat_2=30 +lat_0=28.5 +lon_0=84`). They agree with the RGI `area_km2` to within 0.002%, so the RGI values are used throughout.
4. **Size classes** (`02_size_classes`). Classes in km²: <0.5, 0.5-1, 1-5, 5-10, 10-50, >50 (lower bound included). Counts, area and summary statistics per class, plus a sensitivity test that includes all overlapping glaciers.
5. **Hypsometry** (`03_hypsometry`). The RGI hypsometry CSV gives each glacier's area in 50 m elevation bins as per-mille of its total area (each row sums to 1000). This unit is inferred, not documented in the files. I checked it by rebuilding each glacier's mean elevation from the bins, which matches the `zmean_m` attribute to within about 1 m (maximum difference 15 m). Bins were multiplied by glacier area to get km² and summed for regional curves. Area-weighted percentiles are interpolated within bins.
6. **Aspect** (`04_aspect`). `aspect_deg` was binned into eight 45° sectors (N = 337.5° to 22.5°, and so on), which matches the RGI `aspect_sec` code exactly. Circular means and the mean resultant length R were computed, area-weighted where stated. Dependence on size class and on elevation tercile (by median elevation: <5,285 m, 5,285-5,629 m, >5,629 m) was tested with chi-square tests, with Cramér's V as the effect size.
7. **Classic web map** (`05_webmap`). Outlines were simplified to a 30 m tolerance (in the equal-area projection) and exported with Folium to a single HTML file (now `docs/classic.html`).
8. **Linking the projections** (`06_projections`). The projections use RGI 6.0, so every RGI 7.0 outline was intersected with the RGI 6.0 outlines in an equal-area projection. RGI 6.0 glaciers covering at least 10% of the RGI 7.0 glacier are kept (or the single largest overlap if none reaches 10%). Their projected areas are weighted by the share of each RGI 6.0 glacier that lies inside the RGI 7.0 outline. Match quality is *good* (at least 60% of the outline covered), *partial* (30-60%) or *weak* (under 30%). 3,136 of the 4,480 Nepal glaciers, holding 95.2% of the area, have a projection. Most unmatched glaciers are very small.
9. **Regional projections** (`scripts/07_projection_analysis.py`). For each glacier and climate model, the projected area is expressed as a share of its 2000 value and applied to the RGI 7.0 area. Glaciers are summed **model by model**, and the median and 10th-90th percentile are then taken across models. This gives the correct spread of a regional total, which summing per-glacier medians would not. Climate models that were not run for a scenario (8 of 12 for SSP1-1.9, stored as zeros in the files) are dropped. A glacier is counted as gone when less than 1% of its 2000 area is left. Survival controls are Spearman correlations between per-glacier attributes and the median share left in 2100 under SSP2-4.5.
10. **River basins.** HydroBASINS level-8 units were traced upstream from the mountain-front outlets of the Koshi (Chatara), Gandaki/Narayani (below Devghat), Karnali (Chisapani) and Mahakali (above Banbasa). The four basins upstream of these outlets cover 54,600, 32,000, 46,300 and 18,400 km². Glaciers are assigned by centre point. Ten tiny glaciers fall outside all four basins and are grouped as *Other*.
11. **Web explorer** (`scripts/08_build_webapp_data.py`, `docs/app/`). The build script exports the outlines (30 m simplification), attributes, 5-yearly per-glacier projections, regional curves, per-glacier hypsometry and per-glacier projection files to `docs/data/`. The front end uses MapLibre GL JS and D3 with no build step.

## Results

### Glacier size

**Table 1. Size classes for glaciers with their centre point inside Nepal (n = 4,480; 4,245 km²)**

| Size class (km²) | Glaciers | % of glaciers | Area (km²) | % of area | Increase in class area if transboundary glaciers are included |
|---|---:|---:|---:|---:|---:|
| < 0.5 | 3,092 | 69.0 | 513 | 12.1 | +2.2% |
| 0.5-1 | 608 | 13.6 | 427 | 10.1 | +4.5% |
| 1-5 | 640 | 14.3 | 1,325 | 31.2 | +12.0% |
| 5-10 | 69 | 1.5 | 486 | 11.4 | +32.4% |
| 10-50 | 67 | 1.5 | 1,217 | 28.7 | +43.7% |
| > 50 | 4 | 0.1 | 276 | 6.5 | +58.4% |

Mean glacier size is 0.95 km² and the median is 0.23 km². The 90th and 99th percentiles are 1.79 and 13.2 km², and the largest glacier is 84.5 km². The area-weighted median size is 4.2 km², so half of the ice is in glaciers smaller than that. The 10 largest glaciers hold 11.8% of the area.

The boundary rule matters little for small glaciers and a lot for large ones: two of the six glaciers over 50 km² that overlap Nepal have their centre point outside it.

![Glacier size distribution](outputs/figures/02_size_distribution.png)

*Figure 1. (a) Glacier size distribution (log scale). (b) Total area by size class, with transboundary glaciers hatched. The n labels in (b) count only glaciers with their centre point inside Nepal.*

### Elevation

![Regional hypsometry](outputs/figures/03_hypsometry_regional.png)

*Figure 2. (a) Glacier area per 100 m elevation band, with the area-weighted median. (b) Distribution of each size class's area across elevation.*

| Elevation threshold | Share of glacier area above it |
|---|---:|
| 5,000 m | 86.4% |
| 5,500 m | 53.6% |
| 6,000 m | 21.8% |
| 6,500 m | 7.1% |

Only 0.64% of the area (27 km²) lies below 4,000 m. Including transboundary glaciers raises the area-weighted median by 39 m (5,550 to 5,589 m), so the elevation results are not sensitive to the selection rule.

**Table 2. Elevation by size class (per-glacier medians, m a.s.l.)**

| Size class (km²) | Glaciers | Terminus (min) | Median elevation | Top (max) | Elevation range |
|---|---:|---:|---:|---:|---:|
| < 0.5 | 3,092 | 5,248 | 5,438 | 5,634 | 327 |
| 0.5-1 | 608 | 5,091 | 5,435 | 5,840 | 713 |
| 1-5 | 640 | 4,931 | 5,466 | 6,104 | 1,092 |
| 5-10 | 69 | 4,666 | 5,493 | 6,615 | 1,998 |
| 10-50 | 67 | 4,458 | 5,639 | 7,138 | 2,688 |
| > 50 | 4 | 4,546 | 5,817 | 7,791 | 3,143 |

Larger glaciers reach lower at the terminus and much higher at the top. Median elevation rises only for the largest classes, so across all sizes the correlation is negligible.

![Median elevation vs size](outputs/figures/03_median_elevation_vs_size.png)

*Figure 3. (a) Median elevation against glacier area. (b) Median elevation by size class.*

### Aspect

**Table 3. Glaciers and area by aspect sector**

| Sector | Glaciers | % of glaciers | Area (km²) | % of area |
|---|---:|---:|---:|---:|
| N | 760 | 17.0 | 785 | 18.5 |
| NE | 560 | 12.5 | 407 | 9.6 |
| E | 415 | 9.3 | 410 | 9.7 |
| SE | 410 | 9.2 | 353 | 8.3 |
| S | 550 | 12.3 | 644 | 15.2 |
| SW | 569 | 12.7 | 585 | 13.8 |
| W | 554 | 12.4 | 459 | 10.8 |
| NW | 662 | 14.8 | 601 | 14.2 |

An even spread would give 12.5% per sector. The mean aspect is 319° per glacier and 301° area-weighted, with R = 0.11 and 0.10.

![Aspect rose diagrams](outputs/figures/04_aspect_rose.png)

*Figure 4. Aspect as a share of glaciers (a) and of glacier area (b). The dashed ring marks a uniform distribution (12.5%).*

![Aspect by group](outputs/figures/04_aspect_by_group.png)

*Figure 5. Share of glaciers (%) per aspect sector for each size class and elevation tercile. Colour shows the difference from the all-Nepal pattern.*

| Test | χ² | Cramér's V | Reading |
|---|---:|---:|---|
| Aspect vs size class | 40.3 (p = 0.06) | 0.047 | no meaningful relationship |
| Aspect vs elevation tercile | 147.3 (p = 2.5e-24) | 0.128 | small but clear |

### Projections to 2100

**Table 4. Share of Nepal's 2000 glacier area left (glaciers with their centre point in Nepal; median of climate models, 10th-90th percentile in brackets)**

| Scenario | 2050 | 2100 | Half of area lost by | Glaciers left in 2100 |
|---|---:|---:|---:|---:|
| SSP1-1.9 | 73% | 46% (42-49%) | 2086 | 52% |
| SSP1-2.6 | 70% | 42% (31-51%) | 2079 | 45% |
| SSP2-4.5 | 70% | 30% (24-40%) | 2070 | 29% |
| SSP3-7.0 | 69% | 20% (18-30%) | 2066 | 18% |
| SSP5-8.5 | 68% | 16% (12-25%) | 2062 | 14% |
| RCP2.6 | 71% | 44% (29-55%) | 2082 | 50% |
| RCP4.5 | 69% | 30% (23-40%) | 2066 | 30% |
| RCP8.5 | 65% | 15% (10-20%) | 2060 | 13% |

Including the 199 transboundary glaciers changes the 2100 values by less than 1.5 percentage points.

![Projected glacier area for Nepal and by river basin](outputs/figures/07_projection_nepal_basins.png)

*Figure 6. (a) Nepal's glacier area as a share of 2000 under the five SSP scenarios, with the 10th-90th percentile range across climate models. (b) Share of 2000 area left in 2100 in each river basin.*

**Table 5. River basins (SSP2-4.5 unless stated)**

| Basin | Glaciers | Area (km²) | 2050 | 2100 | 2100 under SSP1-2.6 | 2100 under SSP5-8.5 | Half lost by |
|---|---:|---:|---:|---:|---:|---:|---:|
| Koshi | 1,165 | 1,230 | 72% | 28% | 40% | 15% | 2069 |
| Gandaki | 1,317 | 1,640 | 78% | 40% | 54% | 21% | 2084 |
| Karnali | 1,798 | 1,232 | 57% | 20% | 29% | 9% | 2055 |
| Mahakali | 190 | 141 | 74% | 26% | 39% | 14% | 2066 |

The Karnali holds the most glaciers but they are small and relatively low, so it loses ice fastest. The Gandaki, with the large high glaciers of the Annapurna, Manaslu and Dhaulagiri massifs, keeps the most.

![Survival against elevation and size](outputs/figures/07_projection_controls.png)

*Figure 7. (a) Share of area left in 2100 under SSP2-4.5 against median glacier elevation (dots sized by area). The orange line is area-weighted per 200 m band, and the grey line is the median glacier. (b) Area left by size class under SSP2-4.5.*

**Table 6. What controls survival (per glacier, share of area left in 2100 under SSP2-4.5, n = 3,136)**

| Property | Spearman ρ |
|---|---:|
| Top elevation | 0.58 |
| Area | 0.52 |
| Median elevation | 0.26 |
| Mean slope | 0.16 |
| Terminus elevation | −0.18 |
| Northness (cos aspect) | −0.08 |

Terminus elevation is negatively related because large glaciers reach lowest. The aspect pattern of Figure 4 does not translate into survival, since the model's mass balance depends on temperature and precipitation with elevation, not on how much sun a slope receives.

![Number of glaciers left](outputs/figures/07_projection_glacier_count.png)

Summary tables are also saved as CSV files in `outputs/tables/` (`projection_summary.csv` holds every group and scenario).

## Limitations

- **Inventory dates vary.** Outlines date from 1992 to 2010. About 86% are from 1992 to 2002 and 1994 is the largest single year (29%), so the results describe a mixed-date snapshot.
- **Outline uncertainty.** Outlines come from many analysts and images. Small, snow-covered or shaded glaciers are the hardest to map, and debris-covered ice is difficult to delineate, so areas and terminus elevations of debris-covered glaciers are less certain. This analysis does not correct for it.
- **No change analysis.** The RGI is a snapshot and cannot show whether glaciers are growing or shrinking.
- **Boundary rule.** The centre-point rule gives 4,245 km²; counting every overlapping glacier gives 5,286 km². The largest size classes are the most sensitive. Border alignment in remote areas, including the disputed far west, was not independently checked.
- **Hypsometry resolution.** Area-elevation data are in 50 m bins stored as per-mille of glacier area. Medians rebuilt from the bins can differ from the RGI `zmed_m` by up to about 27 m, so the RGI attributes remain the primary median values.
- **Elevation source.** Elevations come from the Copernicus DEM (30 m for 4,611 overlapping glaciers, 90 m for 68), so DEM artefacts are possible. The lowest glacier (0.6 km², terminus at 2,439 m) sits far below all others and may be an outline or DEM artefact. It does not affect the percentiles.
- **Aspect.** Aspect is one number per glacier. Large glaciers curve and face several directions, and aspect for very small glaciers is noisy. The patterns are descriptive and do not show causes such as solar shading.
- **Small samples.** Only four glaciers are larger than 50 km², so statistics for that class are fragile.
- **Statistics.** Chi-square and Spearman p-values assume independent samples, but neighbouring glaciers share climate and terrain, so the p-values are overstated. The effect sizes are the numbers to rely on.
- **Web map.** The map uses simplified outlines to keep the file small. All reported statistics use the original geometries and attributes.
- **Projections are area only.** The projected area says how much ice is left, not where on the glacier, nor how much water it releases (runoff, peak water). The explorer's retreat drawing and projected elevation profile assume ice is lost from the lowest elevations first. That is a display choice, not a model result.
- **RGI 6 to RGI 7 link.** Each RGI 7.0 glacier inherits the relative change of the RGI 6.0 glaciers it overlaps. Where outlines differ a lot (partial or weak matches), the per-glacier curve is indicative only. 4.8% of the area (mostly very small glaciers) has no projection. Regional percentages are computed over matched glaciers.
- **Uncertainty.** The range shown is the spread between climate models. Glacier-model parameter uncertainty (the `_mad` files) is not added. Debris cover, frontal lakes and avalanche feeding, all important in Nepal, are simplified in the model. Single-glacier projections are far less certain than regional totals.
- **Baseline year.** Outlines from 1992 to 2010 are treated as the 2000 state.

## Repository structure

```
nepal-glacier-explorer/
├── data/                  # not committed; see "Reproducing the analysis"
│   ├── raw/
│   │   ├── rgi7/          # RGI 7.0 regions 14 and 15 (unzipped)
│   │   └── boundary/      # geoBoundaries Nepal ADM0
│   └── processed/         # created by notebook 01
├── notebooks/
│   ├── 01_data_qa.ipynb
│   ├── 02_size_classes.ipynb
│   ├── 03_hypsometry.ipynb
│   ├── 04_aspect.ipynb
│   ├── 05_webmap.ipynb
│   └── 06_projections.ipynb
├── scripts/
│   ├── glacier_utils.py             # shared paths, size classes, plot style
│   ├── 07_projection_analysis.py    # basins, regional projections, survival controls
│   └── 08_build_webapp_data.py      # data files for the web explorer
├── outputs/
│   ├── figures/           # PNG (300 dpi) and SVG
│   └── tables/            # CSV summary tables
├── docs/                  # GitHub Pages site
│   ├── index.html         # web explorer (MapLibre + D3)
│   ├── app/               # explorer code, styles and figures
│   ├── data/              # outlines, projections, summaries (built by script 08)
│   └── classic.html       # original Folium map (+ projection_panel.js/.css, data/proj/)
├── environment.yml
└── README.md
```

## Reproducing the analysis

The analysis runs on a normal laptop. The commands below are for Anaconda Prompt on Windows. Developed with Python 3.11; package versions are listed in `environment.yml`.

**1. Get the code and create the environment**

```
git clone https://github.com/biswashk920/nepal-glacier-explorer.git
cd nepal-glacier-explorer
conda env create -f environment.yml
conda activate nepal-glaciers
```

**2. Download the data** (not included in this repository)

- RGI 7.0 glacier (G) files for regions 14 and 15 from NSIDC-0770 (https://doi.org/10.5067/f6jmovy5navz). A free NASA Earthdata login is required. Unzip them to get:
  `data/raw/rgi7/RGI2000-v7.0-G-14_south_asia_west/` and `data/raw/rgi7/RGI2000-v7.0-G-15_south_asia_east/`
- geoBoundaries Nepal ADM0 from https://www.geoboundaries.org, unzipped into:
  `data/raw/boundary/geoBoundaries-NPL-ADM0-all/`

**3. Run the notebooks in order** (VS Code or JupyterLab, kernel `nepal-glaciers`)

`01_data_qa`, `02_size_classes`, `03_hypsometry`, `04_aspect`, `05_webmap`, `06_projections`

Notebook 01 creates the files in `data/processed/` that the later notebooks need. Notebook 05 writes the classic map (rename its output to `docs/classic.html`). Notebook 06 downloads the projections and RGI 6.0 outlines (Earthdata login) and writes `data/processed/rgi7_rgi6_overlap_matches.csv`.

**4. Download HydroBASINS and run the scripts** (from the repository root, with the environment activated)

Download `hybas_as_lev08_v1c.zip` from https://www.hydrosheds.org/products/hydrobasins and unzip it into `data/raw/hydrobasins/`. Then:

```
python scripts/07_projection_analysis.py
python scripts/08_build_webapp_data.py
```

To view the explorer locally, serve `docs/` over http, e.g. `python -m http.server -d docs`, and open http://localhost:8000.

## Acknowledgements

Glacier data: RGI 7.0 Consortium (2023). Projections: Rounce et al. (2023), NSIDC. Basins: HydroSHEDS/HydroBASINS. Boundary: geoBoundaries. Map basemaps: Esri, OpenStreetMap contributors and OpenTopoMap; terrain: Mapzen Terrain Tiles on AWS (SRTM, ASTER GDEM, ETOPO1), each under its own terms of use.

## Author

Biswash Kaphle, civil engineer (hydrology and flood risk), Nepal