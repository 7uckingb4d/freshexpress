/* app.js — the view layer. Reads Sim.state and paints the page.
   Every value on screen comes from the simulation (sim.js); nothing is hardcoded data. */
(function () {
  "use strict";

  var S = window.Sim;
  var st = S.state;
  var Charts = window.Charts;

  var $ = function (id) { return document.getElementById(id); };
  var peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });
  var usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var int = new Intl.NumberFormat("en-US");

  var seenOrders = {};
  var tickMs = 700;
  var speeds = [1, 2, 4];
  var speedIdx = 0;
  var timer = null;
  var lastRender = 0;

  /* ------------------------------------------------------------ helpers */
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function jsonHTML(obj) {
    var raw = JSON.stringify(obj, null, 2);
    raw = raw.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return raw
      .replace(/"([^"]+)":/g, '<span class="k">"$1"</span>:')
      .replace(/: "([^"]*)"/g, ': <span class="s">"$1"</span>')
      .replace(/: (-?\d+(?:\.\d+)?|true|false|null)/g, ': <span class="n">$1</span>');
  }

  function pill(node, state, text) {
    node.className = "pill" + (state === "ok" ? "" : " " + state);
    node.innerHTML = "<i></i> " + esc(text);
  }

  /* ------------------------------------------------------------ 1. clock + status */
  function renderClock() {
    var d = S.simDate();
    $("simClock").textContent = S.fmtDateTime() + " · " + ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()];

    var mult = st.minute < st.paydayUntil ? 8 : 1;
    var note = st.paused ? "paused" : (st.minute < st.failoverUntil ? "failover drill in progress" : "running · " + mult + "× demand");
    $("simNote").textContent = note;
  }

  function renderStatus() {
    var failing = st.minute < st.failoverUntil;
    pill($("pillDb"), failing ? "bad" : "ok", failing ? "RDS MySQL — primary down, standby promoted" : "RDS MySQL — primary healthy");
    pill($("pillQueue"), st.pending.length > 500 ? "warn" : "ok", "queue " + int.format(st.pending.length) + " rows");
    pill($("pillEtl"), st.pending.length > 500 ? "warn" : "ok",
      "ETL " + (st.pending.length > 500 ? "back-pressure" : "on schedule") + " · " + st.etl.runs + " runs");
  }

  /* ------------------------------------------------------------ 2. architecture */
  function renderArch() {
    var failing = st.minute < st.failoverUntil;
    var rate = ordersPerHour();

    $("nApp").textContent = rate + " orders/hr";
    $("nProxy").textContent = Math.min(180, 40 + st.pending.length / 25).toFixed(0) + " conns";
    $("nPrimary").textContent = failing ? "primary · down" : "primary · ok";
    $("nStandby").textContent = failing ? "standby · promoted" : "standby · hot";
    $("nDocs").textContent = st.catalog.length + " documents";
    $("nSeries").textContent = int.format(st.vans.reduce(function (a, v) { return a + v.series.length; }, 0)) + " points";
    $("nQueue").textContent = int.format(st.pending.length) + " pending";
    $("nEtlRuns").textContent = st.etl.runs + " runs";
    $("nFact").textContent = int.format(st.dw.facts) + " fact rows";
    $("nQueries").textContent = int.format(q1Items().length * 2 + st.etl.runs) + " queries";

    $("kOrders").textContent = int.format(st.totalOrders);
    $("kRate").textContent = rate;
    $("kLatency").textContent = Math.round(S.p95()) + " ms";
    $("kErrors").textContent = int.format(st.failedWrites);
    $("kRows").textContent = int.format(st.dw.facts);
  }

  function ordersPerHour() {
    var from = st.minute - 60;
    return st.orders.filter(function (o) { return o.minute > from; }).length;
  }

  /* ------------------------------------------------------------ packets */
  var links = [];
  function collectLinks() {
    links = Array.prototype.slice.call(document.querySelectorAll("#arch .link"));
  }

  function spawnPacket() {
    if (!links.length) return;
    var path = links[Math.floor(Math.random() * links.length)];
    var len = path.getTotalLength();
    var c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    c.setAttribute("r", "3.6");
    c.setAttribute("fill", Math.random() < 0.25 ? "#7fe3b4" : "#2f6df6");
    $("packets").appendChild(c);
    var t0 = performance.now();
    var dur = 620 + Math.random() * 380;
    (function frame(now) {
      var p = (now - t0) / dur;
      if (p >= 1) { c.remove(); return; }
      var pt = path.getPointAtLength(len * p);
      c.setAttribute("cx", pt.x);
      c.setAttribute("cy", pt.y);
      c.setAttribute("opacity", p < 0.15 ? p / 0.15 : (p > 0.85 ? (1 - p) / 0.15 : 1));
      requestAnimationFrame(frame);
    })(t0);
  }

  /* ------------------------------------------------------------ 3. orders table */
  function renderOrders() {
    var body = $("ordersBody");
    var rows = st.orders.slice(0, 12);
    var failing = st.minute < st.failoverUntil;

    body.innerHTML = rows.map(function (o) {
      var isNew = !seenOrders[o.id];
      seenOrders[o.id] = 1;
      var drill = o.minute < st.failoverUntil && failing;
      var status = drill ? "retried" : "committed";
      var cls = drill ? "status-retry" : "status-ok";
      return '<tr class="' + (isNew ? "new" : "") + '">' +
        "<td>" + esc(o.id) + "</td>" +
        "<td>" + esc(o.barangay) + "</td>" +
        '<td class="num">' + o.lines + "</td>" +
        '<td class="num">' + peso.format(o.total) + "</td>" +
        '<td class="' + cls + '">' + status + "</td>" +
        "</tr>";
    }).join("") || '<tr><td colspan="5" class="muted">Waiting for the first transactions…</td></tr>';

    var note = failing
      ? "Primary lost " + st.failedWrites + " write(s); RDS Proxy retried them on the promoted standby."
      : "Transactions are ACID: an order and all of its lines commit together, or not at all.";
    $("opsNote").textContent = note;
  }

  /* ------------------------------------------------------------ 4. catalog */
  function renderCatalog(popSku) {
    var box = $("catalogList");
    box.innerHTML = st.catalog.map(function (d) {
      var doc = { sku: d.sku, name: d.name, category: d.category, attributes: d.attributes };
      return '<div class="doc' + (d.sku === popSku ? " pop" : "") + '">' + jsonHTML(doc) + "</div>";
    }).join("");
  }

  /* ------------------------------------------------------------ 5. sensors */
  function renderSensors() {
    var colors = ["#2f6df6", "#11875d", "#b7791f", "#c0392b"];
    $("vanLegend").innerHTML = st.vans.map(function (v, i) {
      return '<span><i style="background:' + colors[i % 4] + '"></i>' + esc(v.id) + " · " + esc(v.warehouse) + "</span>";
    }).join("");

    var n = st.vans[0].series.length;
    var labels = [];
    for (var i = 0; i < n; i++) {
      labels.push(S.fmtTime(S.simDate(st.minute - (n - 1 - i))));
    }

    Charts.line($("tempChart"), {
      series: st.vans.map(function (v, i) { return { points: v.series, color: colors[i % 4] }; }),
      yMin: -24, yMax: -9,
      threshold: -15,
      xLabels: labels
    });

    $("vanBody").innerHTML = st.vans.map(function (v) {
      var above = v.temp > -15;
      return "<tr>" +
        "<td>" + esc(v.id) + "</td>" +
        "<td>" + esc(v.warehouse) + "</td>" +
        '<td class="num">' + v.temp.toFixed(1) + "</td>" +
        '<td class="' + (above ? "status-failed" : "status-ok") + '">' + (above ? "excursion" : "safe") + "</td>" +
        "</tr>";
    }).join("");

    $("alertList").innerHTML = st.alerts.length
      ? st.alerts.map(function (a) {
          return '<li class="' + (a.type === "ok" ? "ok" : "") + '"><b>' + S.fmtTime(S.simDate(a.minute)) + "</b> · " + esc(a.text) + "</li>";
        }).join("")
      : '<li class="muted">No excursions yet.</li>';
  }

  /* ------------------------------------------------------------ 6. ETL */
  function renderEtl() {
    $("eRaw").textContent = int.format(st.etl.raw);
    $("eDup").textContent = int.format(st.etl.dup);
    $("eRej").textContent = int.format(st.etl.rej);
    $("eLoad").textContent = int.format(st.etl.load);
    $("eRuns").textContent = int.format(st.etl.runs);

    $("etlLog").innerHTML = st.etl.log.length
      ? st.etl.log.map(function (l) {
          if (l.note) return "<li><b>" + S.fmtDateTime(l.at) + "</b> — " + esc(l.reason) + "</li>";
          return "<li><b>" + S.fmtDateTime(l.at) + "</b> — " + esc(l.reason) + ": extracted " + l.raw +
            ", loaded " + l.loaded + ", duplicates " + l.dup + ", rejected " + l.rej + "</li>";
        }).join("")
      : '<li class="muted">No run yet in this session.</li>';

    var reasons = Object.keys(st.etl.reasons);
    $("rejectBody").innerHTML = reasons.length
      ? reasons.map(function (r) {
          return "<tr><td>" + esc(r) + '</td><td class="num">' + int.format(st.etl.reasons[r]) + "</td></tr>";
        }).join("")
      : '<tr><td class="muted">none</td><td class="num">0</td></tr>';
  }

  /* ------------------------------------------------------------ 7. warehouse */
  function renderSchema() {
    $("cFact").textContent = int.format(st.dw.facts) + " rows";
    $("cDate").textContent = Object.keys(st.dw.days).length + " days";
    $("cProduct").textContent = Object.keys(st.dw.products).length + " products";
    $("cBarangay").textContent = Object.keys(st.dw.barangays).length + " barangays";
    $("cWarehouse").textContent = Object.keys(st.dw.warehouses).length + " warehouses";
  }

  function q1Items() {
    return Object.keys(st.dw.q1)
      .map(function (k) { return { label: k, value: st.dw.q1[k].net, orders: st.dw.q1[k].orders }; })
      .sort(function (a, b) { return b.value - a.value; });
  }

  function q2Items() {
    return Object.keys(st.dw.q2)
      .map(function (k) {
        var w = st.dw.q2[k];
        var n = Object.keys(w.orders).length || 1;
        return { label: k, value: w.gross / n, orders: n };
      })
      .sort(function (a, b) { return b.value - a.value; });
  }

  function renderQueries() {
    var a = q1Items();
    Charts.bars($("q1Chart"), {
      items: a,
      format: function (v) { return peso.format(v); }
    });
    $("q1Note").textContent = "JOIN Dim_Barangay · GROUP BY barangay · SUM(net_profit) · " + a.length + " barangays";

    var b = q2Items();
    Charts.bars($("q2Chart"), {
      items: b,
      format: function (v) { return peso.format(v); }
    });
    $("q2Note").textContent = "JOIN Dim_Warehouse · GROUP BY warehouse · AVG(gross_revenue) · " + b.length + " warehouses";
  }

  /* ------------------------------------------------------------ 8. cost */
  function renderCost() {
    var c = S.cost();
    $("cRds").textContent = usd.format(c.rds);
    $("cStorage").textContent = usd.format(c.storage);
    $("cEtl").textContent = usd.format(c.etl);
    $("cTotal").textContent = usd.format(c.total);
    $("cVs").textContent = usd.format(c.production - c.total) + " saved";
    $("costBar").style.width = Math.max(6, Math.min(100, (c.total / c.production) * 100)) + "%";
  }

  /* ------------------------------------------------------------ render all */
  function render(full) {
    renderClock();
    renderStatus();
    renderArch();
    renderOrders();
    renderSensors();
    renderEtl();
    renderSchema();
    renderQueries();
    renderCost();
    if (full) renderCatalog(null);
  }

  /* ------------------------------------------------------------ loop */
  function tick() {
    if (!st.paused) S.step();
    spawnPacket();
    render(false);
  }

  function restartTimer() {
    if (timer) clearInterval(timer);
    timer = setInterval(tick, tickMs / speeds[speedIdx]);
  }

  /* ------------------------------------------------------------ wiring */
  function wire() {
    $("btnPause").addEventListener("click", function () {
      st.paused = !st.paused;
      this.textContent = st.paused ? "Resume" : "Pause";
      this.classList.toggle("on", st.paused);
      renderClock();
    });

    $("btnSpeed").addEventListener("click", function () {
      speedIdx = (speedIdx + 1) % speeds.length;
      this.textContent = "Speed " + speeds[speedIdx] + "×";
      restartTimer();
    });

    $("btnPayday").addEventListener("click", function () {
      S.setPayday(true);
      var btn = this;
      btn.classList.add("on");
      btn.textContent = "Payday sale · live";
      setTimeout(function () {
        btn.classList.remove("on");
        btn.textContent = "Payday sale";
      }, 9000);
      render(false);
    });

    $("btnFailover").addEventListener("click", function () {
      S.failover();
      render(false);
    });

    $("btnEtl").addEventListener("click", function () {
      S.runEtlNow();
      render(false);
    });

    $("btnAttr").addEventListener("click", function () {
      var r = S.addAttribute();
      renderCatalog(r.sku);
    });

    $("btnDoc").addEventListener("click", function () {
      var d = S.addDocument();
      renderCatalog(d.sku);
    });
  }

  /* ------------------------------------------------------------ boot */
  function boot() {
    if (!window.Sim || !window.Charts) {
      document.body.insertAdjacentHTML("afterbegin",
        '<p style="padding:16px;background:#fdf3f2;color:#8c2f24;font:14px Segoe UI">Simulation engine failed to load.</p>');
      return;
    }
    S.init();
    collectLinks();
    wire();
    render(true);
    restartTimer();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
