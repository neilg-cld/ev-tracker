// Pure calculations. No DOM. Works in the browser (window.EVMetrics) and Node (module.exports).
(function (root) {
  'use strict';

  const DAY = 86400000;

  function toDate(s) {
    if (!s) return null;
    const d = new Date(s.length === 10 ? s + 'T12:00' : s);
    return isNaN(d) ? null : d;
  }
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
  const monthKey = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const median = (a) => {
    if (!a.length) return null;
    const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };

  // Sessions sorted in driving order. Undated sessions are placed by odometer.
  function ordered(sessions) {
    const live = sessions.filter((s) => !s.deleted);
    const dated = live.filter((s) => toDate(s.start)).sort((a, b) => toDate(a.start) - toDate(b.start));
    const undated = live.filter((s) => !toDate(s.start));
    for (const u of undated) {
      let i = dated.findIndex((d) => num(d.odoKm) != null && num(u.odoKm) != null && d.odoKm > u.odoKm);
      if (i < 0) i = dated.length;
      dated.splice(i, 0, u);
    }
    return dated;
  }

  // Odometer points (time, km) from sessions and stand-alone readings.
  function odoPoints(sessions, readings) {
    const pts = [];
    for (const s of sessions) { const d = toDate(s.start); if (d && num(s.odoKm) != null) pts.push([+d, s.odoKm]); }
    for (const r of readings || []) { const d = toDate(r.date); if (d && num(r.odoKm) != null) pts.push([+d, r.odoKm]); }
    pts.sort((a, b) => a[0] - b[0]);
    return pts;
  }
  function interp(pts, t, noExtrapolate) {
    if (!pts.length) return null;
    if (noExtrapolate && (t < pts[0][0] || t > pts[pts.length - 1][0])) return null;
    if (t <= pts[0][0]) return pts[0][1];
    if (t >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
    for (let i = 1; i < pts.length; i++) {
      if (t <= pts[i][0]) {
        const [t0, v0] = pts[i - 1], [t1, v1] = pts[i];
        return t1 === t0 ? v1 : v0 + (v1 - v0) * (t - t0) / (t1 - t0);
      }
    }
    return null;
  }
  function interpTime(pts, km) {
    for (let i = 1; i < pts.length; i++) {
      const [t0, v0] = pts[i - 1], [t1, v1] = pts[i];
      if (km >= v0 && km <= v1 && v1 > v0) return t0 + (t1 - t0) * (km - v0) / (v1 - v0);
    }
    return null;
  }

  // Per-session derived values.
  function derive(sessions, settings) {
    const cap = settings.batteryKWh;
    const list = ordered(sessions);
    let prev = null;
    return list.map((s) => {
      const d = toDate(s.start), e = toDate(s.end);
      const kWh = num(s.kWh), cost = num(s.cost);
      const out = { s, date: d, kWh, cost };
      out.costPerKWh = kWh > 0 && cost != null ? cost / kWh : null;
      out.free = cost === 0;
      const estTime = (s.estimated || []).some((k) => k === 'start' || k === 'end');
      out.minutes = !estTime && d && e && s.end && s.end.length > 10 && e > d ? (e - d) / 60000 : null;
      out.kW = out.minutes && kWh ? kWh / (out.minutes / 60) : null;
      if (prev) {
        const pd = prev.date;
        out.daysSince = d && pd ? (d - pd) / DAY : null;
        out.km = num(s.odoKm) != null && num(prev.s.odoKm) != null ? s.odoKm - prev.s.odoKm : null;
        const used = num(prev.s.endPct) != null && num(s.startPct) != null ? prev.s.endPct - s.startPct : null;
        out.pctUsed = used;
        out.kmPerKWh = out.km > 0 && used >= 5 ? out.km / (used / 100 * cap) : null;
        if (out.kmPerKWh != null && (out.kmPerKWh < 2 || out.kmPerKWh > 12)) out.kmPerKWh = null; // reject typos
      }
      prev = out;
      return out;
    });
  }

  function sumWhere(rows, from, to, f) {
    let t = 0;
    for (const r of rows) if (r.date && r.date >= from && r.date < to) { const v = f(r); if (v != null) t += v; }
    return t;
  }

  // Irish petrol (regular unleaded) prices, cent per litre, monthly.
  // Jan 2022 - Aug 2026: AA Ireland fuel price survey (theaa.ie, AA_Fuel_Prices_Latest-Aug2026.pdf).
  // Sep - Nov 2026: European Commission Weekly Oil Bulletin, Euro 95 Ireland (via fuel-prices.eu). Later months repeat the latest value.
  const PETROL_IE = {
    '2022-01': 175.5, '2022-02': 177.3, '2022-03': 182.4, '2022-04': 180.9, '2022-05': 191.9, '2022-06': 213.2,
    '2022-07': 200.3, '2022-08': 186.9, '2022-09': 183.9, '2022-10': 183.3, '2022-11': 177.3, '2022-12': 160.0,
    '2023-01': 175.5, '2023-02': 165.9, '2023-03': 158.9, '2023-04': 165.08, '2023-05': 157.18, '2023-06': 164.76,
    '2023-07': 165.35, '2023-08': 170.4, '2023-09': 185.1, '2023-10': 183.2, '2023-11': 180.0, '2023-12': 172.0,
    '2024-01': 168.2, '2024-02': 171.0, '2024-03': 162.83, '2024-04': 184.9, '2024-05': 183.02, '2024-06': 178.83,
    '2024-07': 179.95, '2024-08': 181.1, '2024-09': 173.98, '2024-10': 171.52, '2024-11': 173.41, '2024-12': 174.42,
    '2025-01': 176.0, '2025-02': 180.02, '2025-03': 180.56, '2025-04': 180.03, '2025-05': 176.0, '2025-06': 177.0,
    '2025-07': 172.78, '2025-08': 169.66, '2025-09': 170.0, '2025-10': 172.0, '2025-11': 174.0, '2025-12': 174.0,
    '2026-01': 170.0, '2026-02': 173.0, '2026-03': 181.0, '2026-04': 191.0, '2026-05': 182.0, '2026-06': 184.0,
    '2026-07': 175.3, '2026-08': 183.66, '2026-09': 197.0, '2026-10': 198.0, '2026-11': 195.5,
  };
  const PETROL_KEYS = Object.keys(PETROL_IE).sort();
  // EUR per litre for the month containing date d.
  function petrolPriceAt(d, settings) {
    if (settings.petrolHistory === false) return settings.petrolPrice;
    let k = monthKey(d);
    if (k < PETROL_KEYS[0]) k = PETROL_KEYS[0];
    if (k > PETROL_KEYS[PETROL_KEYS.length - 1]) k = PETROL_KEYS[PETROL_KEYS.length - 1];
    return PETROL_IE[k] / 100;
  }
  // Petrol cost of the distance driven between from and to, month by month at that month's price.
  function petrolBetween(pts, from, to, settings) {
    if (!pts.length) return 0;
    const start = new Date(Math.max(+from, pts[0][0])), end = new Date(Math.min(+to, Math.max(pts[pts.length - 1][0], +start)));
    let total = 0;
    for (let m = new Date(start.getFullYear(), start.getMonth(), 1); m < end; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
      const a = Math.max(+m, +start), b = Math.min(+new Date(m.getFullYear(), m.getMonth() + 1, 1), +end);
      const km = (interp(pts, b) ?? 0) - (interp(pts, a) ?? 0);
      if (km > 0) total += km * settings.petrolLper100 / 100 * petrolPriceAt(m, settings);
    }
    return total;
  }
  function avgPetrolPrice(from, to, settings) {
    const v = [];
    for (let m = new Date(from.getFullYear(), from.getMonth(), 1); m < to; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) v.push(petrolPriceAt(m, settings));
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : petrolPriceAt(to, settings);
  }

  function windowStats(rows, pts, from, to, settings) {
    const spend = sumWhere(rows, from, to, (r) => r.cost);
    const kWh = sumWhere(rows, from, to, (r) => r.kWh);
    const paidKWh = sumWhere(rows, from, to, (r) => (r.cost > 0 ? r.kWh : null));
    const inWin = rows.filter((r) => r.date && r.date >= from && r.date < to);
    const n = inWin.length;
    const missingCost = inWin.filter((r) => r.cost == null).length;
    const km = (interp(pts, +to) ?? 0) - (interp(pts, +from) ?? 0);
    const eff = rows.filter((r) => r.date && r.date >= from && r.date < to && r.kmPerKWh != null);
    const effKm = eff.reduce((t, r) => t + r.km, 0), effE = eff.reduce((t, r) => t + r.km / r.kmPerKWh, 0);
    return {
      spend, kWh, n, km, missingCost,
      perKWh: paidKWh > 0 ? spend / paidKWh : null,
      per100: km > 50 ? spend / km * 100 : null,
      kmPerKWh: effE > 0 ? effKm / effE : null,
      perCharge: n ? spend / n : null,
      petrol: petrolBetween(pts, from, to, settings),
    };
  }

  function addMonths(d, n) { return new Date(d.getFullYear(), d.getMonth() + n, 1); }

  function compute(data, settings, now) {
    now = now || new Date();
    const rows = derive(data.sessions, settings);
    const pts = odoPoints(rows.map((r) => r.s), data.odometerReadings);
    const dated = rows.filter((r) => r.date);
    if (!dated.length) return { rows, empty: true };
    const first = dated[0].date, last = dated[dated.length - 1].date;
    const lastOdo = pts.length ? pts[pts.length - 1][1] : null;
    const firstOdo = pts.length ? pts[0][1] : null;

    const y1 = new Date(now - 365 * DAY), y2 = new Date(now - 730 * DAY);
    const last12 = windowStats(rows, pts, y1, now, settings);
    const prev12 = windowStats(rows, pts, y2, y1, settings);
    const life = windowStats(rows, pts, new Date(0), new Date(+now + DAY), settings);
    life.spend += settings.costBeforeLog || 0;
    life.km = lastOdo - (settings.odoAtPurchase || 0);
    life.per100 = life.km > 0 ? life.spend / life.km * 100 : null;
    const preKm = Math.max(0, (firstOdo ?? 0) - (settings.odoAtPurchase || 0));
    life.petrol = petrolBetween(pts, new Date(0), new Date(+now + DAY), settings) + preKm * settings.petrolLper100 / 100 * petrolPriceAt(first, settings);

    // Monthly series
    const months = [];
    for (let m = new Date(first.getFullYear(), first.getMonth(), 1); m <= now; m = addMonths(m, 1)) {
      const nx = addMonths(m, 1);
      const w = windowStats(rows, pts, m, nx > now ? now : nx, settings);
      w.key = monthKey(m); w.date = m;
      months.push(w);
    }
    // Rolling 12-month cost per 100 km, month by month
    months.forEach((m, i) => {
      if (i < 11) { m.roll12 = null; return; }
      const from = months[i - 11].date, to = addMonths(m.date, 1);
      m.roll12 = windowStats(rows, pts, from, to > now ? now : to, settings).per100;
      m.petrolRoll12 = settings.petrolLper100 * avgPetrolPrice(from, to > now ? now : to, settings);
    });
    // Cumulative EV vs petrol
    let ce = settings.costBeforeLog || 0, cp = 0;
    months.forEach((m) => { ce += m.spend; cp += m.petrol; m.cumEV = ce; m.cumPetrol = cp; });

    // Years
    const years = [];
    for (let y = first.getFullYear(); y <= now.getFullYear(); y++) {
      const w = windowStats(rows, pts, new Date(y, 0, 1), new Date(Math.min(+new Date(y + 1, 0, 1), +now)), settings);
      w.year = y; years.push(w);
    }

    // Efficiency by calendar month (all years)
    const season = Array.from({ length: 12 }, (_, i) => ({ month: i, km: 0, e: 0, n: 0 }));
    for (const r of rows) if (r.date && r.kmPerKWh != null) {
      const b = season[r.date.getMonth()]; b.km += r.km; b.e += r.km / r.kmPerKWh; b.n++;
    }
    season.forEach((b) => (b.kmPerKWh = b.e ? b.km / b.e : null));

    // Suppliers
    const sup = {};
    for (const r of rows) {
      const k = r.s.supplier || 'Unknown';
      const o = (sup[k] = sup[k] || { name: k, n: 0, kWh: 0, spend: 0, paidKWh: 0, last: null, lastPrice: null });
      o.n++; o.kWh += r.kWh || 0; o.spend += r.cost || 0;
      if (r.cost > 0 && r.kWh) o.paidKWh += r.kWh;
      if (r.date && r.costPerKWh && r.cost > 0 && (!o.last || r.date > o.last)) { o.last = r.date; o.lastPrice = r.costPerKWh; }
    }
    const suppliers = Object.values(sup).map((o) => ({ ...o, perKWh: o.paidKWh ? o.spend / o.paidKWh : null }))
      .sort((a, b) => b.spend - a.spend);

    return { rows, pts, first, last, lastOdo, firstOdo, last12, prev12, life, months, years, season, suppliers, petrolPer100: settings.petrolLper100 * avgPetrolPrice(y1, now, settings), petrolPriceNow: petrolPriceAt(now, settings) };
  }


  // ---------- Battery health ----------
  // Energy the charger delivers for 0-100% of the battery, from charges that added at least 30%.
  // As the battery ages, 100% holds less, so this figure falls. Compared with your first 12 months.
  function batteryHealth(rows, now) {
    now = now || new Date();
    const pts = rows.filter((r) => r.date && r.kWh > 3 && num(r.s.startPct) != null && num(r.s.endPct) != null && r.s.endPct - r.s.startPct >= 30
      && !(r.s.estimated || []).includes('kWh'))
      .map((r) => ({ date: r.date, full: r.kWh / (r.s.endPct - r.s.startPct) * 100, supplier: r.s.supplier || 'Unknown' }))
      .filter((p) => p.full > 30 && p.full < 80);
    if (pts.length < 8) return { pts, enough: false };
    const t0 = +pts[0].date;
    const base = pts.filter((p) => +p.date < t0 + 365 * DAY);
    const recent = pts.filter((p) => +p.date >= +now - 365 * DAY);
    const baseline = median(base.map((p) => p.full));
    const current = recent.length >= 4 ? median(recent.map((p) => p.full)) : null;
    // Rolling 12-month median, month by month
    const trend = [];
    for (let m = new Date(pts[0].date.getFullYear(), pts[0].date.getMonth() + 11, 1); m <= now; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
      const to = new Date(m.getFullYear(), m.getMonth() + 1, 1), from = new Date(+to - 365 * DAY);
      const w = pts.filter((p) => p.date >= from && p.date < to).map((p) => p.full);
      if (w.length >= 4) trend.push({ date: m, value: median(w), n: w.length });
    }
    // Typical spread of single readings, to say how small a change can be seen
    const dev = median(pts.map((p) => Math.abs(p.full - baseline)));
    return { pts, enough: true, baseline, current, soh: current ? current / baseline : null, nBase: base.length, nRecent: recent.length, trend, noisePct: dev / baseline };
  }

  // Efficiency (km per kWh) for each calendar month of each year, and range by season and year.
  function effByYearMonth(rows) {
    const out = {};
    for (const r of rows) if (r.date && r.kmPerKWh != null) {
      const y = r.date.getFullYear(), m = r.date.getMonth();
      const o = (out[y] = out[y] || Array.from({ length: 12 }, () => ({ km: 0, e: 0 })));
      o[m].km += r.km; o[m].e += r.km / r.kmPerKWh;
    }
    const years = Object.keys(out).map(Number).sort();
    return years.map((y) => ({ year: y, months: out[y].map((b) => (b.e ? b.km / b.e : null)) }));
  }
  const SEASONS = ['Winter', 'Spring', 'Summer', 'Autumn']; // Dec-Feb, Mar-May, Jun-Aug, Sep-Nov
  function seasonOf(d) { const m = d.getMonth(); return m === 11 || m < 2 ? 0 : m < 5 ? 1 : m < 8 ? 2 : 3; }
  function seasonsByYear(rows) {
    const out = {};
    for (const r of rows) if (r.date && r.kmPerKWh != null) {
      const s = seasonOf(r.date), y = r.date.getMonth() === 11 ? r.date.getFullYear() + 1 : r.date.getFullYear(); // December counts with the following winter
      const o = (out[y] = out[y] || Array.from({ length: 4 }, () => ({ km: 0, e: 0, n: 0 })));
      o[s].km += r.km; o[s].e += r.km / r.kmPerKWh; o[s].n++;
    }
    return Object.keys(out).map(Number).sort().map((y) => ({ year: y, seasons: out[y].map((b) => (b.n >= 2 && b.e ? { kmPerKWh: b.km / b.e, km: b.km, n: b.n } : null)) }));
  }

  // ---------- Gap finder ----------
  // Grid kWh per 1% of battery, learned from complete sessions.
  function kWhPerPct(rows) {
    const r = rows.filter((x) => x.kWh > 2 && num(x.s.startPct) != null && num(x.s.endPct) != null && x.s.endPct - x.s.startPct >= 10)
      .map((x) => x.kWh / (x.s.endPct - x.s.startPct));
    return { value: median(r), n: r.length };
  }
  // Typical price for a supplier near a date: median of that supplier's paid sessions within 120 days, else nearest 5.
  function priceNear(rows, supplier, date) {
    const paid = rows.filter((r) => r.cost > 0 && r.costPerKWh && r.date && (!supplier || r.s.supplier === supplier));
    if (!paid.length) return supplier ? priceNear(rows, null, date) : null;
    const t = date ? +date : +paid[paid.length - 1].date;
    const near = paid.filter((r) => Math.abs(+r.date - t) < 120 * DAY);
    const pick = near.length >= 2 ? near : [...paid].sort((a, b) => Math.abs(+a.date - t) - Math.abs(+b.date - t)).slice(0, 5);
    return { value: median(pick.map((r) => r.costPerKWh)), n: pick.length, supplierUsed: supplier && paid[0].s.supplier === supplier ? supplier : null };
  }

  // Typical charging power (kW) at a site, learned from charges with real start and end times.
  // Order: same location, then same supplier, then all charges.
  function typicalKW(rows, location, supplier) {
    const real = rows.filter((r) => r.kW && r.kW > 1 && r.kW < 60 && !(r.s.estimated || []).some((k) => k === 'start' || k === 'end' || k === 'kWh'));
    for (const [label, f] of [[location, (r) => location && r.s.location === location], [supplier, (r) => supplier && r.s.supplier === supplier], ['all your charges', () => true]]) {
      const v = real.filter(f).map((r) => r.kW);
      if (v.length >= 3) return { value: median(v), n: v.length, basis: label };
    }
    return null;
  }
  const hhmm = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  function addMinutes(isoLocal, m) {
    const d = new Date(isoLocal); d.setMinutes(d.getMinutes() + Math.round(m));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + 'T' + hhmm(d);
  }

  function findGaps(data, settings, now) {
    now = now || new Date();
    const rows = derive(data.sessions, settings);
    const pts = odoPoints(rows.map((r) => r.s), data.odometerReadings);
    const perPct = kWhPerPct(rows);
    const gaps = [], closed = [];
    rows.forEach((r, i) => {
      const s = r.s, fix = {}, why = [], missing = [];
      if (!r.date) {
        missing.push('date');
        const t = num(s.odoKm) != null ? interpTime(pts, s.odoKm) : null;
        if (t) { fix.start = new Date(t).toISOString().slice(0, 10); why.push('date estimated from odometer readings either side'); }
      }
      if (num(s.odoKm) == null) {
        missing.push('odometer');
        if (r.date) { const v = interp(pts, +r.date, true); if (v != null) { fix.odoKm = Math.round(v); why.push('odometer estimated from readings either side'); } else why.push('add an odometer reading dated after this charge and an estimate will appear'); }
      }
      if (!s.supplier) missing.push('supplier');
      if (r.kWh == null) {
        missing.push('kWh');
        if (perPct.value && num(s.startPct) != null && num(s.endPct) != null) {
          fix.kWh = +(perPct.value * (s.endPct - s.startPct)).toFixed(2);
          why.push(`kWh from ${s.startPct}% to ${s.endPct}% at your typical ${perPct.value.toFixed(3)} kWh per 1% (from ${perPct.n} sessions)`);
        }
      }
      if (num(s.cost) == null) {
        missing.push('cost');
        const kwh = r.kWh ?? fix.kWh;
        const p = priceNear(rows, s.supplier, r.date || (fix.start && toDate(fix.start)));
        if (kwh != null && p && p.value) {
          fix.cost = +(kwh * p.value).toFixed(2);
          why.push(`cost at €${p.value.toFixed(3)}/kWh, the median ${p.supplierUsed ? p.supplierUsed + ' price' : 'price across all suppliers'} around that date`);
        }
      }
      // Times: assume a 10:00 start and work out the end from kWh and the site's usual charging power
      const day = (s.start && s.start.slice(0, 10)) || fix.start;
      const noTime = !s.start || s.start.length === 10;
      const noEnd = !s.end;
      if (day && (noTime || noEnd)) {
        if (r.date) missing.push('times');
        const startT = noTime ? day + 'T10:00' : s.start;
        const kwh = r.kWh ?? fix.kWh;
        const kw = kwh != null ? typicalKW(rows, s.location, s.supplier) : null;
        if (noTime) fix.start = startT;
        if (kw && kw.value) {
          fix.end = addMinutes(startT, kwh / kw.value * 60);
          why.push(`${noTime ? 'start assumed 10:00; ' : ''}end at ${fix.end.slice(11)} from ${kwh.toFixed(1)} kWh at ${kw.value.toFixed(1)} kW, your typical speed at ${kw.basis} (${kw.n} charges)`);
        } else if (noTime) why.push('start assumed 10:00');
      }
      if (missing.length && s.gapClosed) closed.push({ id: s.id, session: s, missing, fix });
      else if (missing.length) gaps.push({ id: s.id, session: s, missing, fix, why, important: missing.some((m) => m !== 'times') });
    });
    // Unlogged period: odometer reading later than the last session
    const lastSession = rows.filter((r) => num(r.s.odoKm) != null).pop();
    const lastRead = (data.odometerReadings || []).filter((r) => num(r.odoKm) != null).sort((a, b) => a.odoKm - b.odoKm).pop();
    let unlogged = null;
    if (lastSession && lastRead && lastRead.odoKm > lastSession.s.odoKm + 100) {
      const est = Math.round((lastRead.odoKm - lastSession.s.odoKm) / 250);
      const loggedSince = lastSession.date ? rows.filter((r) => r.date && r.date > lastSession.date).length : 0;
      if (loggedSince < est) unlogged = { fromKm: lastSession.s.odoKm, toKm: lastRead.odoKm, since: lastSession.date, estCharges: est - loggedSince };
    }
    const lastDated = rows.filter((r) => r.date).pop();
    const daysSinceLast = lastDated ? Math.floor((now - lastDated.date) / DAY) : null;
    return { gaps, closed, perPct, unlogged, daysSinceLast };
  }


  // ---------- Matching imported sessions ----------
  // Supplier names vary ("ESB ecars", "ESB ecar connect", "Applegreen Electric"...). Map to one name.
  function canonicalSupplier(x) {
    if (!x) return null;
    const t = String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (/esb|ecar/.test(t)) return 'ESB';
    if (/applegreen|apple/.test(t)) return 'Applegreen';
    if (/gocharge/.test(t)) return 'GoCharge';
    if (/ezo|easygo/.test(t)) return 'EasyGo/EZO';
    if (/ubitricity/.test(t)) return 'Ubitricity';
    if (/ionity/.test(t)) return 'Ionity';
    if (/tesla/.test(t)) return 'Tesla';
    return String(x).trim();
  }
  // Map an app's charge point text ("Tesco, Tesco, Airside (R125), Swords, Dublin (1791)") to a location
  // name already in use, so the same site is never spelled two ways. Falls back to a tidied short form.
  const STOP = new Set(['dublin', 'ireland', 'co', 'county', 'the', 'and', 'road', 'street', 'swords']);
  const words = (t) => String(t || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
  function canonicalLocation(read, known, preferred) {
    if (!read) return null;
    const rw = new Set(words(read));
    const pos = (w) => { const i = words(read).indexOf(w); return i < 0 ? 99 : i; };
    let best = null, bestScore = 0;
    for (const k of known || []) {
      const kw = words(k).filter((w) => w.length >= 3);
      if (!kw.length) continue;
      const key = kw.filter((w) => !STOP.has(w));
      const must = key.length ? key : kw;
      if (!must.every((w) => rw.has(w))) continue;
      // More words matched wins; then a location already used with this supplier; then the name that comes first
      const score = kw.filter((w) => rw.has(w)).length * 1000 + (preferred && preferred.has(k) ? 500 : 0) + (100 - Math.min(...must.map(pos)));
      if (score > bestScore) { best = k; bestScore = score; }
    }
    if (best) return best;
    // Tidy: drop "(1791)" codes, country/county, repeated words
    const parts = String(read).replace(/\([^)]*\)/g, '').split(',').map((x) => x.trim()).filter((x) => x && !/^(ireland|dublin|co\.? dublin)$/i.test(x));
    const seen = new Set(), out = [];
    for (const x of parts) { const k = x.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(x); } }
    return out.slice(0, 2).join(', ') || null;
  }

  // Checks on one read session. Returns a list of problems in plain words.
  function sanity(p, now) {
    now = now || new Date();
    const issues = [];
    const d = toDate(p.start);
    if (!d) issues.push('no date');
    else {
      if (d > new Date(+now + DAY)) issues.push('date is in the future');
      if (d < new Date('2022-07-01')) issues.push('date is before you had the car');
    }
    if (p.kWh != null && (p.kWh <= 0 || p.kWh > 65)) issues.push(`${p.kWh} kWh is more than the battery holds`);
    if (p.cost != null && p.cost < 0) issues.push('negative cost');
    if (p.kWh > 0 && p.cost > 0) {
      const r = p.cost / p.kWh;
      if (r < 0.1 || r > 1.2) issues.push(`€${r.toFixed(2)} per kWh looks wrong`);
    }
    if (p.startPct != null && p.endPct != null && p.endPct < p.startPct) issues.push('battery % goes down');
    return issues;
  }

  const CMP = ['supplier', 'location', 'start', 'end', 'kWh', 'cost', 'startPct', 'endPct'];
  function sameValue(k, a, b) {
    if (k === 'kWh') return Math.abs(a - b) < 0.05;
    if (k === 'cost') return Math.abs(a - b) < 0.015;
    if (k === 'start' || k === 'end') {
      const da = toDate(a), db = toDate(b);
      if (!da || !db) return false;
      if (a.length === 10 || b.length === 10) return a.slice(0, 10) === b.slice(0, 10);
      return Math.abs(da - db) <= 90 * 60000; // app clocks and hand-typed times differ a little
    }
    if (k === 'location') return true; // free text: never flagged, never overwritten
    if (k === 'supplier') return canonicalSupplier(a) === canonicalSupplier(b);
    return a === b;
  }
  // Find the stored charge a read session refers to. Order: the app's session ID; same day and
  // near-identical kWh (whatever the supplier is called); same day and compatible supplier.
  function findMatch(sessions, p, exclude) {
    const live = sessions.filter((s) => !s.deleted && !(exclude && exclude.has(s.id)));
    if (p.extId) {
      const byId = live.find((s) => s.extId && String(s.extId) === String(p.extId));
      if (byId) return byId;
    }
    const pd = toDate(p.start);
    if (!pd) return null;
    const day = p.start.slice(0, 10);
    const sameDay = live.filter((s) => s.start && s.start.slice(0, 10) === day);
    if (p.kWh != null) {
      const e = sameDay.find((s) => s.kWh != null && Math.abs(s.kWh - p.kWh) < 0.1);
      if (e) return e;
    }
    // A different session ID from the same app means a different charge
    const supOk = (s) => !s.supplier || !p.supplier || sameValue('supplier', s.supplier, p.supplier);
    const cands = sameDay.filter((s) => supOk(s) && !(s.extId && p.extId && String(s.extId) !== String(p.extId)) && !(s.kWh != null && p.kWh != null && Math.abs(s.kWh - p.kWh) >= 0.1 && !(s.estimated || []).includes('kWh')));
    if (cands.length) return cands.sort((x, y) => Math.abs(toDate(x.start) - pd) - Math.abs(toDate(y.start) - pd))[0];
    // Logged a day or two out, with the same energy
    if (p.kWh != null) {
      const near = live.find((s) => s.start && Math.abs(toDate(s.start) - pd) <= 2 * DAY && s.kWh != null && Math.abs(s.kWh - p.kWh) < 0.1);
      if (near) return near;
    }
    return null;
  }
  // Normalise one read session before matching
  // known: [{ name, supplier }] locations already in use
  function normaliseRead(p, known) {
    const q = { ...p };
    q.supplier = canonicalSupplier(p.supplier);
    const names = [...new Set((known || []).map((k) => k.name))];
    const pref = new Set((known || []).filter((k) => k.supplier && canonicalSupplier(k.supplier) === q.supplier).map((k) => k.name));
    q.location = canonicalLocation(p.location, names, pref);
    if (q.extId != null) q.extId = String(q.extId).replace(/\s/g, '');
    return q;
  }
  function classify(sessions, p, exclude) {
    const match = findMatch(sessions, p, exclude);
    const read = {};
    for (const k of CMP) if (p[k] != null && p[k] !== '') read[k] = p[k];
    if (p.extId) read.extId = String(p.extId);
    const issues = sanity(p);
    if (!match) return { status: 'new', match: null, merged: { ...read, source: 'screenshot' }, filled: [], diffs: [], issues };
    const est = new Set(match.estimated || []);
    const merged = { ...match }, filled = [], diffs = [];
    for (const k of Object.keys(read)) {
      const have = match[k];
      if (k === 'extId') { if (!have) merged.extId = read.extId; continue; }
      if (have == null || have === '' || est.has(k)) { merged[k] = read[k]; filled.push(k); est.delete(k); continue; }
      if (k === 'start' && have.length === 10 && read.start.length > 10 && sameValue('start', have, read.start)) { merged.start = read.start; filled.push('time'); continue; }
      if (!sameValue(k, have, read[k])) diffs.push({ field: k, have, read: read[k] });
    }
    if (est.size) merged.estimated = [...est]; else delete merged.estimated;
    const status = diffs.length ? 'differs' : filled.filter((f) => f !== 'location').length ? 'fill' : 'same';
    return { status, match, merged, filled, diffs, issues };
  }
  // Classify a whole batch: two read sessions can never claim the same stored charge.
  function classifyAll(sessions, list, known) {
    const used = new Set();
    return list.map((raw) => {
      const p = normaliseRead(raw, known);
      const c = classify(sessions, p, used);
      if (c.match) used.add(c.match.id);
      return { p, c };
    });
  }

  // Pairs of stored charges that look like the same charge entered twice.
  function findDuplicates(sessions) {
    const live = sessions.filter((s) => !s.deleted && s.start);
    const out = [], seen = new Set();
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      const sameId = a.extId && b.extId && String(a.extId) === String(b.extId);
      const sameDayKWh = a.start.slice(0, 10) === b.start.slice(0, 10) && a.kWh != null && b.kWh != null && Math.abs(a.kWh - b.kWh) < 0.1;
      if ((sameId || sameDayKWh) && !seen.has(a.id) && !seen.has(b.id)) {
        // Keep the one with more filled-in fields (ties: the older record)
        const filled = (s) => CMP.concat(['odoKm']).filter((k) => s[k] != null && s[k] !== '').length;
        const keep = filled(b) > filled(a) ? b : a, drop = keep === a ? b : a;
        out.push({ keep, drop });
        seen.add(a.id); seen.add(b.id);
      }
    }
    return out;
  }
  // Merge a duplicate into the record kept: fill blanks only.
  function mergeDuplicate(keep, drop) {
    const m = { ...keep };
    for (const k of Object.keys(drop)) if (!['id', 'updatedAt', 'deleted'].includes(k) && (m[k] == null || m[k] === '')) m[k] = drop[k];
    return m;
  }

  // ---------- Merge (sync) ----------
  // Union by id; newer updatedAt wins. Deleted records are kept as tombstones.
  function mergeLists(a, b) {
    const m = new Map();
    for (const x of [...(a || []), ...(b || [])]) {
      const cur = m.get(x.id);
      if (!cur || (x.updatedAt || '') > (cur.updatedAt || '')) m.set(x.id, x);
    }
    return [...m.values()];
  }
  function merge(local, remote) {
    return {
      version: 1,
      sessions: mergeLists(local.sessions, remote.sessions),
      odometerReadings: mergeLists(local.odometerReadings, remote.odometerReadings),
      settings: ((remote.settings && remote.settings.updatedAt) || '') > ((local.settings && local.settings.updatedAt) || '') ? remote.settings : local.settings,
    };
  }

  const api = { batteryHealth, effByYearMonth, seasonsByYear, SEASONS, petrolPriceAt, PETROL_IE, classify, classifyAll, findMatch, findDuplicates, mergeDuplicate, canonicalSupplier, canonicalLocation, sanity, normaliseRead, toDate, monthKey, median, ordered, derive, compute, findGaps, merge, mergeLists, interp, odoPoints };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.EVMetrics = api;
})(typeof window !== 'undefined' ? window : globalThis);
