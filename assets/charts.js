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

    // Layout: columns with x, width, label
    var COLUMNS = [
      { x: 20, w: 132, label: "CLIENTS" },
      { x: 190, w: 132, label: "OPERATIONAL DATA" },
      { x: 360, w: 150, label: "OPERATIONAL DATA" },
      { x: 548, w: 126, label: "INTEGRATION" },
      { x: 710, w: 126, label: "DATA WAREHOUSE" },
      { x: 866, w: 122, label: "REPORTING" }
    ];

    // Node definitions: { col, row, w, h, title, subtitle, dataKey, special }
    var NODES = [
      { col: 0, row: 0, w: 132, h: 86, title: "Mobile app", subtitle: "checkout + catalog", key: "nApp" },
      { col: 0, row: 1, w: 132, h: 86, title: "Driver app", subtitle: "delivery status" },
      { col: 0, row: 2, w: 132, h: 86, title: "Van sensors", subtitle: "4 vans · 1/min" },
      { col: 1, row: 0, w: 150, h: 134, title: "Amazon RDS MySQL", subtitle: "orders · payments · Multi-AZ", key: "nPrimary", special: "rds" },
      { col: 1, row: 1, w: 150, h: 70, title: "MongoDB Atlas", subtitle: "product catalog · JSON", key: "nDocs" },
      { col: 1, row: 2, w: 150, h: 68, title: "InfluxDB Cloud", subtitle: "temperature · 30d retention", key: "nSeries" },
      { col: 2, row: 0, w: 126, h: 86, title: "Event queue", subtitle: "order events", key: "nQueue" },
      { col: 3, row: 0, w: 126, h: 86, title: "ETL job", subtitle: "00:10 PHT · clean & load", key: "nEtlRuns" },
      { col: 4, row: 0, w: 122, h: 290, title: "Warehouse", subtitle: "star schema", key: "nFact", special: "warehouse" },
      { col: 5, row: 0, w: 122, h: 70, title: "BI dashboard", subtitle: "profit · revenue", key: "nQueries" }
    ];

    var ROW_Y = [120, 220, 320]; // y positions for rows 0,1,2

    // Draw stage column headers
    var headerY = 62;
    COLUMNS.forEach(function(c) {
      var cx = c.x + c.w / 2;
      var t = el("text", { x: cx, y: headerY, "text-anchor": "middle", "font-size": 13, "font-weight": 700, fill: COLORS.text });
      t.textContent = c.label;
      svg.appendChild(t);
      svg.appendChild(el("line", { x1: c.x, y1: headerY + 12, x2: c.x + c.w, y2: headerY + 12, stroke: "#d5dee7", "stroke-width": 1.4 }));
    });

    // Draw nodes
    NODES.forEach(function(n, i) {
      var col = COLUMNS[n.col];
      var x = col.x, y = ROW_Y[n.row];
      var w = n.w, h = n.h;

      var g = el("g", { "class": "node", "data-node": "n" + i, transform: "translate(" + x + "," + y + ")" });

      if (n.special === "rds") {
        var failing = state.failoverUntil > state.minute;
        g.appendChild(el("rect", { x: 0, y: 0, width: w, height: h, rx: 10, fill: COLORS.nodeFill, stroke: failing ? COLORS.borderAlarm : COLORS.border, "stroke-width": failing ? 2.2 : 1.2 }));
        g.appendChild(el("text", { x: w/2, y: 26, "text-anchor": "middle", "font-size": 12.5, "font-weight": 700, fill: COLORS.text, textContent: n.title }));
        g.appendChild(el("text", { x: w/2, y: 46, "text-anchor": "middle", "font-size": 10.5, fill: COLORS.muted, textContent: n.subtitle }));

        var prim = failing ? "primary · down" : "primary · ok";
        g.appendChild(el("rect", { x: 16, y: 60, width: 118, height: 26, rx: 6, fill: COLORS.primary, stroke: COLORS.border, "stroke-width": 1 }));
        g.appendChild(el("text", { x: w/2, y: 77, "text-anchor": "middle", "font-size": 10.5, fill: "#2f6df6", "font-variant-numeric": "tabular-nums", id: n.key, textContent: prim }));

        var stand = failing ? "standby · promoted" : "standby · hot";
        g.appendChild(el("rect", { x: 16, y: 94, width: 118, height: 26, rx: 6, fill: COLORS.standby, stroke: COLORS.border, "stroke-width": 1, "stroke-dasharray": "3 3" }));
        g.appendChild(el("text", { x: w/2, y: 111, "text-anchor": "middle", "font-size": 10.5, fill: "#6b7b8d", "font-variant-numeric": "tabular-nums", id: "nStandby", textContent: stand }));
      }
      else if (n.special === "warehouse") {
        g.appendChild(el("rect", { x: 0, y: 0, width: w, height: h, rx: 10, fill: COLORS.bg, stroke: COLORS.border, "stroke-width": 1.2 }));
        g.appendChild(el("text", { x: w/2, y: 28, "text-anchor": "middle", "font-size": 12.5, "font-weight": 700, fill: COLORS.text, textContent: n.title }));
        g.appendChild(el("text", { x: w/2, y: 48, "text-anchor": "middle", "font-size": 10.5, fill: COLORS.muted, textContent: n.subtitle }));

        var inner = ["Fact_Sales (grain: one order line)", "Dim_Date", "Dim_Barangay", "Dim_Product", "Dim_Warehouse"];
        var iy = 92;
        inner.forEach(function(name, idx) {
          var fillc = idx === 0 ? "#dce6f1" : "#fff";
          g.appendChild(el("rect", { x: 22, y: iy, width: w - 44, height: 32, rx: 5, fill: fillc, stroke: "#b8c4d0", "stroke-width": 1.5 }));
          g.appendChild(el("text", { x: w/2, y: iy + 17, "text-anchor": "middle", "font-size": 11.5, fill: COLORS.text, textContent: name }));
          iy += 42;
        });
      }
      else {
        g.appendChild(el("rect", { x: 0, y: 0, width: w, height: h, rx: 10, fill: COLORS.nodeFill, stroke: COLORS.border, "stroke-width": 1.2 }));
        g.appendChild(el("text", { x: w/2, y: 30, "text-anchor": "middle", "font-size": 12.5, "font-weight": 700, fill: COLORS.text, textContent: n.title }));
        g.appendChild(el("text", { x: w/2, y: 50, "text-anchor": "middle", "font-size": 10.5, fill: COLORS.muted, textContent: n.subtitle }));
        if (n.key) {
          g.appendChild(el("text", { x: w/2, y: 70, "text-anchor": "middle", "font-size": 10.5, fill: "#2f6df6", "font-variant-numeric": "tabular-nums", id: n.key, textContent: "—" }));
        }
      }

      svg.appendChild(g);
    });

    // Links: from node index to node index
    var LINKS = [
      { from: 0, to: 3 },      // app -> rds
      { from: 1, to: 3 },      // driver -> rds
      { from: 2, to: 5, dashed: true }, // sensors -> influx
      { from: 3, to: 6 },      // rds -> queue
      { from: 6, to: 7 },      // queue -> etl
      { from: 7, to: 8 },      // etl -> warehouse
      { from: 8, to: 9 }       // warehouse -> bi
    ];

    function nodeRight(idx) {
      var n = NODES[idx];
      var col = COLUMNS[n.col];
      var x = col.x + n.w;
      var y = ROW_Y[n.row] + n.h / 2;
      if (idx === 3) y = ROW_Y[0] + 134 / 2; // RDS center
      return { x: x, y: y };
    }

    function nodeLeft(idx) {
      var n = NODES[idx];
      var col = COLUMNS[n.col];
      var x = col.x;
      var y = ROW_Y[n.row] + n.h / 2;
      if (idx === 8) y = ROW_Y[0] + 290 / 2; // warehouse center
      return { x: x, y: y };
    }

    var marker = el("marker", { id: "arw", viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" });
    marker.appendChild(el("path", { d: "M0,0 L10,5 L0,10 z", fill: COLORS.link }));
    svg.appendChild(marker);

    var linkGroup = el("g", { "class": "links" });
    LINKS.forEach(function(l) {
      var p1 = nodeRight(l.from);
      var p2 = nodeLeft(l.to);
      var path = el("path", {
        d: "M" + p1.x + "," + p1.y + " H" + p2.x,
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