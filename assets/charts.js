/* charts.js — dependency-free SVG charts used by the simulation.
   line(): rolling multi-series line chart with a threshold band.
   bars(): horizontal bar chart with labels and values.
   arch(): generates the architecture diagram programmatically. */
(function (global) {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";

  function el(name, attrs) {
    var n = document.createElementNS(NS, name);
    if (attrs) for (var k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    return n;
  }

  function clear(svg) { while (svg.firstChild) svg.removeChild(svg.firstChild); }

  function fmtInt(n) { return Math.round(n).toLocaleString("en-US"); }

  /* ------------------------------------------------------------ line chart (sensor temps) */
  function line(svg, opt) {
    clear(svg);
    var W = 900, H = 260;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    var pad = { l: 46, r: 14, t: 14, b: 26 };
    var iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;

    var yMin = opt.yMin, yMax = opt.yMax;
    var series = opt.series || [];
    var n = series.length ? series[0].points.length : 0;

    function X(i) { return pad.l + (n <= 1 ? 0 : (i / (n - 1)) * iw); }
    function Y(v) { return pad.t + ih - ((v - yMin) / (yMax - yMin)) * ih; }

    // gridlines + y labels
    var ticks = 4;
    for (var g = 0; g <= ticks; g++) {
      var v = yMin + ((yMax - yMin) * g) / ticks;
      var y = Y(v);
      svg.appendChild(el("line", { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: "#dde5ef", "stroke-width": 1 }));
      var lab = el("text", { x: pad.l - 8, y: y + 4, "text-anchor": "end", "font-size": 11, fill: "#6b7b8d" });
      lab.textContent = Math.round(v) + "°";
      svg.appendChild(lab);
    }

    // threshold
    if (opt.threshold != null) {
      var ty = Y(opt.threshold);
      svg.appendChild(el("line", {
        x1: pad.l, y1: ty, x2: W - pad.r, y2: ty,
        stroke: "#c0392b", "stroke-width": 1.3, "stroke-dasharray": "6 5", opacity: .75
      }));
      var tl = el("text", { x: W - pad.r, y: ty - 6, "text-anchor": "end", "font-size": 11, fill: "#b03a2e" });
      tl.textContent = "safe limit " + opt.threshold + " °C";
      svg.appendChild(tl);
    }

    // series
    series.forEach(function (s) {
      var d = "";
      s.points.forEach(function (p, i) {
        d += (i ? " L" : "M") + X(i).toFixed(1) + "," + Y(p).toFixed(1);
      });
      svg.appendChild(el("path", { d: d, fill: "none", stroke: s.color, "stroke-width": 2, "stroke-linejoin": "round" }));
      if (n) {
        var last = s.points[n - 1];
        svg.appendChild(el("circle", { cx: X(n - 1), cy: Y(last), r: 3.2, fill: s.color }));
      }
    });

    // x labels
    if (opt.xLabels && opt.xLabels.length) {
      var step = Math.max(1, Math.floor(n / 5));
      for (var i = 0; i < n; i += step) {
        var t = el("text", { x: X(i), y: H - 8, "text-anchor": "middle", "font-size": 10.5, fill: "#7b8899" });
        t.textContent = opt.xLabels[i];
        svg.appendChild(t);
      }
    }
  }

  /* ------------------------------------------------------------ horizontal bar chart (queries) */
  function bars(svg, opt) {
    clear(svg);
    var W = 520, H = 300;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    var items = (opt.items || []).slice();
    if (!items.length) return;

    var max = Math.max.apply(null, items.map(function (i) { return i.value; })) || 1;
    var padL = 132, padR = 74, top = 26, bottom = 14;
    var rowH = (H - top - bottom) / items.length;
    var barH = Math.min(20, rowH * 0.62);

    items.forEach(function (it, i) {
      var y = top + i * rowH + (rowH - barH) / 2;
      var w = Math.max(2, (it.value / max) * (W - padL - padR));

      var lab = el("text", { x: padL - 10, y: y + barH / 2 + 4, "text-anchor": "end", "font-size": 11.5, fill: "#41505f" });
      lab.textContent = it.label;
      svg.appendChild(lab);

      svg.appendChild(el("rect", { x: padL, y: y, width: W - padL - padR, height: barH, rx: 4, fill: "#e9eef6" }));
      svg.appendChild(el("rect", {
        x: padL, y: y, width: w, height: barH, rx: 4,
        fill: i === 0 ? (opt.colorTop || "#12365a") : (opt.color || "#7a9cc6")
      }));

      var val = el("text", { x: padL + w + 8, y: y + barH / 2 + 4, "font-size": 11.5, fill: "#12365a", "font-weight": 650 });
      val.textContent = opt.format ? opt.format(it.value) : it.value;
      svg.appendChild(val);
    });
  }

  /* ------------------------------------------------------------ architecture diagram (programmatic) */
  function arch(svg, opt) {
    clear(svg);
    var state = opt.state || {};
    var W = 1000, H = 330;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);

    var COLORS = {
      bg: "#f5f8fc",
      border: "#c9d7e6",
      borderHot: "#2f6df6",
      borderAlarm: "#c0392b",
      text: "#12365a",
      muted: "#6b7b8d",
      link: "#b9c8d8",
      packet: "#2f6df6",
      packetOk: "#7fe3b4",
      primary: "#eef4fb",
      standby: "#f4f7fb",
      nodeFill: "#fff"
    };

    // Layout constants
    var COLS = [20, 190, 360, 548, 710, 866];
    var NODE_W = [132, 132, 150, 126, 126, 122];
    var NODE_H = [86, 86, 134, 86, 86, 80];
    var ROWS = [120, 120, 96, 250, 120, 88]; // y positions
    var STAGE_LABELS = ["CLIENTS", "OPERATIONAL DATA", "OPERATIONAL DATA", "OPERATIONAL DATA", "INTEGRATION", "DATA WAREHOUSE", "REPORTING"];

    // Draw stage column headers
    var headerY = 62;
    var stages = [
      { x: COLS[0], w: NODE_W[0], label: "CLIENTS" },
      { x: COLS[1], w: NODE_W[1], label: "OPERATIONAL DATA" },
      { x: COLS[2], w: NODE_W[2], label: "OPERATIONAL DATA" },
      { x: COLS[3], w: NODE_W[3], label: "INTEGRATION" },
      { x: COLS[4], w: NODE_W[4], label: "DATA WAREHOUSE" },
      { x: COLS[5], w: NODE_W[5], label: "REPORTING" }
    ];
    stages.forEach(function(s) {
      var cx = s.x + s.w / 2;
      var t = el("text", { x: cx, y: headerY, "text-anchor": "middle", "font-size": 13, "font-weight": 700, fill: COLORS.text });
      t.textContent = s.label;
      svg.appendChild(t);
      // subtle line under header
      svg.appendChild(el("line", { x1: s.x, y1: headerY + 12, x2: s.x + s.w, y2: headerY + 12, stroke: "#d5dee7", "stroke-width": 1.4 }));
    });

    // Node definitions: [colIndex, rowIndex, title, subtitle, dataKey]
    var nodes = [
      [0, 0, "Mobile app", "checkout + catalog", "nApp"],
      [0, 1, "Driver app", "delivery status", null],
      [0, 2, "Van sensors", "4 vans · 1/min", null],
      [1, 0, "Amazon RDS MySQL", "orders · payments · Multi-AZ", "nPrimary"],
      [1, 1, "MongoDB Atlas", "product catalog · JSON", "nDocs"],
      [1, 2, "InfluxDB Cloud", "temperature · 30d retention", "nSeries"],
      [2, 0, "Event queue", "order events", "nQueue"],
      [3, 0, "ETL job", "00:10 PHT · clean & load", "nEtlRuns"],
      [4, 0, "Warehouse", "star schema", "nFact"],
      [5, 0, "BI dashboard", "profit · revenue", "nQueries"]
    ];

    var nodeEls = {};

    // Draw nodes
    nodes.forEach(function(n, i) {
      var col = n[0], row = n[1];
      var x = COLS[col], y = ROWS[row];
      var w = NODE_W[col], h = NODE_H[col];

      var g = el("g", { "class": "node", "data-node": "n" + i, transform: "translate(" + x + "," + y + ")" });

      // Special handling for RDS MySQL (has primary/standby sub-boxes)
      if (i === 3) { // RDS MySQL
        var failing = state.failoverUntil > state.minute;
        g.appendChild(el("rect", { x: 0, y: 0, width: w, height: h, rx: 10, fill: COLORS.nodeFill, stroke: failing ? COLORS.borderAlarm : COLORS.border, "stroke-width": failing ? 2.2 : 1.2 }));
        g.appendChild(el("text", { x: w/2, y: 26, "text-anchor": "middle", "font-size": 12.5, "font-weight": 700, fill: COLORS.text, textContent: n[2] }));
        g.appendChild(el("text", { x: w/2, y: 46, "text-anchor": "middle", "font-size": 10.5, fill: COLORS.muted, textContent: n[3] }));

        // primary box
        var prim = failing ? "primary · down" : "primary · ok";
        g.appendChild(el("rect", { x: 16, y: 60, width: 118, height: 26, rx: 6, fill: COLORS.primary, stroke: COLORS.border, "stroke-width": 1 }));
        g.appendChild(el("text", { x: 75, y: 77, "text-anchor": "middle", "font-size": 10.5, fill: "#2f6df6", "font-variant-numeric": "tabular-nums", id: n[4], textContent: prim }));

        // standby box
        var stand = failing ? "standby · promoted" : "standby · hot";
        g.appendChild(el("rect", { x: 16, y: 94, width: 118, height: 26, rx: 6, fill: COLORS.standby, stroke: COLORS.border, "stroke-width": 1, "stroke-dasharray": "3 3" }));
        g.appendChild(el("text", { x: 75, y: 111, "text-anchor": "middle", "font-size": 10.5, fill: "#6b7b8d", "font-variant-numeric": "tabular-nums", id: "nStandby", textContent: stand }));
      }
      // Special handling for Warehouse (expands to show inner dims)
      else if (i === 8) {
        var wh = 80 + 5 * 42; // tall box spanning
        g.appendChild(el("rect", { x: 0, y: 0, width: w, height: wh, rx: 10, fill: COLORS.bg, stroke: COLORS.border, "stroke-width": 1.2 }));
        g.appendChild(el("text", { x: w/2, y: 28, "text-anchor": "middle", "font-size": 12.5, "font-weight": 700, fill: COLORS.text, textContent: n[2] }));
        g.appendChild(el("text", { x: w/2, y: 48, "text-anchor": "middle", "font-size": 10.5, fill: COLORS.muted, textContent: n[3] }));

        var inner = ["Fact_Sales (grain: one order line)", "Dim_Date", "Dim_Barangay", "Dim_Product", "Dim_Warehouse"];
        var iy = 92;
        inner.forEach(function(name, idx) {
          var fillc = idx === 0 ? "#dce6f1" : "#fff";
          g.appendChild(el("rect", { x: 22, y: iy, width: w - 44, height: 32, rx: 5, fill: fillc, stroke: "#b8c4d0", "stroke-width": 1.5 }));
          g.appendChild(el("text", { x: w/2, y: iy + 17, "text-anchor": "middle", "font-size": 11.5, fill: COLORS.text, textContent: name }));
          iy += 42;
        });
      }
      // Regular nodes
      else {
        g.appendChild(el("rect", { x: 0, y: 0, width: w, height: h, rx: 10, fill: COLORS.nodeFill, stroke: COLORS.border, "stroke-width": 1.2 }));
        g.appendChild(el("text", { x: w/2, y: 30, "text-anchor": "middle", "font-size": 12.5, "font-weight": 700, fill: COLORS.text, textContent: n[2] }));
        g.appendChild(el("text", { x: w/2, y: 50, "text-anchor": "middle", "font-size": 10.5, fill: COLORS.muted, textContent: n[3] }));
        if (n[4]) {
          g.appendChild(el("text", { x: w/2, y: 70, "text-anchor": "middle", "font-size": 10.5, fill: "#2f6df6", "font-variant-numeric": "tabular-nums", id: n[4], textContent: "—" }));
        }
      }

      svg.appendChild(g);
      nodeEls["n" + i] = g;
    });

    // Links (arrows)
    var links = [
      { from: [0,0], to: [1,0] }, // app -> rds
      { from: [0,1], to: [1,0] }, // driver -> rds
      { from: [0,2], to: [1,2], dashed: true }, // sensors -> influx
      { from: [1,0], to: [2,0] }, // rds -> queue
      { from: [2,0], to: [3,0] }, // queue -> etl
      { from: [3,0], to: [4,0] }, // etl -> warehouse
      { from: [4,0], to: [5,0] }  // warehouse -> bi
    ];

    function center(nidx) {
      var n = nodes[nidx];
      var col = n[0], row = n[1];
      var x = COLS[col] + NODE_W[col] / 2;
      var y = ROWS[row] + (nidx === 8 ? (80 + 5 * 42) / 2 : NODE_H[col] / 2);
      // adjust for RDS MySQL (taller)
      if (nidx === 3) y = ROWS[0] + 134 / 2;
      return { x: x, y: y };
    }

    var marker = el("marker", { id: "arw", viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" });
    marker.appendChild(el("path", { d: "M0,0 L10,5 L0,10 z", fill: COLORS.link }));
    svg.appendChild(marker);

    var linkGroup = el("g", { "class": "links" });
    links.forEach(function(l) {
      var p1 = center(l.from[0] * 3 + l.from[1]); // hacky index mapping
      var p2 = center(l.to[0] * 3 + l.to[1]);
      // Better: map node indices
      var idxMap = { "0-0":0, "0-1":1, "0-2":2, "1-0":3, "1-1":4, "1-2":5, "2-0":6, "3-0":7, "4-0":8, "5-0":9 };
      var fromIdx = idxMap[l.from[0]+"-"+l.from[1]];
      var toIdx = idxMap[l.to[0]+"-"+l.to[1]];
      if (fromIdx == null || toIdx == null) return;
      var p1 = center(fromIdx);
      var p2 = center(toIdx);

      // For horizontal links, draw from right edge of from to left edge of to
      var fromNode = nodes[fromIdx];
      var toNode = nodes[toIdx];
      var fx = COLS[fromNode[0]] + NODE_W[fromNode[0]];
      var fy = ROWS[fromNode[1]] + NODE_H[fromNode[1]] / 2;
      if (fromIdx === 3) fy = ROWS[0] + 134 / 2; // RDS center
      var tx = COLS[toNode[0]];
      var ty = ROWS[toNode[1]] + NODE_H[toNode[1]] / 2;
      if (toIdx === 8) ty = ROWS[0] + (80 + 5 * 42) / 2; // warehouse center

      var path = el("path", {
        d: "M" + fx + "," + fy + " H" + tx,
        stroke: COLORS.link, "stroke-width": 1.6, fill: "none",
        "marker-end": "url(#arw)"
      });
      if (l.dashed) path.setAttribute("stroke-dasharray", "6 5");
      linkGroup.appendChild(path);
    });
    svg.appendChild(linkGroup);

    // Packet animation layer
    svg.appendChild(el("g", { id: "packets" }));
  }

  global.Charts = { line: line, bars: bars, arch: arch, fmtInt: fmtInt };
})(window);