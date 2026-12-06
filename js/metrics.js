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
      out.minutes = d && e && s.end && s.end.length > 10 && e > d ? (e - d) / 60000 : null;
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
      petrol: km * settings.petrolLper100 / 100 * settings.petrolPrice,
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
    life.petrol = life.km * settings.petrolLper100 / 100 * settings.petrolPrice;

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

    return { rows, pts, first, last, lastOdo, firstOdo, last12, prev12, life, months, years, season, suppliers, petrolPer100: settings.petrolLper100 * settings.petrolPrice };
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

  function findGaps(data, settings, now) {
    now = now || new Date();
    const rows = derive(data.sessions, settings);
    const pts = odoPoints(rows.map((r) => r.s), data.odometerReadings);
    const perPct = kWhPerPct(rows);
    const gaps = [];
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
      if (r.date && s.start && s.start.length === 10) missing.push('times');
      if (missing.length) gaps.push({ id: s.id, session: s, missing, fix, why, important: missing.some((m) => m !== 'times') });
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
    return { gaps, perPct, unlogged, daysSinceLast };
  }


  // ---------- Matching imported sessions ----------
  // Compare a session read from an app against what is stored.
  // Returns { status: 'same' | 'fill' | 'differs' | 'new', match, merged, filled: [], diffs: [{field, have, read}] }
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
    if (k === 'location') return true; // free text, never worth flagging
    if (k === 'supplier') return String(a).toLowerCase().replace(/[^a-z]/g, '').slice(0, 5) === String(b).toLowerCase().replace(/[^a-z]/g, '').slice(0, 5);
    return a === b;
  }
  function findMatch(sessions, p) {
    const live = sessions.filter((s) => !s.deleted);
    if (p.extId) {
      const byId = live.find((s) => s.extId === String(p.extId) && (!p.supplier || !s.supplier || sameValue('supplier', s.supplier, p.supplier)));
      if (byId) return byId;
    }
    const pd = toDate(p.start);
    if (!pd) return null;
    const day = p.start.slice(0, 10);
    const supOk = (s) => !s.supplier || !p.supplier || sameValue('supplier', s.supplier, p.supplier);
    const sameDay = live.filter((s) => s.start && s.start.slice(0, 10) === day && supOk(s));
    if (sameDay.length === 1) return sameDay[0];
    if (sameDay.length > 1) {
      // Pick the closest by kWh, then by time
      return sameDay.sort((a, b) => (Math.abs((a.kWh ?? 1e9) - (p.kWh ?? 0)) - Math.abs((b.kWh ?? 1e9) - (p.kWh ?? 0))) || Math.abs(toDate(a.start) - pd) - Math.abs(toDate(b.start) - pd))[0];
    }
    // A charge logged a day or two out, with the same energy
    if (p.kWh != null) {
      const near = live.find((s) => s.start && Math.abs(toDate(s.start) - pd) <= 2 * DAY && s.kWh != null && Math.abs(s.kWh - p.kWh) < 0.1 && supOk(s));
      if (near) return near;
    }
    return null;
  }
  function classify(sessions, p) {
    const match = findMatch(sessions, p);
    const read = {};
    for (const k of CMP) if (p[k] != null && p[k] !== '') read[k] = p[k];
    if (p.extId) read.extId = String(p.extId);
    if (!match) return { status: 'new', match: null, merged: { ...read, source: 'screenshot' }, filled: [], diffs: [] };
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
    return { status, match, merged, filled, diffs };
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

  const api = { classify, findMatch, toDate, monthKey, median, ordered, derive, compute, findGaps, merge, mergeLists, interp, odoPoints };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.EVMetrics = api;
})(typeof window !== 'undefined' ? window : globalThis);
