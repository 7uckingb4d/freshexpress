/* sim.js — the FreshExpress simulation engine.
   Everything the page shows is produced by this file at run time:
   orders, freezer readings, ETL batches, the star-schema warehouse and the
   aggregates behind the two analytical queries. No data is pre-recorded. */
(function (global) {
  "use strict";

  /* ------------------------------------------------------------ rng */
  var seed = 0x9e3779b9;
  function rnd() {
    seed ^= seed << 13; seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5; seed >>>= 0;
    return seed / 4294967296;
  }
  function rint(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }
  function chance(p) { return rnd() < p; }
  function pick(arr) { return arr[Math.floor(rnd() * arr.length)]; }
  function gauss() {
    var u = 0, v = 0;
    while (!u) u = rnd();
    while (!v) v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function weighted(arr, key) {
    var total = 0, i;
    for (i = 0; i < arr.length; i++) total += arr[i][key];
    var r = rnd() * total;
    for (i = 0; i < arr.length; i++) { r -= arr[i][key]; if (r <= 0) return arr[i]; }
    return arr[arr.length - 1];
  }

  /* ------------------------------------------------------------ domain */
  var BARANGAYS = [
    { name: "Ugong", w: 15, wh: "WH-Ugong" },
    { name: "Malinta", w: 14, wh: "WH-Malinta" },
    { name: "Marulas", w: 12.5, wh: "WH-Marulas" },
    { name: "Parada", w: 11.5, wh: "WH-Malinta" },
    { name: "Karuhatan", w: 11, wh: "WH-Karuhatan" },
    { name: "Gen. T. de Leon", w: 10.5, wh: "WH-Karuhatan" },
    { name: "Lingunan", w: 10, wh: "WH-Ugong" },
    { name: "Maysan", w: 8.5, wh: "WH-Marulas" }
  ];
  var WAREHOUSES = ["WH-Marulas", "WH-Karuhatan", "WH-Ugong", "WH-Malinta"];

  var PRODUCTS = [
    { sku: "FZ-1042", name: "Bangus Belly 500g", cat: "frozen", price: 285, cost: 212, attrs: { weight_g: 500, storage_temp_c: -18, shelf_life_days: 180 } },
    { sku: "FZ-1043", name: "Pork Belly Slices 1kg", cat: "frozen", price: 399, cost: 305, attrs: { weight_g: 1000, storage_temp_c: -18, shelf_life_days: 120 } },
    { sku: "FZ-1051", name: "Chicken Leg Quarters 2kg", cat: "frozen", price: 468, cost: 366, attrs: { weight_g: 2000, storage_temp_c: -18, shelf_life_days: 150 } },
    { sku: "FZ-1060", name: "Frozen Mixed Berries 400g", cat: "frozen", price: 320, cost: 240, attrs: { weight_g: 400, storage_temp_c: -20, shelf_life_days: 210 } },
    { sku: "MT-2010", name: "Beef Cubes 1kg", cat: "meat", price: 445, cost: 356, attrs: { weight_g: 1000, storage_temp_c: -4, shelf_life_days: 45 } },
    { sku: "MT-2011", name: "Pork Kasim 1kg", cat: "meat", price: 315, cost: 246, attrs: { weight_g: 1000, storage_temp_c: -2, shelf_life_days: 30 } },
    { sku: "MT-2020", name: "Whole Chicken 1.3kg", cat: "meat", price: 265, cost: 204, attrs: { weight_g: 1300, storage_temp_c: -4, shelf_life_days: 40 } },
    { sku: "VG-3005", name: "Baguio Pechay 1 bundle", cat: "vegetable", price: 45, cost: 28, attrs: { weight_g: 250, storage_temp_c: 4, shelf_life_days: 5, organic: false } },
    { sku: "VG-3006", name: "Carrots 1kg", cat: "vegetable", price: 88, cost: 61, attrs: { weight_g: 1000, storage_temp_c: 4, shelf_life_days: 21, organic: false } },
    { sku: "VG-3010", name: "Sitaw 500g", cat: "vegetable", price: 62, cost: 41, attrs: { weight_g: 500, storage_temp_c: 4, shelf_life_days: 7, organic: true } },
    { sku: "VG-3012", name: "Kangkong 1 bundle", cat: "vegetable", price: 32, cost: 18, attrs: { weight_g: 300, storage_temp_c: 4, shelf_life_days: 3, organic: true } },
    { sku: "VG-3020", name: "Tomatoes 1kg", cat: "vegetable", price: 95, cost: 66, attrs: { weight_g: 1000, storage_temp_c: 4, shelf_life_days: 14, organic: false } },
    { sku: "DA-4002", name: "Fresh Milk 1L", cat: "dairy", price: 118, cost: 92, attrs: { volume_ml: 1000, storage_temp_c: 4, shelf_life_days: 14 } },
    { sku: "DA-4003", name: "Eggs Tray of 30", cat: "dairy", price: 245, cost: 198, attrs: { count: 30, storage_temp_c: 7, shelf_life_days: 25 } },
    { sku: "DA-4004", name: "Quickmelt Cheese 500g", cat: "dairy", price: 285, cost: 232, attrs: { weight_g: 500, storage_temp_c: 4, shelf_life_days: 90 } },
    { sku: "DA-4010", name: "Butter 225g", cat: "dairy", price: 165, cost: 128, attrs: { weight_g: 225, storage_temp_c: 4, shelf_life_days: 120 } },
    { sku: "FR-5001", name: "Calamansi 500g", cat: "fruit", price: 55, cost: 34, attrs: { weight_g: 500, storage_temp_c: 8, shelf_life_days: 10 } },
    { sku: "FR-5002", name: "Banana Cavendish 1kg", cat: "fruit", price: 68, cost: 45, attrs: { weight_g: 1000, storage_temp_c: 12, shelf_life_days: 6 } },
    { sku: "FR-5003", name: "Mango Ripe 1kg", cat: "fruit", price: 145, cost: 104, attrs: { weight_g: 1000, storage_temp_c: 10, shelf_life_days: 7 } },
    { sku: "FR-5010", name: "Apple Fuji 1kg", cat: "fruit", price: 138, cost: 103, attrs: { weight_g: 1000, storage_temp_c: 4, shelf_life_days: 30 } }
  ];

  var PRODUCT_BY_SKU = {};
  PRODUCTS.forEach(function (p) { PRODUCT_BY_SKU[p.sku] = p; });
  var WH_BY_BARANGAY = {};
  BARANGAYS.forEach(function (b) { WH_BY_BARANGAY[b.name] = b.wh; });

  /* demand by hour of day (relative weight) */
  var HOUR_W = [0.15, 0.08, 0.05, 0.05, 0.1, 0.3, 0.6, 1.0, 1.2, 1.1, 1.2, 1.9,
                2.2, 1.8, 1.2, 1.0, 1.2, 1.7, 2.3, 2.5, 2.0, 1.3, 0.7, 0.35];
  var HOUR_SUM = HOUR_W.reduce(function (a, b) { return a + b; }, 0);

  var DAILY_ORDERS = 380;
  var BASE = new Date(2026, 10, 8, 0, 0, 0);   // 8 Nov 2026, 00:00 local
  var SEED_DAYS = 14;
  /* the live clock opens at the evening peak, so the page is busy from the first second */
  var START_MINUTE = SEED_DAYS * 1440 + 17 * 60;   // 22 Nov 2026, 17:00

  /* ------------------------------------------------------------ state */
  var st = {
    minute: START_MINUTE,
    paused: false,
    paydayUntil: -1,
    failoverUntil: -1,
    orders: [],
    pending: [],
    loadedKeys: {},
    catalog: [],
    vans: [],
    vansById: {},
    alerts: [],
    etl: {
      raw: 0, dup: 0, rej: 0, load: 0, runs: 0,
      reasons: {}, log: [], lastRun: null, running: false
    },
    totalOrders: 0,
    failedWrites: 0,
    orderSeq: 100001,
    latency: [],
    dw: {
      facts: 0,
      days: {}, products: {}, barangays: {}, warehouses: {},
      q1: {}, q2: {}
    },
    lastError: null
  };

  function simDate(min) {
    return new Date(BASE.getTime() + (min == null ? st.minute : min) * 60000);
  }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function dayKey(d) { return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  function fmtDate(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function fmtTime(d) { return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function fmtDateTime(min) { var d = simDate(min); return fmtDate(d) + " " + fmtTime(d); }

  /* ------------------------------------------------------------ catalog */
  function seedCatalog() {
    st.catalog = PRODUCTS.slice(0, 6).map(function (p) {
      return { sku: p.sku, name: p.name, category: p.cat, attributes: Object.assign({}, p.attrs) };
    });
  }

  /* ------------------------------------------------------------ orders */
  function demandMultiplier() {
    return st.minute < st.paydayUntil ? 8 : 1;
  }

  function makeOrder(minute, mult) {
    var h = simDate(minute).getHours();
    /* HOUR_W is a share of the day, so divide by 60 to get orders per minute */
    var lambda = (DAILY_ORDERS * HOUR_W[h] / HOUR_SUM) / 60 * mult;
    /* Knuth's Poisson sampler: a true per-minute arrival rate, not a geometric one */
    var count = 0, p = 1, limit = Math.exp(-lambda);
    do { count++; p *= rnd(); } while (p > limit && count <= 8);
    count--;

    var out = [];
    for (var i = 0; i < count; i++) {
      var brgy = weighted(BARANGAYS, "w");
      var wh = brgy.wh;
      var orderId = "FX-" + (st.orderSeq++);
      var lines = chance(0.62) ? 1 : (chance(0.7) ? 2 : 3);
      var total = 0;
      var rows = [];

      for (var L = 1; L <= lines; L++) {
        var p = pick(PRODUCTS);
        var qty = rint(1, 3);
        var price = p.price * (1 + gauss() * 0.03);
        var cost = p.cost;
        var row = {
          orderId: orderId, lineNo: L, minute: minute,
          dateKey: dayKey(simDate(minute)),
          barangay: brgy.name, warehouse: wh, sku: p.sku,
          category: p.cat, qty: qty, price: price, cost: cost
        };

        /* a small share of bad records, like a real intake feed */
        if (chance(0.006)) row.barangay = null;
        else if (chance(0.005)) row.qty = -Math.abs(qty);
        else if (chance(0.004)) row.price = 0;
        else if (chance(0.003)) row.sku = "FZ-9999";

        total += qty * price;
        rows.push(row);
      }

      /* retried requests can arrive twice */
      if (chance(0.01)) rows.forEach(function (r) { st.pending.push(Object.assign({}, r)); });

      out.push({ id: orderId, barangay: brgy.name || "—", warehouse: wh, lines: lines, total: total, minute: minute, rows: rows });
      st.totalOrders++;
    }
    return out;
  }

  function pushOrder(minute, mult) {
    var made = makeOrder(minute, mult);
    for (var i = 0; i < made.length; i++) {
      var o = made[i];
      for (var j = 0; j < o.rows.length; j++) st.pending.push(o.rows[j]);
      st.orders.unshift({ id: o.id, barangay: o.barangay, lines: o.lines, total: o.total, minute: o.minute, status: "committed" });
    }
    if (st.orders.length > 70) st.orders.length = 70;
  }

  /* ------------------------------------------------------------ sensors */
  function seedVans() {
    st.vans = [];
    WAREHOUSES.forEach(function (wh, i) {
      var v = {
        id: "VAN-0" + (i + 1),
        warehouse: wh,
        temp: -18 + gauss() * 0.8,
        series: [],
        excursion: 0,
        aboveCount: 0,
        alertOpen: false
      };
      st.vans.push(v);
    });
  }

  /* pre-fill the rolling 90-minute window so the chart is never empty on load */
  function seedSeries() {
    st.vans.forEach(function (v) {
      for (var i = 0; i < 90; i++) {
        v.temp = v.temp * 0.92 + (-18.2) * 0.08 + gauss() * 0.32;
        if (v.temp > -16.5) v.temp -= 0.9;
        if (v.temp < -23) v.temp += 0.6;
        v.series.push(v.temp);
      }
    });
  }

  function sensorTick(minute) {
    st.vans.forEach(function (v) {
      var drift = gauss() * 0.35;
      if (v.excursion > 0) {
        v.excursion--;
        v.temp += (v.excursion > 2 ? 1.4 : -0.9) + gauss() * 0.4;
      } else if (chance(0.012)) {
        v.excursion = rint(3, 8);
        v.temp += 1.6;
      } else {
        v.temp = v.temp * 0.92 + (-18.2) * 0.08 + drift;
      }
      if (v.temp > -9.5) v.temp = -9.5;
      if (v.temp < -24) v.temp = -24;

      v.series.push(v.temp);
      if (v.series.length > 90) v.series.shift();

      var above = v.temp > -15;
      v.aboveCount = above ? v.aboveCount + 1 : 0;

      if (v.aboveCount >= 3 && !v.alertOpen) {
        v.alertOpen = true;
        st.alerts.unshift({
          type: "bad", minute: minute,
          text: v.id + " (" + v.warehouse + ") above −15 °C for 3 min — peak " + v.temp.toFixed(1) + " °C, alert sent to dispatch"
        });
      } else if (!above && v.alertOpen) {
        v.alertOpen = false;
        st.alerts.unshift({ type: "ok", minute: minute, text: v.id + " back to safe range at " + v.temp.toFixed(1) + " °C" });
      }
    });
    if (st.alerts.length > 12) st.alerts.length = 12;
  }

  /* ------------------------------------------------------------ ETL */
  function etlRun(reason) {
    var rows = st.pending;
    st.pending = [];
    var raw = rows.length, dup = 0, rej = 0, loaded = 0;

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var bad = null;
      if (!r.barangay) bad = "missing barangay";
      else if (!WH_BY_BARANGAY[r.barangay]) bad = "unknown barangay";
      else if (!(r.qty > 0)) bad = "invalid quantity";
      else if (!(r.price > 0)) bad = "invalid price";
      else if (!PRODUCT_BY_SKU[r.sku]) bad = "unknown product";

      if (bad) { rej++; st.etl.reasons[bad] = (st.etl.reasons[bad] || 0) + 1; continue; }

      var key = r.orderId + "#" + r.lineNo;
      if (st.loadedKeys[key]) { dup++; continue; }
      st.loadedKeys[key] = 1;

      var p = PRODUCT_BY_SKU[r.sku];
      var gross = r.qty * r.price;
      var net = gross - r.qty * r.cost;
      var dk = dayKey(simDate(r.minute));

      st.dw.facts++;
      st.dw.days[dk] = 1;
      st.dw.products[r.sku] = 1;
      st.dw.barangays[r.barangay] = 1;
      st.dw.warehouses[r.warehouse] = 1;

      /* the warehouse keeps the two aggregates the queries need */
      var b = st.dw.q1[r.barangay] || (st.dw.q1[r.barangay] = { net: 0, orders: 0 });
      b.net += net;
      var w = st.dw.q2[r.warehouse] || (st.dw.q2[r.warehouse] = { gross: 0, lines: 0, orders: {} });
      w.gross += gross;
      w.lines++;
      w.orders[r.orderId] = 1;

      loaded++;
    }

    st.etl.raw += raw;
    st.etl.dup += dup;
    st.etl.rej += rej;
    st.etl.load += loaded;
    st.etl.runs++;
    st.etl.lastRun = st.minute;
    st.etl.log.unshift({
      at: st.minute, reason: reason, raw: raw, dup: dup, rej: rej, loaded: loaded
    });
    if (st.etl.log.length > 8) st.etl.log.length = 8;
    return { raw: raw, dup: dup, rej: rej, loaded: loaded };
  }

  /* ------------------------------------------------------------ latency */
  function latTick(mult) {
    var load = st.pending.length;
    var failing = st.minute < st.failoverUntil;
    var base = 42 + (mult > 1 ? 165 : 0) + Math.min(load, 900) * 0.05 + Math.abs(gauss()) * 11;
    var v = failing ? 900 + rnd() * 700 : base;
    st.latency.push(v);
    if (st.latency.length > 40) st.latency.shift();
    if (failing && chance(0.45)) {
      st.failedWrites++;
      st.lastError = fmtDateTime(st.minute);
    }
  }

  function p95() {
    if (!st.latency.length) return 0;
    var a = st.latency.slice().sort(function (x, y) { return x - y; });
    return a[Math.floor(a.length * 0.95) - 1] || a[a.length - 1];
  }

  /* ------------------------------------------------------------ seeding */
  function seedHistory() {
    for (var day = 0; day < SEED_DAYS; day++) {
      var dayStart = day * 1440;
      var before = st.pending.length;
      for (var m = 0; m < 1440; m++) pushOrder(dayStart + m, 1);
      /* place them on the calendar: pushOrder uses st.minute for dates */
      st.minute = (day + 1) * 1440 - 10;
      etlRun("nightly " + fmtDate(simDate(dayStart)));
    }
    st.minute = START_MINUTE;
    st.pending = [];
    st.orders = [];
  }

  /* ------------------------------------------------------------ tick */
  function step() {
    if (st.paused) return;
    st.minute++;

    var d = simDate(st.minute);
    var mult = demandMultiplier();

    pushOrder(st.minute, mult);
    sensorTick(st.minute);
    latTick(mult);

    /* nightly ETL at 00:10, plus back-pressure flush */
    if (d.getHours() === 0 && d.getMinutes() === 10) etlRun("nightly " + fmtDate(d));
    else if (st.pending.length > 700) etlRun("back-pressure flush");
  }

  /* ------------------------------------------------------------ actions */
  function setPayday(on) { st.paydayUntil = on ? st.minute + 45 : -1; }
  function failover() {
    st.failoverUntil = st.minute + 5;
    st.etl.log.unshift({ at: st.minute, reason: "failover drill", raw: 0, dup: 0, rej: 0, loaded: 0, note: true });
    if (st.etl.log.length > 8) st.etl.log.length = 8;
  }
  function addAttribute() {
    var p = st.catalog[rint(0, st.catalog.length - 1)];
    var keys = { allergen: "sulfites", batch_no: "B" + rint(1000, 9999), country_of_origin: "Philippines", halal: true, promo_code: "XMAS26" };
    var k = pick(Object.keys(keys));
    p.attributes[k] = keys[k];
    return { sku: p.sku, key: k };
  }
  function addDocument() {
    var n = st.catalog.length + 1;
    var doc = {
      sku: "NW-" + (7000 + n),
      name: pick(["Sea Bass Fillet 600g", "Duck Breast 500g", "Quail Eggs 24s", "Snapper Steak 700g", "Lamb Chops 600g"]),
      category: "new",
      attributes: { weight_g: rint(400, 800), storage_temp_c: -18, shelf_life_days: rint(60, 200), batch_no: "B" + rint(1000, 9999) }
    };
    st.catalog.unshift(doc);
    if (st.catalog.length > 9) st.catalog.length = 9;
    return doc;
  }
  function runEtlNow() { return etlRun("manual run"); }

  /* ------------------------------------------------------------ public */
  function init() {
    seedCatalog();
    seedVans();
    seedSeries();
    seedHistory();
    for (var i = 0; i < 40; i++) latTick(1);
    sensorTick(st.minute);
  }

  function cost() {
    var bytes = st.dw.facts * 210;
    var gb = bytes / (1024 * 1024 * 1024);
    var storage = gb * 0.115;
    var etl = st.etl.runs * 0.02;
    var rds = 51.03;
    return { rds: rds, storage: storage, etl: etl, total: rds + storage + etl, production: 220.32, gb: gb };
  }

  global.Sim = {
    state: st,
    init: init,
    step: step,
    runEtlNow: runEtlNow,
    setPayday: setPayday,
    failover: failover,
    addAttribute: addAttribute,
    addDocument: addDocument,
    p95: p95,
    cost: cost,
    simDate: simDate,
    fmtDate: fmtDate,
    fmtTime: fmtTime,
    fmtDateTime: fmtDateTime,
    products: PRODUCTS,
    barangays: BARANGAYS,
    warehouses: WAREHOUSES
  };
})(window);
