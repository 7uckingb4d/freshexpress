/* charts.js — dependency-free SVG charts used by the simulation.
   line(): rolling multi-series line chart with a threshold band.
   bars(): horizontal bar chart with labels and values. */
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

  global.Charts = { line: line, bars: bars, fmtInt: fmtInt };
})(window);
