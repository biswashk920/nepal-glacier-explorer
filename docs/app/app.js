/* Nepal Glacier Explorer: map + linked dashboard.
   Data are built by scripts/07_projection_analysis.py and scripts/08_build_webapp_data.py. */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ constants */
  var DATA = "data/";
  var SSPS = ["ssp119", "ssp126", "ssp245", "ssp370", "ssp585"];
  var RCPS = ["rcp26", "rcp45", "rcp85"];
  var COL = { ssp119: "#00adcf", ssp126: "#173c66", ssp245: "#f79420", ssp370: "#e71d25", ssp585: "#951b1e",
              rcp26: "#5b8db8", rcp45: "#b8942a", rcp85: "#b0413e" };
  var LAB = { ssp119: "SSP1-1.9", ssp126: "SSP1-2.6", ssp245: "SSP2-4.5", ssp370: "SSP3-7.0", ssp585: "SSP5-8.5",
              rcp26: "RCP2.6", rcp45: "RCP4.5", rcp85: "RCP8.5" };
  var LONG = { ssp119: "very low emissions (1.5 °C)", ssp126: "low emissions", ssp245: "middle of the road",
               ssp370: "high emissions", ssp585: "very high emissions" };
  var SIZE_LABELS = ["<0.5", "0.5–1", "1–5", "5–10", "10–50", ">50"];
  var SIZE_COL = ["#cae11f", "#5ac864", "#1fa187", "#2a778e", "#3e4a89", "#471365"];
  var BASINS = ["Koshi", "Gandaki", "Karnali", "Mahakali", "Other"];
  var BASIN_COL = ["#1b9e77", "#d95f02", "#7570b3", "#e7298a", "#999999"];
  var SECT = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  var ASP_COL = ["#3b4cc0", "#6a8bef", "#9abbff", "#c9d7f0", "#edd1c2", "#f7a889", "#e26952", "#b40426"];
  var ASP_COL_CYC = ["#2166ac", "#5aae61", "#a6d96a", "#fee08b", "#f46d43", "#d73027", "#9e0142", "#5e3c99"];
  /* share of 2000 area left: red (gone) -> yellow -> blue (intact) */
  var LEFT_STOPS = [[0, "#a50026"], [10, "#d73027"], [25, "#f46d43"], [40, "#fdae61"], [55, "#fee090"],
                    [70, "#e0f3f8"], [85, "#91bfdb"], [100, "#4575b4"]];
  var NODATA = "#b7bec7";
  var Y0 = 2000, Y1 = 2100;

  /* ------------------------------------------------------------------ state */
  var S = { scen: "ssp245", year: 2050, mode: "left", basin: "all", size: "all", tb: true,
            metric: "area", sizeMetric: "n", aspMetric: "n", basemap: "terrain", sel: null, playing: false };
  var SUM, GL, P5, HY, map, ptsFC;
  var nameIndex = [];
  var leftNow = null;            /* Float32Array of % left for every glacier at S.year, S.scen */

  /* ------------------------------------------------------------------ helpers */
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  function fmt(v, d) { return v === null || v === undefined || !isFinite(v) ? "–" : v.toLocaleString("en-US", { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 }); }
  function fmtA(v) { return v >= 100 ? fmt(v) : v >= 10 ? fmt(v, 1) : fmt(v, 2); }
  function pct(v) { return v === null || v === undefined ? "–" : (v < 10 && v > 0 ? fmt(v, 1) : fmt(v)) + "%"; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function sector(a) { return Math.floor(((a + 22.5) % 360) / 45); }
  function gname(p) { return p.n || "Unnamed glacier"; }
  function leftColor(v) {
    if (v === null || v === undefined || !isFinite(v)) return NODATA;
    for (var i = 1; i < LEFT_STOPS.length; i++) {
      if (v <= LEFT_STOPS[i][0]) {
        var a = LEFT_STOPS[i - 1], b = LEFT_STOPS[i];
        return d3.interpolateRgb(a[1], b[1])((v - a[0]) / (b[0] - a[0]));
      }
    }
    return LEFT_STOPS[LEFT_STOPS.length - 1][1];
  }
  function groupKey(b, s) { return (b || S.basin) + "|" + (s || (S.size === "all" ? "all" : SIZE_LABELS[S.size])); }
  function curveAt(arr, year) {
    var f = year - Y0, i = Math.floor(f), t = f - i;
    var a = arr[Math.max(0, Math.min(arr.length - 1, i))], b = arr[Math.max(0, Math.min(arr.length - 1, i + 1))];
    if (a === null) return b; if (b === null) return a;
    return a + (b - a) * t;
  }
  /* per-glacier median % left from the 5-yearly table */
  function leftAt(i, scen, year) {
    var row = P5[scen][i];
    if (!row) return null;
    var f = (year - Y0) / 5, k = Math.floor(f), t = f - k;
    if (k >= row.length - 1) return row[row.length - 1];
    return row[k] + (row[k + 1] - row[k]) * t;
  }
  function passes(p) {
    if (!S.tb && p.tb) return false;
    if (S.basin !== "all" && BASINS[p.b] !== S.basin) return false;
    if (S.size !== "all" && p.sc !== S.size) return false;
    return true;
  }
  function filtered() { return GL.features.filter(function (f) { return passes(f.properties); }); }

  /* ------------------------------------------------------------------ load */
  Promise.all([
    fetch(DATA + "summary.json").then(function (r) { return r.json(); }),
    fetch(DATA + "glaciers.geojson").then(function (r) { return r.json(); }),
    fetch(DATA + "proj5.json").then(function (r) { return r.json(); }),
    fetch(DATA + "hyps.json").then(function (r) { return r.json(); })
  ]).then(function (res) {
    SUM = res[0]; GL = res[1]; P5 = res[2]; HY = res[3];
    readHash();
    GL.features.forEach(function (f) {
      var p = f.properties;
      nameIndex.push({ i: p.i, key: (p.n + " " + p.id).toLowerCase(), p: p });
    });
    ptsFC = { type: "FeatureCollection", features: GL.features.map(function (f) {
      return { type: "Feature", id: f.id, properties: f.properties,
               geometry: { type: "Point", coordinates: [f.properties.cx, f.properties.cy] } };
    }) };
    buildControls();
    initMap();
    computeLeft();
    renderAll();
  }).catch(function (e) {
    $("loading").textContent = "Could not load the data (" + e.message + "). If you opened the file directly, serve the docs/ folder over http instead.";
    console.error(e);
  });

  /* ------------------------------------------------------------------ URL hash */
  function readHash() {
    var h = new URLSearchParams(location.hash.slice(1));
    if (SSPS.indexOf(h.get("s")) >= 0) S.scen = h.get("s");
    if (h.get("y") && +h.get("y") >= Y0 && +h.get("y") <= Y1) S.year = +h.get("y");
    if (h.get("m")) S.mode = h.get("m");
    if (h.get("b") && BASINS.indexOf(h.get("b")) >= 0) S.basin = h.get("b");
    if (h.get("c") && SIZE_LABELS.indexOf(h.get("c")) >= 0) S.size = SIZE_LABELS.indexOf(h.get("c"));
    S.pendingGlacier = h.get("g");
  }
  var hashTimer = null;
  function writeHash() {
    clearTimeout(hashTimer);
    hashTimer = setTimeout(function () {
      var h = new URLSearchParams();
      h.set("s", S.scen); h.set("y", Math.round(S.year)); h.set("m", S.mode);
      if (S.basin !== "all") h.set("b", S.basin);
      if (S.size !== "all") h.set("c", SIZE_LABELS[S.size]);
      if (S.sel !== null) h.set("g", GL.features[S.sel].properties.id);
      history.replaceState(null, "", "#" + h.toString());
    }, 250);
  }

  /* ------------------------------------------------------------------ controls */
  function buildControls() {
    var bc = $("basin-chips");
    ["all"].concat(BASINS.slice(0, 4)).forEach(function (b, k) {
      var c = el("button", "chip", (k ? "<i style='background:" + BASIN_COL[k - 1] + "'></i>" : "") + (b === "all" ? "All basins" : b));
      c.dataset.v = b;
      c.onclick = function () { S.basin = b; onFilter(); };
      bc.appendChild(c);
    });
    var sc = $("size-chips");
    ["all"].concat(SIZE_LABELS).forEach(function (s, k) {
      var c = el("button", "chip", (k ? "<i style='background:" + SIZE_COL[k - 1] + "'></i>" : "") + (s === "all" ? "All sizes" : s));
      c.dataset.v = k ? k - 1 : "all";
      c.onclick = function () { S.size = k ? k - 1 : "all"; onFilter(); };
      sc.appendChild(c);
    });
    $("chk-tb").onchange = function () { S.tb = this.checked; onFilter(); };
    $("btn-reset").onclick = function () { S.basin = "all"; S.size = "all"; S.tb = true; $("chk-tb").checked = true; onFilter(); };

    seg("proj-metric", function (v) { S.metric = v; drawProj(); });
    seg("size-metric", function (v) { S.sizeMetric = v; drawSize(); });
    seg("aspect-metric", function (v) { S.aspMetric = v; drawAspect(); });
    seg("basemap", function (v) { S.basemap = v; setBasemap(); });

    var scc = $("scen-chips");
    SSPS.forEach(function (s) {
      var b = el("button", "", "<i style='background:" + COL[s] + "'></i>" + LAB[s]);
      b.style.color = COL[s];
      b.title = LAB[s] + ": " + LONG[s];
      b.dataset.v = s;
      b.onclick = function () { S.scen = s; onTime(); };
      scc.appendChild(b);
    });
    var yr = $("year");
    yr.value = S.year;
    $("year-label").textContent = S.year;
    yr.oninput = function () { stop(); S.year = +this.value; onTime(); };
    $("btn-play").onclick = function () { S.playing ? stop() : play(); };
    $("color-mode").value = S.mode;
    $("color-mode").onchange = function () { S.mode = this.value; paint(); legend(); writeHash(); };
    $("chk-3d").onchange = function () { set3D(this.checked); };
    $("mc-toggle").onclick = function () {
      var c = $("map-controls").classList.toggle("collapsed");
      this.setAttribute("aria-expanded", String(!c));
    };
    if (window.innerWidth < 900) $("map-controls").classList.add("collapsed");
    $("chk-basins").onchange = function () {
      var v = this.checked ? "visible" : "none";
      ["basin-line", "basin-fill"].forEach(function (l) { if (map.getLayer(l)) map.setLayoutProperty(l, "visibility", v); });
    };
    $("drawer-close").onclick = function () { select(null); };
    $("btn-about").onclick = function () { $("about").hidden = false; };
    document.querySelectorAll("[data-close]").forEach(function (b) { b.onclick = function () { $("about").hidden = true; }; });
    $("about").onclick = function (e) { if (e.target === this) this.hidden = true; };
    $("about-body").innerHTML = window.ABOUT_HTML || "";
    document.addEventListener("keydown", function (e) {
      if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
      if (e.key === " ") { e.preventDefault(); S.playing ? stop() : play(); }
      else if (e.key === "ArrowRight") { stop(); S.year = Math.min(Y1, Math.round(S.year) + 1); onTime(); }
      else if (e.key === "ArrowLeft") { stop(); S.year = Math.max(Y0, Math.round(S.year) - 1); onTime(); }
      else if (e.key === "Escape") { $("about").hidden = true; select(null); }
    });
    initSearch();
  }
  function seg(id, cb) {
    var root = $(id);
    root.querySelectorAll("button").forEach(function (b) {
      b.onclick = function () {
        root.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", x === b); });
        cb(b.dataset.v);
      };
    });
  }
  function syncChips() {
    document.querySelectorAll("#basin-chips .chip").forEach(function (c) { c.classList.toggle("on", c.dataset.v === S.basin); });
    document.querySelectorAll("#size-chips .chip").forEach(function (c) { c.classList.toggle("on", String(c.dataset.v) === String(S.size)); });
    document.querySelectorAll("#scen-chips button").forEach(function (c) { c.classList.toggle("on", c.dataset.v === S.scen); });
  }

  /* ------------------------------------------------------------------ time */
  var raf = null, lastTs = 0;
  function play() {
    if (S.year >= Y1) S.year = Y0;
    S.playing = true;
    $("btn-play").textContent = "❚❚";
    lastTs = 0;
    raf = requestAnimationFrame(tick);
  }
  function stop() {
    S.playing = false;
    $("btn-play").textContent = "▶";
    if (raf) cancelAnimationFrame(raf);
    raf = null;
  }
  var accum = 0;
  function tick(ts) {
    if (!S.playing) return;
    if (!lastTs) lastTs = ts;
    var dt = ts - lastTs;
    lastTs = ts;
    accum += dt;
    S.year = Math.min(Y1, S.year + dt / 1000 * 9);       /* 9 years per second */
    if (accum > 70 || S.year >= Y1) { accum = 0; onTime(true); }
    if (S.year >= Y1) { stop(); onTime(); return; }
    raf = requestAnimationFrame(tick);
  }
  function onTime(fast) {
    $("year").value = Math.round(S.year);
    $("year-label").textContent = Math.round(S.year);
    computeLeft();
    if (S.mode === "left" || S.mode === "gone") paint();
    if (S.scen !== lastLegendScen) { lastLegendScen = S.scen; legend(); }
    pushState();
    drawHeadline();
    drawProjMarker();
    drawBasin();
    drawHyps();
    drawTimeStat();
    if (S.sel !== null) drawerTime();
    syncChips();
    if (!fast) writeHash();
  }
  var lastLegendScen = null;
  function computeLeft() {
    var n = GL.features.length;
    if (!leftNow) leftNow = new Float32Array(n);
    for (var i = 0; i < n; i++) { var v = leftAt(i, S.scen, S.year); leftNow[i] = v === null ? NaN : v; }
  }

  /* ------------------------------------------------------------------ map */
  function initMap() {
    var style = {
      version: 8,
      sources: {
        light: { type: "raster", tileSize: 256, maxzoom: 16,
                 tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}"],
                 attribution: "Basemap © Esri, HERE, Garmin, FAO, NOAA, USGS, © OpenStreetMap contributors" },
        sat: { type: "raster", tileSize: 256, maxzoom: 18,
               tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
               attribution: "Imagery © Esri, Maxar, Earthstar Geographics" },
        dem: { type: "raster-dem", tileSize: 256, maxzoom: 14, encoding: "terrarium",
               tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
               attribution: "Terrain: Mapzen Terrain Tiles (SRTM, ASTER, ETOPO1)" },
        dem3d: { type: "raster-dem", tileSize: 256, maxzoom: 14, encoding: "terrarium",
                 tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"] }
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": "#eef1f4" } },
        { id: "light", type: "raster", source: "light" },
        { id: "sat", type: "raster", source: "sat", layout: { visibility: "none" } },
        { id: "hillshade", type: "hillshade", source: "dem",
          paint: { "hillshade-exaggeration": 0.55, "hillshade-shadow-color": "#4a5563",
                   "hillshade-highlight-color": "#ffffff", "hillshade-accent-color": "#6b7684" } }
      ]
    };
    map = new maplibregl.Map({
      container: "map", style: style, center: [84.1, 28.4], zoom: 6.4, minZoom: 5, maxZoom: 16.5,
      maxPitch: 80, attributionControl: { compact: true }, hash: false
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-right");
    map.addControl(new maplibregl.FullscreenControl(), "top-right");

    map.on("load", function () {
      var small = window.innerWidth < 900;
      map.fitBounds([[80.0, 26.6], [88.3, 30.5]], { padding: small ? { top: 70, bottom: 150, left: 10, right: 10 } : { top: 20, bottom: 130, left: 260, right: 20 }, duration: 0 });
      map.addSource("basins", { type: "geojson", data: DATA + "basins.geojson" });
      map.addSource("boundary", { type: "geojson", data: DATA + "boundary.geojson" });
      map.addSource("gl", { type: "geojson", data: GL });
      map.addSource("pt", { type: "geojson", data: ptsFC });

      map.addLayer({ id: "basin-fill", type: "fill", source: "basins",
        paint: { "fill-color": ["match", ["get", "basin"], "Koshi", BASIN_COL[0], "Gandaki", BASIN_COL[1], "Karnali", BASIN_COL[2], "Mahakali", BASIN_COL[3], "#999"],
                 "fill-opacity": ["case", ["==", ["get", "basin"], "__none__"], 0.12, 0.0] } });
      map.addLayer({ id: "basin-line", type: "line", source: "basins",
        paint: { "line-color": ["match", ["get", "basin"], "Koshi", BASIN_COL[0], "Gandaki", BASIN_COL[1], "Karnali", BASIN_COL[2], "Mahakali", BASIN_COL[3], "#999"],
                 "line-width": ["interpolate", ["linear"], ["zoom"], 5, 1.2, 10, 2.5], "line-opacity": 0.75, "line-dasharray": [3, 2] } });
      map.addLayer({ id: "boundary", type: "line", source: "boundary",
        paint: { "line-color": "#1d2733", "line-width": ["interpolate", ["linear"], ["zoom"], 5, 1, 10, 2], "line-opacity": 0.7 } });

      map.addLayer({ id: "gl-fill", type: "fill", source: "gl", minzoom: 8,
        paint: { "fill-color": NODATA, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 8, 0, 9.5, 0.85] } });
      map.addLayer({ id: "gl-line", type: "line", source: "gl", minzoom: 8, filter: ["==", ["get", "tb"], 0],
        paint: { "line-color": ["case", ["boolean", ["feature-state", "hover"], false], "#000", "#24303d"],
                 "line-width": ["interpolate", ["linear"], ["zoom"], 9, ["case", ["boolean", ["feature-state", "hover"], false], 2.2, 0.3], 13, ["case", ["boolean", ["feature-state", "hover"], false], 2.8, 1]],
                 "line-opacity": ["interpolate", ["linear"], ["zoom"], 8, 0, 9.5, 0.8] } });
      map.addLayer({ id: "gl-line-tb", type: "line", source: "gl", minzoom: 8, filter: ["==", ["get", "tb"], 1],
        paint: { "line-color": "#24303d", "line-width": ["interpolate", ["linear"], ["zoom"], 9, 0.5, 13, 1.3],
                 "line-dasharray": [2, 1.5], "line-opacity": ["interpolate", ["linear"], ["zoom"], 8, 0, 9.5, 0.9] } });
      map.addLayer({ id: "gl-pt", type: "circle", source: "pt", maxzoom: 10,
        paint: { "circle-color": NODATA,
                 "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, ["max", 1.2, ["*", 1.1, ["sqrt", ["get", "a"]]]], 9, ["max", 3, ["*", 3.2, ["sqrt", ["get", "a"]]]]],
                 "circle-opacity": ["interpolate", ["linear"], ["zoom"], 8.5, 0.9, 9.8, 0],
                 "circle-stroke-width": ["case", ["boolean", ["feature-state", "hover"], false], 2, ["==", ["get", "tb"], 1], 0.8, 0.3],
                 "circle-stroke-color": ["case", ["boolean", ["feature-state", "hover"], false], "#000", "rgba(20,30,40,.6)"],
                 "circle-stroke-opacity": ["interpolate", ["linear"], ["zoom"], 8.5, 1, 9.8, 0] } });
      map.addLayer({ id: "gl-sel", type: "line", source: "gl", filter: ["==", ["id"], -1],
        paint: { "line-color": "#00e5ff", "line-width": 3.5 } });
      map.addLayer({ id: "pt-sel", type: "circle", source: "pt", filter: ["==", ["id"], -1], maxzoom: 10,
        paint: { "circle-radius": 9, "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#00b8d4", "circle-stroke-width": 3 } });

      setBasemap();
      applyFilter();
      paint();
      legend();
      pushState();
      hover();
      $("loading").hidden = true;
      if (S.pendingGlacier) {
        var f = GL.features.find(function (x) { return x.properties.id === S.pendingGlacier; });
        if (f) select(f.properties.i, true);
      }
    });
  }

  function setBasemap() {
    if (!map || !map.getLayer("sat")) return;
    var sat = S.basemap === "satellite";
    map.setLayoutProperty("sat", "visibility", sat ? "visible" : "none");
    map.setLayoutProperty("light", "visibility", sat ? "none" : "visible");
    map.setLayoutProperty("hillshade", "visibility", S.basemap === "terrain" ? "visible" : "none");
  }
  function set3D(on) {
    if (on) {
      map.setTerrain({ source: "dem3d", exaggeration: 1.4 });
      if (map.getPitch() < 30) map.easeTo({ pitch: 62, duration: 900 });
    } else {
      map.setTerrain(null);
      map.easeTo({ pitch: 0, bearing: 0, duration: 700 });
    }
  }

  function colorExpr() {
    var m = S.mode, suf = S.scen.slice(3);
    if (m === "left") {
      var ramp = ["interpolate", ["linear"], ["feature-state", "v"]];
      LEFT_STOPS.forEach(function (s) { ramp.push(s[0], s[1]); });
      return ["case", ["==", ["typeof", ["feature-state", "v"]], "number"], ramp, NODATA];
    }
    if (m === "gone") {
      var g = ["get", "g" + suf];
      return ["case", ["!", ["has", "g" + suf]], NODATA,
              ["==", g, 0], "#2c7fb8",
              ["<=", g, S.year], "#3b0f0f",
              ["interpolate", ["linear"], g, 2020, "#d73027", 2050, "#fc8d59", 2075, "#fee090", 2100, "#ffffbf"]];
    }
    if (m === "size") {
      var e = ["match", ["get", "sc"]];
      SIZE_COL.forEach(function (c, k) { e.push(k, c); });
      e.push(NODATA);
      return e;
    }
    if (m === "zmed") {
      return ["interpolate", ["linear"], ["get", "zm"], 4600, "#440154", 5000, "#3b528b", 5400, "#21918c", 5800, "#5ec962", 6300, "#fde725"];
    }
    if (m === "aspect") {
      return ["step", ["%", ["+", ["get", "as"], 22.5], 360], ASP_COL_CYC[0], 45, ASP_COL_CYC[1], 90, ASP_COL_CYC[2], 135, ASP_COL_CYC[3],
              180, ASP_COL_CYC[4], 225, ASP_COL_CYC[5], 270, ASP_COL_CYC[6], 315, ASP_COL_CYC[7]];
    }
    if (m === "slope") {
      return ["interpolate", ["linear"], ["get", "sl"], 5, "#ffffcc", 15, "#a1dab4", 25, "#41b6c4", 35, "#225ea8", 45, "#081d58"];
    }
    if (m === "basin") {
      var b = ["match", ["get", "b"]];
      BASIN_COL.forEach(function (c, k) { b.push(k, c); });
      b.push(NODATA);
      return b;
    }
    return NODATA;
  }
  function paint() {
    if (!map || !map.getLayer("gl-fill")) return;
    var e = colorExpr();
    map.setPaintProperty("gl-fill", "fill-color", e);
    map.setPaintProperty("gl-pt", "circle-color", e);
  }
  var lastPushed = null;
  function pushState() {
    if (!map || !map.getSource("gl") || S.mode !== "left") return;
    var key = S.scen + Math.round(S.year * 4);
    if (key === lastPushed) return;
    lastPushed = key;
    for (var i = 0; i < leftNow.length; i++) {
      var v = leftNow[i];
      var st = { v: isNaN(v) ? null : v };
      map.setFeatureState({ source: "gl", id: i }, st);
      map.setFeatureState({ source: "pt", id: i }, st);
    }
  }
  function applyFilter() {
    if (!map || !map.getLayer("gl-fill")) return;
    var f = ["all"];
    if (!S.tb) f.push(["==", ["get", "tb"], 0]);
    if (S.basin !== "all") f.push(["==", ["get", "b"], BASINS.indexOf(S.basin)]);
    if (S.size !== "all") f.push(["==", ["get", "sc"], S.size]);
    map.setFilter("gl-fill", f);
    map.setFilter("gl-pt", f);
    map.setFilter("gl-line", f.concat([["==", ["get", "tb"], 0]]));
    map.setFilter("gl-line-tb", f.concat([["==", ["get", "tb"], 1]]));
    map.setPaintProperty("basin-fill", "fill-opacity", ["case", ["==", ["get", "basin"], S.basin], 0.10, 0.0]);
  }
  function onFilter() {
    applyFilter();
    syncChips();
    renderAll();
    writeHash();
    if (S.basin !== "all" && map) {
      var fs = filtered();
      if (fs.length) {
        var xs = fs.map(function (f) { return f.properties.cx; }), ys = fs.map(function (f) { return f.properties.cy; });
        map.fitBounds([[d3.min(xs) - 0.1, d3.min(ys) - 0.1], [d3.max(xs) + 0.1, d3.max(ys) + 0.1]],
                      { padding: { top: 40, bottom: 140, left: 270, right: 40 }, duration: 900, maxZoom: 9.5 });
      }
    }
  }

  function legend() {
    var L = $("legend"), m = S.mode, h = "";
    function ramp(stops, lo, hi, cap) {
      var g = stops.map(function (s) { return s[1] + " " + s[0] + "%"; }).join(",");
      return "<div class='ramp' style='background:linear-gradient(90deg," + g + ")'></div><div class='ramp-l'><span>" + lo + "</span><span>" + hi + "</span></div>" + (cap ? "<div class='cap'>" + cap + "</div>" : "");
    }
    if (m === "left") {
      h = ramp(LEFT_STOPS.map(function (s) { return [s[0], s[1]]; }), "gone", "100% of 2000 area",
               "Median of climate models, " + LAB[S.scen] + ". Grey: no projection (glacier not in RGI 6).");
    } else if (m === "gone") {
      h = "<div class='row'><i style='background:#2c7fb8'></i>Still present in 2100</div>" +
          ramp([[0, "#d73027"], [33, "#fc8d59"], [66, "#fee090"], [100, "#ffffbf"]], "2020", "2100", "") +
          "<div class='row'><i style='background:#3b0f0f'></i>Already gone by the selected year</div>" +
          "<div class='cap'>First year with under 1% of the 2000 area left (median, " + LAB[S.scen] + ").</div>";
    } else if (m === "size") {
      h = SIZE_LABELS.map(function (s, k) { return "<div class='row'><i style='background:" + SIZE_COL[k] + "'></i>" + s + " km²</div>"; }).join("");
    } else if (m === "zmed") {
      h = ramp([[0, "#440154"], [25, "#3b528b"], [50, "#21918c"], [75, "#5ec962"], [100, "#fde725"]], "4,600 m", "6,300 m", "Median glacier elevation");
    } else if (m === "aspect") {
      h = "<div style='display:grid;grid-template-columns:1fr 1fr'>" + SECT.map(function (s, k) { return "<div class='row'><i style='background:" + ASP_COL_CYC[k] + "'></i>" + s + "</div>"; }).join("") + "</div>";
    } else if (m === "slope") {
      h = ramp([[0, "#ffffcc"], [25, "#a1dab4"], [50, "#41b6c4"], [75, "#225ea8"], [100, "#081d58"]], "5°", "45°", "Mean surface slope");
    } else if (m === "basin") {
      h = BASINS.map(function (s, k) { return "<div class='row'><i style='background:" + BASIN_COL[k] + "'></i>" + s + "</div>"; }).join("");
    }
    h += "<div class='cap'>Dashed outline: transboundary glacier. Small zoom: dots sized by area.</div>";
    L.innerHTML = h;
  }

  /* hover tooltip + click */
  function hover() {
    var tip = $("hover-tip"), hov = null;
    function clear() {
      if (hov !== null) {
        map.setFeatureState({ source: "gl", id: hov }, { hover: false });
        map.setFeatureState({ source: "pt", id: hov }, { hover: false });
      }
      hov = null;
      tip.hidden = true;
      map.getCanvas().style.cursor = "";
    }
    function move(e) {
      var f = e.features && e.features[0];
      if (!f) return clear();
      if (hov !== f.id) {
        clear();
        hov = f.id;
        map.setFeatureState({ source: "gl", id: hov }, { hover: true });
        map.setFeatureState({ source: "pt", id: hov }, { hover: true });
      }
      map.getCanvas().style.cursor = "pointer";
      var p = GL.features[f.id].properties, v = leftNow[f.id];
      tip.innerHTML = "<b>" + esc(gname(p)) + "</b> <small>" + p.id.replace("RGI2000-v7.0-G-", "") + "</small><br>" +
        fmtA(p.a) + " km² · " + fmt(p.z0) + "–" + fmt(p.z1) + " m · " + SECT[sector(p.as)] + "<br>" +
        (isNaN(v) ? "<small>No projection</small>" : "<span style='color:" + leftColor(v) + "'>■</span> " + pct(v) + " left in " + Math.round(S.year) + " <small>(" + LAB[S.scen] + ")</small>");
      tip.hidden = false;
      var x = e.point.x + 14, y = e.point.y + 14, W = map.getContainer().clientWidth;
      if (x + 260 > W) x = e.point.x - 270;
      tip.style.left = x + "px";
      tip.style.top = y + "px";
    }
    ["gl-fill", "gl-pt"].forEach(function (l) {
      map.on("mousemove", l, move);
      map.on("mouseleave", l, clear);
      map.on("click", l, function (e) { if (e.features[0]) select(e.features[0].id, false); });
    });
  }

  /* ------------------------------------------------------------------ search */
  function initSearch() {
    var inp = $("search"), ul = $("search-results"), act = -1, items = [];
    function run() {
      var q = inp.value.trim().toLowerCase();
      ul.innerHTML = "";
      act = -1;
      if (q.length < 2) { ul.hidden = true; return; }
      items = nameIndex.filter(function (x) { return x.key.indexOf(q) >= 0; })
        .sort(function (a, b) { return (b.p.n ? 1 : 0) - (a.p.n ? 1 : 0) || b.p.a - a.p.a; }).slice(0, 12);
      items.forEach(function (x, k) {
        var li = el("li", "", "<span>" + esc(gname(x.p)) + "</span><small>" + fmtA(x.p.a) + " km² · " + BASINS[x.p.b] + " · " + x.p.id.replace("RGI2000-v7.0-G-", "") + "</small>");
        li.onmousedown = function (e) { e.preventDefault(); pick(k); };
        ul.appendChild(li);
      });
      if (!items.length) ul.appendChild(el("li", "", "<small>No glacier found</small>"));
      ul.hidden = false;
    }
    function pick(k) {
      if (!items[k]) return;
      ul.hidden = true;
      inp.value = gname(items[k].p);
      inp.blur();
      select(items[k].i, true);
    }
    inp.addEventListener("input", run);
    inp.addEventListener("focus", run);
    inp.addEventListener("blur", function () { setTimeout(function () { ul.hidden = true; }, 120); });
    inp.addEventListener("keydown", function (e) {
      var lis = ul.querySelectorAll("li");
      if (e.key === "ArrowDown") { act = Math.min(lis.length - 1, act + 1); e.preventDefault(); }
      else if (e.key === "ArrowUp") { act = Math.max(0, act - 1); e.preventDefault(); }
      else if (e.key === "Enter") { pick(act < 0 ? 0 : act); return; }
      else if (e.key === "Escape") { ul.hidden = true; inp.blur(); return; }
      lis.forEach(function (li, k) { li.classList.toggle("active", k === act); });
    });
  }

  /* ------------------------------------------------------------------ sidebar charts */
  function renderAll() {
    syncChips();
    drawHeadline();
    drawProj();
    drawBasin();
    drawHyps();
    drawSize();
    drawAspect();
    drawTimeStat();
  }

  function scopeText() {
    var t = S.basin === "all" ? "All of Nepal" : S.basin + " basin";
    if (S.size !== "all") t += " · glaciers " + SIZE_LABELS[S.size] + " km²";
    return t;
  }

  function drawHeadline() {
    var fs = filtered().filter(function (f) { return !f.properties.tb; });
    var n = fs.length, A = d3.sum(fs, function (f) { return f.properties.a; });
    var g = SUM.groups[groupKey()];
    var h = "<div class='hl-scope'>" + scopeText() + " · centre point in Nepal</div><div class='hl-grid'>";
    h += "<div class='kpi'><b>" + fmt(n) + "</b><span>glaciers</span></div>";
    h += "<div class='kpi'><b>" + fmt(A) + "</b><span>km² of ice (inventory c. 2000)</span></div>";
    var yr = Math.round(S.year);
    if (g && g[S.scen]) {
      var c = g[S.scen], v = curveAt(c.median, S.year);
      h += "<div class='kpi hot'><b>" + pct(v) + "</b><span>area left in " + yr + " (" + LAB[S.scen] + ")</span></div></div>";
      var cnt = curveAt(c.count, S.year), lo = curveAt(c.p10, S.year), hi = curveAt(c.p90, S.year);
      var half = null;
      for (var i = 0; i < c.median.length; i++) if (c.median[i] !== null && c.median[i] < 50) { half = Y0 + i; break; }
      h += "<p class='hl-sent'>Under <strong style='color:" + COL[S.scen] + "'>" + LAB[S.scen] + "</strong> (" + LONG[S.scen] + "), about <strong>" +
        fmt(A * v / 100) + " km²</strong> of ice remains in " + yr + " (model range " + pct(lo) + "–" + pct(hi) + "), and <strong>" +
        pct(cnt) + "</strong> of the glaciers still exist. " +
        (half ? "Half of the 2000 area is gone by <strong>" + half + "</strong>." : "Less than half of the area is lost by 2100.") + "</p>";
    } else {
      h += "<div class='kpi'><b>–</b><span>no projection for this group</span></div></div>";
    }
    $("headline").innerHTML = h;
  }

  function drawTimeStat() {
    var g = SUM.groups[groupKey()];
    if (!g || !g[S.scen]) { $("tb-stat").innerHTML = "<b>–</b>no projection"; return; }
    var v = curveAt(g[S.scen].median, S.year);
    $("tb-stat").innerHTML = "<b><i class='sw' style='background:" + leftColor(v) + "'></i>" + pct(v) + "</b>of the 2000 ice area left · " + scopeText();
  }

  /* projection chart */
  var proj = null;
  function drawProj() {
    var root = $("chart-proj");
    root.innerHTML = "";
    var g = SUM.groups[groupKey()];
    $("proj-title").textContent = S.metric === "area" ? "Projected glacier area" : "Glaciers still present";
    if (!g || !g.ssp245) { root.innerHTML = "<p class='note'>No projection for this group.</p>"; proj = null; return; }
    var W = 380, H = 210, m = { l: 34, r: 8, t: 8, b: 22 };
    var svg = d3.select(root).append("svg").attr("viewBox", "0 0 " + W + " " + H);
    var x = d3.scaleLinear([Y0, Y1], [m.l, W - m.r]), y = d3.scaleLinear([0, 100], [H - m.b, m.t]);
    svg.append("g").attr("class", "grid").attr("transform", "translate(" + m.l + ",0)")
      .call(d3.axisLeft(y).ticks(5).tickSize(-(W - m.l - m.r)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", "translate(0," + (H - m.b) + ")").call(d3.axisBottom(x).ticks(5).tickFormat(d3.format("d")));
    svg.append("g").attr("class", "axis").attr("transform", "translate(" + m.l + ",0)").call(d3.axisLeft(y).ticks(5).tickFormat(function (d) { return d + "%"; }));
    var key = S.metric === "area" ? "median" : "count";
    var line = d3.line().defined(function (d) { return d !== null; }).x(function (d, i) { return x(Y0 + i); }).y(function (d) { return y(d); });
    if (S.metric === "area") {
      var c = g[S.scen];
      var area = d3.area().x(function (d, i) { return x(Y0 + i); }).y0(function (d, i) { return y(c.p10[i]); }).y1(function (d, i) { return y(c.p90[i]); });
      svg.append("path").datum(c.median).attr("d", area).attr("fill", COL[S.scen]).attr("opacity", 0.18);
    }
    SSPS.forEach(function (s) {
      if (!g[s]) return;
      svg.append("path").datum(g[s][key]).attr("d", line).attr("fill", "none").attr("stroke", COL[s])
        .attr("stroke-width", s === S.scen ? 2.8 : 1.3).attr("opacity", s === S.scen ? 1 : 0.55)
        .style("cursor", "pointer").on("click", function () { S.scen = s; onTime(); drawProj(); });
    });
    var mk = svg.append("g");
    mk.append("line").attr("class", "mk-l").attr("y1", m.t).attr("y2", H - m.b).attr("stroke", "#1d2733").attr("stroke-width", 1);
    mk.append("circle").attr("class", "mk-c").attr("r", 4.5).attr("fill", COL[S.scen]).attr("stroke", "#fff").attr("stroke-width", 1.5);
    mk.append("text").attr("class", "mk-t").attr("font-size", 11).attr("font-weight", 700).attr("fill", "#1d2733");
    var hl = svg.append("line").attr("y1", m.t).attr("y2", H - m.b).attr("stroke", "#888").attr("stroke-dasharray", "3 3").attr("visibility", "hidden");
    var tt = svg.append("text").attr("x", W - m.r - 2).attr("y", m.t + 10).attr("text-anchor", "end").attr("font-size", 10.5);
    svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", W - m.l - m.r).attr("height", H - m.t - m.b).attr("fill", "transparent")
      .style("cursor", "crosshair")
      .on("mousemove", function (ev) {
        var yr = Math.round(x.invert(d3.pointer(ev)[0]));
        hl.attr("x1", x(yr)).attr("x2", x(yr)).attr("visibility", "visible");
        tt.text(yr + ": " + SSPS.map(function (s) { return LAB[s].replace("SSP", "") + " " + pct(g[s][key][yr - Y0]); }).join("  "));
      })
      .on("mouseleave", function () { hl.attr("visibility", "hidden"); tt.text(""); })
      .on("click", function (ev) { stop(); S.year = Math.round(x.invert(d3.pointer(ev)[0])); onTime(); });
    proj = { x: x, y: y, g: g, key: key, mk: mk, H: H, m: m };
    drawProjMarker();
    var ms = SUM.models;
    $("proj-note").innerHTML = (S.metric === "area"
      ? "Share of the 2000 area left: median of " + ms.ssp245.length + " climate models (" + ms.ssp119.length + " for SSP1-1.9); band: 10th–90th percentile for " + LAB[S.scen] + ". Glaciers are summed model by model."
      : "Share of glaciers with at least 1% of their 2000 area left (median of models).") +
      " Covers " + pct(100 * g.area_matched / g.area) + " of the area (" + fmt(g.n_matched) + " of " + fmt(g.n) + " glaciers have a projection). Click the chart to set the year.";
  }
  function drawProjMarker() {
    if (!proj) return;
    var c = proj.g[S.scen];
    if (!c) return;
    var v = curveAt(c[proj.key], S.year), X = proj.x(S.year), Yv = proj.y(v);
    proj.mk.select(".mk-l").attr("x1", X).attr("x2", X);
    proj.mk.select(".mk-c").attr("cx", X).attr("cy", Yv).attr("fill", COL[S.scen]);
    proj.mk.select(".mk-t").attr("x", X + (S.year > 2080 ? -6 : 6)).attr("y", Yv - 8).attr("text-anchor", S.year > 2080 ? "end" : "start").text(pct(v));
  }

  /* basin bars */
  function drawBasin() {
    var root = $("chart-basin");
    root.innerHTML = "";
    var sz = S.size === "all" ? "all" : SIZE_LABELS[S.size];
    var rows = BASINS.slice(0, 4).map(function (b, k) {
      var g = SUM.groups[b + "|" + sz], c = g && g[S.scen];
      return { b: b, k: k, n: g ? g.n : 0, area: g ? g.area : 0,
               v: c ? curveAt(c.median, S.year) : null, lo: c ? curveAt(c.p10, S.year) : null, hi: c ? curveAt(c.p90, S.year) : null };
    });
    var W = 380, rowH = 30, H = rows.length * rowH + 22, m = { l: 74, r: 46, t: 4 };
    var svg = d3.select(root).append("svg").attr("viewBox", "0 0 " + W + " " + H);
    var x = d3.scaleLinear([0, 100], [m.l, W - m.r]);
    svg.append("g").attr("class", "grid").attr("transform", "translate(0," + (H - 18) + ")").call(d3.axisBottom(x).ticks(5).tickSize(-(H - 22)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", "translate(0," + (H - 18) + ")").call(d3.axisBottom(x).ticks(5).tickFormat(function (d) { return d + "%"; }));
    var gs = svg.selectAll("g.r").data(rows).join("g").attr("class", "r").attr("transform", function (d, i) { return "translate(0," + (m.t + i * rowH) + ")"; })
      .style("cursor", "pointer").on("click", function (ev, d) { S.basin = S.basin === d.b ? "all" : d.b; onFilter(); });
    gs.append("rect").attr("x", 0).attr("y", 0).attr("width", W).attr("height", rowH - 2).attr("fill", function (d) { return S.basin === d.b ? "#e6eff8" : "transparent"; }).attr("rx", 4);
    gs.append("text").attr("x", 6).attr("y", 12).attr("font-weight", 600).attr("fill", function (d) { return BASIN_COL[d.k]; }).style("fill", function (d) { return BASIN_COL[d.k]; }).text(function (d) { return d.b; });
    gs.append("text").attr("x", 6).attr("y", 24).attr("font-size", 9.5).text(function (d) { return fmt(d.area) + " km²"; });
    gs.append("rect").attr("x", m.l).attr("y", 7).attr("height", 13).attr("rx", 2)
      .attr("width", function (d) { return d.v === null ? 0 : x(d.v) - m.l; }).attr("fill", function (d) { return leftColor(d.v); }).attr("stroke", "#0002");
    gs.append("line").attr("y1", 13.5).attr("y2", 13.5).attr("x1", function (d) { return d.lo === null ? 0 : x(d.lo); }).attr("x2", function (d) { return d.hi === null ? 0 : x(d.hi); }).attr("stroke", "#1d2733").attr("stroke-width", 1.2);
    gs.append("text").attr("x", function (d) { return x(Math.max(d.v || 0, d.hi || 0)) + 5; }).attr("y", 17.5).attr("font-weight", 600)
      .text(function (d) { return d.v === null ? "–" : pct(d.v); });
  }

  /* hypsometry: 2000 vs projected (loss from the bottom of each glacier) */
  function drawHyps() {
    var root = $("chart-hyps");
    var fs = filtered();
    var bins = {}, binsNow = {};
    var g = SUM.groups[groupKey()], grp = g && g[S.scen] ? curveAt(g[S.scen].median, S.year) / 100 : 1;
    fs.forEach(function (f) {
      var p = f.properties, h = HY[p.id];
      if (!h) return;
      var start = h[0], tot = 0, k;
      for (k = 1; k < h.length; k++) tot += h[k];
      if (!tot) return;
      var frac = isNaN(leftNow[p.i]) ? grp : leftNow[p.i] / 100;
      var remove = (1 - Math.min(1, frac)) * tot;             /* per-mille to strip from the bottom */
      for (k = 1; k < h.length; k++) {
        var z = Math.floor((start - 25 + (k - 1) * 50) / 100) * 100;
        var a = h[k] / 1000 * p.a;
        bins[z] = (bins[z] || 0) + a;
        var take = Math.min(h[k], remove);
        remove -= take;
        binsNow[z] = (binsNow[z] || 0) + (h[k] - take) / 1000 * p.a;
      }
    });
    var zs = Object.keys(bins).map(Number).sort(d3.ascending);
    root.innerHTML = "";
    if (!zs.length) return;
    var data = d3.range(Math.max(3500, zs[0]), Math.min(8000, zs[zs.length - 1]) + 100, 100).map(function (z) { return { z: z, a: bins[z] || 0, b: binsNow[z] || 0 }; });
    var W = 380, H = 230, m = { l: 40, r: 10, t: 6, b: 26 };
    var svg = d3.select(root).append("svg").attr("viewBox", "0 0 " + W + " " + H);
    var y = d3.scaleLinear([data[0].z, data[data.length - 1].z + 100], [H - m.b, m.t]);
    var x = d3.scaleLinear([0, d3.max(data, function (d) { return d.a; }) * 1.05], [m.l, W - m.r]);
    svg.append("g").attr("class", "grid").attr("transform", "translate(0," + (H - m.b) + ")").call(d3.axisBottom(x).ticks(4).tickSize(-(H - m.t - m.b)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", "translate(0," + (H - m.b) + ")").call(d3.axisBottom(x).ticks(4));
    svg.append("g").attr("class", "axis").attr("transform", "translate(" + m.l + ",0)").call(d3.axisLeft(y).ticks(6).tickFormat(function (d) { return d3.format(",")(d); }));
    svg.append("text").attr("x", W - m.r).attr("y", m.t + 8).attr("text-anchor", "end").text("km² per 100 m band");
    var bh = Math.abs(y(0) - y(100)) - 0.6;
    svg.selectAll("rect.n").data(data).join("rect").attr("class", "n").attr("x", m.l).attr("y", function (d) { return y(d.z + 100) + 0.3; })
      .attr("height", bh).attr("width", function (d) { return x(d.b) - m.l; }).attr("fill", function (d) { return d.a ? leftColor(100 * d.b / d.a) : "#ccc"; });
    var step = [];
    data.forEach(function (d) { step.push([x(d.a), y(d.z)], [x(d.a), y(d.z + 100)]); });
    svg.append("path").attr("d", d3.line()([[m.l, y(data[0].z)]].concat(step).concat([[m.l, y(data[data.length - 1].z + 100)]])))
      .attr("fill", "none").attr("stroke", "#1d2733").attr("stroke-width", 1.1);
    /* area-weighted medians */
    function med(key) {
      var tot = d3.sum(data, function (d) { return d[key]; }), c = 0;
      for (var i = 0; i < data.length; i++) { c += data[i][key]; if (c >= tot / 2) return data[i].z + 100 * (1 - (c - tot / 2) / (data[i][key] || 1)); }
      return null;
    }
    var m0 = med("a"), m1 = med("b");
    [[m0, "#1d2733", "2000 median " + fmt(m0) + " m"], [m1, COL[S.scen], Math.round(S.year) + " median " + fmt(m1) + " m"]].forEach(function (r, k) {
      if (!r[0]) return;
      svg.append("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y(r[0])).attr("y2", y(r[0])).attr("stroke", r[1]).attr("stroke-dasharray", "4 3");
      svg.append("text").attr("x", W - m.r).attr("y", y(r[0]) + (k ? 12 : -4)).attr("text-anchor", "end").style("fill", r[1]).attr("font-weight", 600).text(r[2]);
    });
  }

  function drawSize() {
    var root = $("chart-size");
    root.innerHTML = "";
    var fs = GL.features.filter(function (f) {
      var p = f.properties;
      return (S.tb || !p.tb) && (S.basin === "all" || BASINS[p.b] === S.basin);
    });
    var rows = SIZE_LABELS.map(function (s, k) {
      var sub = fs.filter(function (f) { return f.properties.sc === k; });
      return { k: k, s: s, n: sub.length, a: d3.sum(sub, function (f) { return f.properties.a; }) };
    });
    var key = S.sizeMetric, tot = d3.sum(rows, function (r) { return r[key]; }) || 1;
    var W = 380, H = 170, m = { l: 34, r: 6, t: 16, b: 30 };
    var svg = d3.select(root).append("svg").attr("viewBox", "0 0 " + W + " " + H);
    var x = d3.scaleBand(SIZE_LABELS, [m.l, W - m.r]).padding(0.18);
    var y = d3.scaleLinear([0, d3.max(rows, function (r) { return r[key]; }) * 1.1 || 1], [H - m.b, m.t]);
    svg.append("g").attr("class", "axis").attr("transform", "translate(0," + (H - m.b) + ")").call(d3.axisBottom(x));
    svg.append("g").attr("class", "axis").attr("transform", "translate(" + m.l + ",0)").call(d3.axisLeft(y).ticks(4, "~s"));
    svg.append("text").attr("x", W - m.r).attr("y", H - 2).attr("text-anchor", "end").text("size class (km²) · click to filter");
    var b = svg.selectAll("g.b").data(rows).join("g").attr("class", "b").style("cursor", "pointer")
      .on("click", function (ev, d) { S.size = S.size === d.k ? "all" : d.k; onFilter(); });
    b.append("rect").attr("x", function (d) { return x(d.s); }).attr("width", x.bandwidth()).attr("y", function (d) { return y(d[key]); })
      .attr("height", function (d) { return y(0) - y(d[key]); }).attr("fill", function (d) { return SIZE_COL[d.k]; })
      .attr("opacity", function (d) { return S.size === "all" || S.size === d.k ? 1 : 0.3; }).attr("rx", 2);
    b.append("text").attr("x", function (d) { return x(d.s) + x.bandwidth() / 2; }).attr("y", function (d) { return y(d[key]) - 3; }).attr("text-anchor", "middle")
      .text(function (d) { return Math.round(100 * d[key] / tot) + "%"; });
  }

  function drawAspect() {
    var root = $("chart-aspect");
    root.innerHTML = "";
    var fs = filtered(), key = S.aspMetric;
    var v = [0, 0, 0, 0, 0, 0, 0, 0];
    fs.forEach(function (f) { v[sector(f.properties.as)] += key === "n" ? 1 : f.properties.a; });
    var tot = d3.sum(v) || 1, sh = v.map(function (x) { return 100 * x / tot; });
    var W = 380, H = 220, cx = W / 2, cy = H / 2 + 2, R = 92;
    var mx = Math.max(20, d3.max(sh) * 1.08);
    var r = d3.scaleSqrt([0, mx], [0, R]);
    var svg = d3.select(root).append("svg").attr("viewBox", "0 0 " + W + " " + H);
    [5, 10, 15, 20, 25].filter(function (t) { return t < mx; }).forEach(function (t) {
      svg.append("circle").attr("cx", cx).attr("cy", cy).attr("r", r(t)).attr("fill", "none").attr("stroke", "#e6eaf0");
      svg.append("text").attr("x", cx + 2).attr("y", cy - r(t) - 1).attr("font-size", 9).text(t + "%");
    });
    var arc = d3.arc().innerRadius(0);
    sh.forEach(function (s, k) {
      var a0 = (k * 45 - 22.5) * Math.PI / 180, a1 = (k * 45 + 22.5) * Math.PI / 180;
      svg.append("path").attr("transform", "translate(" + cx + "," + cy + ")")
        .attr("d", arc({ outerRadius: r(s), startAngle: a0 + 0.02, endAngle: a1 - 0.02 }))
        .attr("fill", ASP_COL_CYC[k]).attr("opacity", 0.85).append("title").text(SECT[k] + ": " + s.toFixed(1) + "%");
      var la = k * 45 * Math.PI / 180;
      svg.append("text").attr("x", cx + Math.sin(la) * (R + 14)).attr("y", cy - Math.cos(la) * (R + 14) + 4).attr("text-anchor", "middle").attr("font-weight", 600).text(SECT[k]);
    });
    svg.append("circle").attr("cx", cx).attr("cy", cy).attr("r", r(12.5)).attr("fill", "none").attr("stroke", "#1d2733").attr("stroke-dasharray", "3 3");
    /* mean direction */
    var sx = 0, sy = 0, sw = 0;
    fs.forEach(function (f) { var w = key === "n" ? 1 : f.properties.a, a = f.properties.as * Math.PI / 180; sx += w * Math.sin(a); sy += w * Math.cos(a); sw += w; });
    if (sw) {
      var mean = (Math.atan2(sx, sy) * 180 / Math.PI + 360) % 360, Rl = Math.hypot(sx, sy) / sw;
      svg.append("text").attr("x", 6).attr("y", H - 6).attr("font-size", 10.5).text("Mean direction " + Math.round(mean) + "°, concentration R = " + Rl.toFixed(2) + " (n = " + fmt(fs.length) + ")");
    }
  }

  /* ------------------------------------------------------------------ selection + drawer */
  var cur = null;   /* {i, p, rec, shape} */
  function select(i, fly) {
    if (i === null || i === undefined) {
      S.sel = null; cur = null;
      $("drawer").hidden = true;
      $("mapwrap").classList.remove("drawer-open");
      if (map && map.getLayer("gl-sel")) { map.setFilter("gl-sel", ["==", ["id"], -1]); map.setFilter("pt-sel", ["==", ["id"], -1]); }
      writeHash();
      return;
    }
    S.sel = i;
    var f = GL.features[i], p = f.properties;
    map.setFilter("gl-sel", ["==", ["id"], i]);
    map.setFilter("pt-sel", ["==", ["id"], i]);
    if (fly) zoomTo(f, false);
    cur = { i: i, p: p, rec: undefined, shape: prepareShape(f.geometry, p) };
    $("drawer").hidden = false;
    $("mapwrap").classList.add("drawer-open");
    renderDrawer();
    writeHash();
    fetch(DATA + "g/" + p.id + ".json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (rec) { if (cur && cur.i === i) { cur.rec = rec; renderDrawer(); } });
  }
  function bbox(geom) {
    var b = [180, 90, -180, -90];
    (geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates).forEach(function (poly) {
      poly.forEach(function (ring) { ring.forEach(function (c) { b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[0]); b[3] = Math.max(b[3], c[1]); }); });
    });
    return b;
  }
  function zoomTo(f, threeD) {
    var b = bbox(f.geometry), p = f.properties;
    var padR = window.innerWidth > 900 ? 470 : 40;
    if (threeD) {
      if (!$("chk-3d").checked) { $("chk-3d").checked = true; map.setTerrain({ source: "dem3d", exaggeration: 1.4 }); }
      /* look up-glacier: camera on the terminus side, facing the centre */
      var dx = (p.cx - p.lx) * Math.cos(p.cy * Math.PI / 180), dy = p.cy - p.ly;
      var bearing = Math.atan2(dx, dy) * 180 / Math.PI;
      var span = Math.max(b[2] - b[0], b[3] - b[1]);
      var z = Math.max(10.5, Math.min(15, Math.log2(360 / span) - 1.2));
      map.flyTo({ center: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], zoom: z, pitch: 68, bearing: bearing, duration: 2200,
                  padding: { right: padR, bottom: 120, left: 0, top: 0 } });
    } else {
      map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: { top: 60, bottom: 150, left: 280, right: padR }, maxZoom: 14, duration: 1400 });
    }
  }

  function renderDrawer() {
    var p = cur.p, rec = cur.rec, body = $("drawer-body");
    var q = ["good", "partial", "weak", "none"][p.q];
    var h = "<div class='d-name'>" + esc(gname(p)) + "</div><div class='d-id'>" + p.id + "</div><div class='d-tags'>" +
      "<span class='tag' style='color:" + BASIN_COL[p.b] + "'>" + BASINS[p.b] + " basin</span>" +
      "<span class='tag'>" + SIZE_LABELS[p.sc] + " km² class</span>" +
      "<span class='tag'>outline " + p.yr + "</span>" +
      (p.tb ? "<span class='tag warn'>transboundary</span>" : "") + "</div>";
    h += "<div class='d-grid'>" +
      "<div><b>" + fmtA(p.a) + "</b><span>area, km²</span></div>" +
      "<div><b>" + fmt(p.zm) + "</b><span>median elev., m</span></div>" +
      "<div><b>" + fmt(p.z0) + "–" + fmt(p.z1) + "</b><span>elevation range, m</span></div>" +
      "<div><b>" + SECT[sector(p.as)] + " " + p.as + "°</b><span>aspect</span></div>" +
      "<div><b>" + p.sl + "°</b><span>mean slope</span></div>" +
      "<div><b>" + fmt(p.l / 1000, 1) + "</b><span>max length, km</span></div></div>";
    h += "<div class='d-btns'><button class='btn' id='d-zoom'>Zoom to glacier</button><button class='btn' id='d-3d'>Fly to 3D view</button></div>";
    if (rec === undefined) {
      h += "<p class='note'>Loading projection…</p>";
    } else if (rec === null) {
      h += "<div class='d-warn'>No projection for this glacier. The projections were run on the older RGI 6.0 inventory, and this outline does not overlap any RGI 6.0 glacier (often a small glacier mapped only in RGI 7.0).</div>";
    } else {
      h += "<div class='d-h'>Projected area <span class='seg' id='d-band'><button data-v='1' class='on'>Range</button><button data-v='0'>Lines</button></span></div><div id='d-chart' class='chart'></div>";
      h += "<div class='d-scen' id='d-scen'></div>";
      if (q !== "good") h += "<div class='d-warn'>" + (q === "partial" ? "Partial" : "Weak") + " match: the RGI 6.0 glaciers behind this projection cover about " + Math.round(rec.match.coverage * 100) + "% of this outline. Treat the curves as indicative.</div>";
      h += "<div class='d-h'>Retreat (schematic)</div><div class='gv'><canvas id='d-canvas' width='800' height='520'></canvas><div class='gv-read' id='d-read'></div></div>" +
        "<p class='note'>The model gives how much ice is left, not where. The ice is drawn retreating from the terminus (orange dot); the dashed line is the outline in the inventory. Use the time bar to animate.</p>";
    }
    h += "<div class='d-h'>Area by elevation</div><div id='d-hyps' class='chart'></div>";
    h += "<p class='note'>Projections: Rounce et al. (2023), PyGEM-OGGM, glacier-by-glacier, forced by CMIP6 (SSP) and CMIP5 (RCP) climate models. Single-glacier projections are far less certain than regional totals.</p>";
    body.innerHTML = h;
    $("d-zoom").onclick = function () { zoomTo(GL.features[cur.i], false); };
    $("d-3d").onclick = function () { zoomTo(GL.features[cur.i], true); };
    if (rec) {
      cur.band = cur.band === undefined ? true : cur.band;
      seg("d-band", function (v) { cur.band = v === "1"; drawDrawerChart(); });
      drawDrawerChart();
      drawDrawerTable();
    }
    drawerTime();
  }
  function drawDrawerTable() {
    var rec = cur.rec, h = "<div class='r' style='color:#7a8796;font-size:11px'><span class='nm'></span><span>2050</span><span class='v'>2100 (range) · gone by</span></div>";
    SSPS.concat(RCPS).forEach(function (s) {
      if (!rec[s]) return;
      var m = rec[s].median, gone = null;
      for (var i = 0; i < m.length; i++) if (m[i] !== null && m[i] < 1) { gone = Y0 + i; break; }
      h += "<div class='r'" + (RCPS.indexOf(s) >= 0 ? " style='opacity:.75'" : "") + "><i style='background:" + COL[s] + "'></i><span class='nm'>" + LAB[s] + "</span><span>" + pct(m[50]) +
        "</span><span class='v'>" + pct(m[100]) + " (" + pct(rec[s].p10[100]) + "–" + pct(rec[s].p90[100]) + ") · " + (gone ? "<b>" + gone + "</b>" : "—") + "</span></div>";
    });
    $("d-scen").innerHTML = h;
  }
  var dchart = null;
  function drawDrawerChart() {
    var rec = cur.rec, root = $("d-chart");
    if (!root) return;
    root.innerHTML = "";
    var W = 400, H = 220, m = { l: 36, r: 8, t: 8, b: 22 };
    var ymax = 100;
    SSPS.forEach(function (s) { if (rec[s] && cur.band) rec[s].p90.forEach(function (v) { if (v > ymax) ymax = v; }); });
    var svg = d3.select(root).append("svg").attr("viewBox", "0 0 " + W + " " + H);
    var x = d3.scaleLinear([Y0, Y1], [m.l, W - m.r]), y = d3.scaleLinear([0, Math.ceil(ymax / 10) * 10], [H - m.b, m.t]);
    svg.append("g").attr("class", "grid").attr("transform", "translate(" + m.l + ",0)").call(d3.axisLeft(y).ticks(5).tickSize(-(W - m.l - m.r)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", "translate(0," + (H - m.b) + ")").call(d3.axisBottom(x).ticks(5).tickFormat(d3.format("d")));
    svg.append("g").attr("class", "axis").attr("transform", "translate(" + m.l + ",0)").call(d3.axisLeft(y).ticks(5).tickFormat(function (d) { return d + "%"; }));
    var line = d3.line().defined(function (d) { return d !== null; }).x(function (d, i) { return x(Y0 + i); }).y(function (d) { return y(d); });
    if (cur.band && rec[S.scen]) {
      var c = rec[S.scen];
      svg.append("path").datum(c.median).attr("fill", COL[S.scen]).attr("opacity", 0.18)
        .attr("d", d3.area().defined(function (d, i) { return c.p10[i] !== null && c.p90[i] !== null; }).x(function (d, i) { return x(Y0 + i); }).y0(function (d, i) { return y(c.p10[i]); }).y1(function (d, i) { return y(c.p90[i]); }));
    }
    SSPS.forEach(function (s) {
      if (!rec[s]) return;
      svg.append("path").datum(rec[s].median).attr("d", line).attr("fill", "none").attr("stroke", COL[s])
        .attr("stroke-width", s === S.scen ? 2.6 : 1.3).attr("opacity", s === S.scen ? 1 : 0.6)
        .style("cursor", "pointer").on("click", function () { S.scen = s; onTime(); drawDrawerChart(); drawProj(); });
    });
    var mk = svg.append("line").attr("y1", m.t).attr("y2", H - m.b).attr("stroke", "#1d2733");
    var dot = svg.append("circle").attr("r", 4.5).attr("stroke", "#fff").attr("stroke-width", 1.5);
    svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", W - m.l - m.r).attr("height", H - m.t - m.b).attr("fill", "transparent").style("cursor", "crosshair")
      .on("click", function (ev) { stop(); S.year = Math.round(x.invert(d3.pointer(ev)[0])); onTime(); });
    dchart = { x: x, y: y, mk: mk, dot: dot };
  }
  function drawerTime() {
    if (!cur) return;
    var rec = cur.rec, v = null;
    if (rec && rec[S.scen]) v = curveAt(rec[S.scen].median, S.year);
    if (dchart && $("d-chart") && rec && rec[S.scen]) {
      dchart.mk.attr("x1", dchart.x(S.year)).attr("x2", dchart.x(S.year));
      dchart.dot.attr("cx", dchart.x(S.year)).attr("cy", dchart.y(v === null ? 0 : v)).attr("fill", COL[S.scen]);
    }
    if ($("d-canvas") && rec) drawRetreat(v === null ? null : v / 100);
    drawDrawerHyps(v === null ? null : v / 100);
  }

  /* per-glacier hypsometry */
  function drawDrawerHyps(frac) {
    var root = $("d-hyps"), p = cur.p, h = HY[p.id];
    if (!root) return;
    root.innerHTML = "";
    if (!h) { root.innerHTML = "<p class='note'>No hypsometry.</p>"; return; }
    var start = h[0], vals = h.slice(1), tot = d3.sum(vals), remove = frac === null ? 0 : (1 - Math.min(1, frac)) * tot;
    var rows = vals.map(function (v, k) {
      var take = Math.min(v, remove); remove -= take;
      return { z: start - 25 + k * 50, a: v / 1000 * p.a, b: (v - take) / 1000 * p.a };
    });
    var W = 400, H = Math.max(110, Math.min(240, rows.length * 9 + 30)), m = { l: 40, r: 10, t: 4, b: 24 };
    var svg = d3.select(root).append("svg").attr("viewBox", "0 0 " + W + " " + H);
    var y = d3.scaleLinear([rows[0].z, rows[rows.length - 1].z + 50], [H - m.b, m.t]);
    var x = d3.scaleLinear([0, d3.max(rows, function (r) { return r.a; }) * 1.05], [m.l, W - m.r]);
    svg.append("g").attr("class", "axis").attr("transform", "translate(0," + (H - m.b) + ")").call(d3.axisBottom(x).ticks(4));
    svg.append("g").attr("class", "axis").attr("transform", "translate(" + m.l + ",0)").call(d3.axisLeft(y).ticks(5).tickFormat(d3.format(",")));
    svg.append("text").attr("x", W - m.r).attr("y", m.t + 8).attr("text-anchor", "end").text("km² per 50 m band");
    var bh = Math.max(0.5, Math.abs(y(0) - y(50)) - 0.5);
    svg.selectAll("rect.a").data(rows).join("rect").attr("x", m.l).attr("y", function (r) { return y(r.z + 50); }).attr("height", bh)
      .attr("width", function (r) { return x(r.a) - m.l; }).attr("fill", "none").attr("stroke", "#9aa6b4").attr("stroke-width", 0.7);
    svg.selectAll("rect.b").data(rows).join("rect").attr("x", m.l).attr("y", function (r) { return y(r.z + 50); }).attr("height", bh)
      .attr("width", function (r) { return Math.max(0, x(r.b) - m.l); }).attr("fill", frac === null ? "#7fa7cf" : leftColor(frac * 100));
    var zm = p.zm;
    svg.append("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y(zm)).attr("y2", y(zm)).attr("stroke", "#1d2733").attr("stroke-dasharray", "4 3");
    svg.append("text").attr("x", W - m.r).attr("y", y(zm) - 3).attr("text-anchor", "end").text("median " + fmt(zm) + " m");
  }

  /* schematic retreat on a canvas */
  function prepareShape(geom, p) {
    var lat0 = p.cy * Math.PI / 180, kx = 111320 * Math.cos(lat0), ky = 110540;
    function P(c) { return [(c[0] - p.cx) * kx, (c[1] - p.cy) * ky]; }
    var polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
    var rings = [], bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    polys.forEach(function (poly) {
      poly.forEach(function (ring) {
        var r = ring.map(P);
        r.forEach(function (q) { bx0 = Math.min(bx0, q[0]); by0 = Math.min(by0, q[1]); bx1 = Math.max(bx1, q[0]); by1 = Math.max(by1, q[1]); });
        rings.push(r);
      });
    });
    var T = P([p.lx, p.ly]);
    /* sample the outline on a grid to rank ice by distance from the terminus */
    var n = 70, dx = (bx1 - bx0) / n, dy = (by1 - by0) / n, dist = [];
    function inside(x, y) {
      var c = false;
      rings.forEach(function (r) {
        for (var i = 0, j = r.length - 1; i < r.length; j = i++) {
          if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
        }
      });
      return c;
    }
    for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
      var x = bx0 + (i + 0.5) * dx, y = by0 + (j + 0.5) * dy;
      if (inside(x, y)) dist.push(Math.hypot(x - T[0], y - T[1]));
    }
    dist.sort(d3.ascending);
    return { rings: rings, T: T, dist: dist, b: [bx0, by0, bx1, by1] };
  }
  function drawRetreat(frac) {
    var cv = $("d-canvas"), sh = cur.shape;
    if (!cv || !sh) return;
    var ctx = cv.getContext("2d"), W = cv.width, H = cv.height, pad = 40;
    var sw = Math.max(1, sh.b[2] - sh.b[0]), shh = Math.max(1, sh.b[3] - sh.b[1]);
    var sc = Math.min((W - 2 * pad) / sw, (H - 2 * pad) / shh), mx = (sh.b[0] + sh.b[2]) / 2, my = (sh.b[1] + sh.b[3]) / 2;
    function P(q) { return [W / 2 + (q[0] - mx) * sc, H / 2 - (q[1] - my) * sc]; }
    function trace() {
      ctx.beginPath();
      sh.rings.forEach(function (r) { r.forEach(function (q, i) { var c = P(q); if (i) ctx.lineTo(c[0], c[1]); else ctx.moveTo(c[0], c[1]); }); ctx.closePath(); });
    }
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#eef3f7"; ctx.fillRect(0, 0, W, H);
    trace(); ctx.fillStyle = "#dfe5ec"; ctx.fill("evenodd");
    ctx.setLineDash([8, 6]); ctx.strokeStyle = "#8794a3"; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
    var f = frac === null ? 1 : Math.min(1, frac);
    if (f > 0.001 && sh.dist.length) {
      var idx = Math.min(sh.dist.length - 1, Math.floor((1 - f) * sh.dist.length));
      var r = f >= 1 ? 0 : sh.dist[idx] * sc, t = P(sh.T);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.moveTo(t[0] + r, t[1]); ctx.arc(t[0], t[1], r, 0, 2 * Math.PI); ctx.clip("evenodd");
      trace(); ctx.fillStyle = "#ffffff"; ctx.fill("evenodd");
      ctx.fillStyle = leftColor(f * 100); ctx.globalAlpha = 0.55; ctx.fill("evenodd"); ctx.globalAlpha = 1;
      ctx.lineWidth = 2.5; ctx.strokeStyle = "#1f4f7f"; ctx.stroke();
      ctx.restore();
    }
    var tp = P(sh.T);
    ctx.beginPath(); ctx.arc(tp[0], tp[1], 7, 0, 2 * Math.PI); ctx.fillStyle = "#f79420"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "#fff"; ctx.stroke();
    /* scale bar + north */
    var nice = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000], met = nice[0];
    nice.forEach(function (q) { if (q * sc <= W * 0.28) met = q; });
    ctx.strokeStyle = "#333"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(20, H - 22); ctx.lineTo(20 + met * sc, H - 22); ctx.stroke();
    ctx.fillStyle = "#333"; ctx.font = "22px system-ui, sans-serif"; ctx.textAlign = "left";
    ctx.fillText(met >= 1000 ? met / 1000 + " km" : met + " m", 20, H - 32);
    ctx.textAlign = "center"; ctx.fillText("N ↑", W - 34, 34);
    ctx.font = "bold 34px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.fillText(Math.round(S.year), 20, 46);
    var rd = $("d-read");
    if (rd) rd.innerHTML = frac === null ? "No result for this scenario." :
      (frac < 0.01 ? "<b>Gone</b> by " + Math.round(S.year) + " under " + LAB[S.scen] + " (less than 1% of the 2000 area left)." :
        "<b>" + fmtA(cur.p.a * frac) + " km²</b> left in " + Math.round(S.year) + " (" + pct(frac * 100) + " of the 2000 area) under " + LAB[S.scen] + ".");
  }
})();
