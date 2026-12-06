(function () {
  'use strict';
  const M = window.EVMetrics, S = window.EVStore, R = window.EVReader;
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = (v, dp = 2) => (v == null ? '–' : (v < 0 ? '−' : '') + '€' + Math.abs(v).toLocaleString('en-IE', { minimumFractionDigits: dp, maximumFractionDigits: dp }));
  const n0 = (v) => (v == null ? '–' : Math.round(v).toLocaleString('en-IE'));
  const n1 = (v, dp = 1) => (v == null ? '–' : v.toLocaleString('en-IE', { minimumFractionDigits: dp, maximumFractionDigits: dp }));
  const CAT = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']; // validated dark categorical order
  let BATT = 52; // set from settings on each render; km per 1% = km/kWh × battery/100
  const pp = (v) => (v == null ? null : v * BATT / 100);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDate = (s) => { const d = M.toDate(s); return d ? d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() : 'No date'; };
  const fmtTime = (s) => (s && s.length > 10 ? s.slice(11, 16) : '');
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const FIELDS = ['start', 'end', 'supplier', 'location', 'odoKm', 'startPct', 'endPct', 'kWh', 'cost', 'notes'];
  const NUMERIC = ['odoKm', 'startPct', 'endPct', 'kWh', 'cost'];

  // Bump APP_VERSION and add a CHANGELOG entry (newest first) with every release.
  const APP_VERSION = '1.11.0';
  const CHANGELOG = [
    ['1.11.0', '2026-12-06', ['Dashboard photo reader on the Add page: photograph the instrument cluster at any time to record odometer, battery % and range, with the date and time taken from the photo. Check and correct before saving', 'Odometer readings now keep the time as well as the date, plus battery % and range, and show where they sit relative to the charges either side', 'The battery level in the centre display uses your latest dashboard reading when it is newer than your last charge', 'Network prices sorted dearest first']],
    ['1.10.2', '2026-12-06', ['Battery health now shows in the centre display at the top; tap it for the detail further down']],
    ['1.10.1', '2026-12-06', ['Network prices reworked: choose 12 months, 3 years or all time; plain-English explanation; each network shown against your average; cheapest and dearest called out', 'Battery health: "How this is calculated" explanation']],
    ['1.10.0', '2026-12-06', ['Battery health: state-of-health estimate from the energy a full charge takes now against your first year, with a trend chart', 'Efficiency year on year: one line per year, month by month, to spot a battery losing capacity', 'Range by season, year on year: km per full charge in winter, spring, summer and autumn']],
    ['1.9.0', '2026-12-06', ['Petrol comparison now uses real-world data: 6.4 L/100 km, the owner-reported average for the 2019-on Clio 1.0 TCe petrol (was the 5.4 official figure)', 'Petrol cost uses the actual Irish pump price for each month since 2022 (AA Ireland survey, then the EU Weekly Oil Bulletin), not one fixed €1.80', 'The petrol line on the cost chart and the red line on the cost dial follow those prices', 'Switch back to a fixed price in Settings if you prefer']],
    ['1.8.1', '2026-12-06', ['Efficiency is now shown as km per 1% of battery everywhere (dial, trip computer, charts and tables), with the range per full charge under the dial', 'Cost dial rescaled: 0 to 15 in steps of 3, cleaner labels, petrol red line about two-thirds round']],
    ['1.8.0', '2026-12-06', ['New look: the dashboard is now an instrument cluster, with a cost dial (€ per 100 km, with the petrol red line) and an efficiency dial, needles that sweep on start-up, and a ghost marker for the previous 12 months', 'Centre display: savings against petrol, odometer, battery level after your last charge, last charge details and one message at a time for anything that needs you', 'Warning lights for eco, gaps, charges to log, sync and backup; tap one to go straight to it', 'Trip computers A (last 12 months) and B (since you started), and a price-per-kWh bar for each network', 'Dark cockpit theme throughout, with a bottom tab bar on phones']],
    ['1.7.0', '2026-12-06', ['Estimated charge times: where a start or end time is missing, the start is assumed to be 10:00 and the end is worked out from the kWh and your usual charging speed at that site (or that supplier, or all charges)', 'Use estimate for one charge, or Use all estimated times', 'Estimated times are shaded and left out of your charging speed figures']],
    ['1.6.0', '2026-12-06', ['Close a gap when the real data can\'t be found: use the estimate and close, or close and leave blank', 'Closed gaps are listed on the Gaps page and can be reopened', 'Dashboard warnings ignore closed gaps']],
    ['1.5.0', '2026-12-06', ['Undo straight after deleting a charge', 'Recently deleted list at the foot of Sessions, with Restore', 'Charges deleted by earlier versions can be found in your Gist version history and restored']],
    ['1.4.0', '2026-12-06', ['Screenshot reading tightened: the app\'s session ID is matched first, supplier names are standardised (ESB, ESB ecars and ecar connect are one supplier), and locations are mapped to the names you already use', 'Sessions are cross-checked against the totals printed on the screen, with an automatic second read if they do not add up', 'Sanity checks (date, kWh, price per kWh); doubtful rows are left unticked', 'Undo the last screenshot import', 'Duplicate finder on the Gaps page, with merge', 'Supplier and location names written by earlier versions are tidied automatically']],
    ['1.3.0', '2026-12-06', ['Gaps are re-checked every time you save a charge, screenshot or odometer reading, with a summary of what closed', 'Odometer estimates no longer guess beyond your latest reading: add a reading to unlock them', 'The unlogged-period warning clears once the missing charges are added']],
    ['1.2.0', '2026-12-06', ['Version number and What\'s new in Settings', 'One-tap backup download from Settings and the dashboard footer', 'You are told when the app has been updated']],
    ['1.1.0', '2026-12-06', ['Reads long scrolling history screenshots (e.g. Applegreen Charge history)', 'Each session is matched to your charges: fills gaps, new, differs or already recorded', 'Review list with tick boxes before anything is saved', 'Session IDs from the apps are stored, so re-importing never duplicates']],
    ['1.0.0', '2026-12-06', ['First release: dashboard, charts, year and supplier tables', 'Add charges by hand or from screenshots', 'Gap finder with estimates', 'Sync across devices through a secret GitHub Gist']],
  ];
  function downloadBackup() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([S.exportJSON()], { type: 'application/json' }));
    a.download = `ev-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    S.setDevice({ lastBackup: new Date().toISOString() });
  }

  // ---- Gap re-check after new data ----
  function gapSnapshot() {
    const g = M.findGaps(S.view(), S.settings());
    const m = new Map(), fx = new Map();
    g.gaps.filter((x) => x.important).forEach((x) => { m.set(x.id, x.missing.filter((f) => f !== 'times')); fx.set(x.id, Object.keys(x.fix).length); });
    return { m, fx, unlogged: g.unlogged };
  }
  let gapReport = '';
  function recheckGaps(before) {
    const after = gapSnapshot();
    let closed = 0, narrowed = 0, opened = 0, newEst = 0;
    before.m.forEach((miss, id) => {
      const now = after.m.get(id);
      if (!now) closed++; else if (now.length < miss.length) narrowed++;
      else if (after.fx.get(id) > before.fx.get(id)) newEst++;
    });
    after.m.forEach((_, id) => { if (!before.m.has(id)) opened++; });
    const unloggedClosed = before.unlogged && !after.unlogged;
    const bits = [];
    if (closed) bits.push(`${closed} gap${closed === 1 ? '' : 's'} closed`);
    if (narrowed) bits.push(`${narrowed} partly filled`);
    if (unloggedClosed) bits.push('the unlogged period since your last charge is now covered');
    if (newEst) bits.push(`${newEst} now ha${newEst === 1 ? 's an estimate' : 've estimates'} you can apply`);
    if (opened) bits.push(`${opened} new charge${opened === 1 ? '' : 's'} need${opened === 1 ? 's' : ''} an odometer reading or battery %`);
    const left = after.m.size + (after.unlogged ? 1 : 0);
    gapReport = `Gaps re-checked: ${bits.length ? bits.join(', ') + '. ' : 'no change. '}${left ? `${left} still open. <a href="#" data-go="gaps">Review gaps</a>` : 'No gaps left.'}`;
    return gapReport;
  }

  let view = 'dash';
  let charts = [];
  let dashRange = '3y';
  let priceRange = '1y';

  function toast(msg, action) {
    const t = $('#toast');
    t.innerHTML = esc(msg) + (action ? ` <button class="btn" style="margin-left:10px;padding:3px 10px">${esc(action.label)}</button>` : '');
    t.classList.toggle('act', !!action);
    if (action) t.querySelector('button').onclick = () => { t.classList.remove('on'); action.run(); };
    t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), action ? 8000 : 2600);
  }
  function show(v) {
    view = v;
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    document.querySelectorAll('section.view').forEach((s) => s.classList.toggle('on', s.id === 'v-' + v));
    render();
    window.scrollTo(0, 0);
  }
  $('#nav').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(b.dataset.v); });
  document.addEventListener('click', (e) => { const a = e.target.closest('[data-go]'); if (a) { e.preventDefault(); show(a.dataset.go); } });

  function knownSuppliers() {
    const set = new Set(['ESB', 'Applegreen', 'GoCharge', 'EasyGo/EZO']);
    S.sessions().forEach((s) => s.supplier && set.add(s.supplier));
    return [...set];
  }
  function knownLocations(supplier) {
    const set = new Set();
    S.sessions().forEach((s) => s.location && (!supplier || s.supplier === supplier) && set.add(s.location));
    return [...set].sort();
  }

  // ================= Dashboard: instrument cluster =================
  const ICON = {
    dash: '<path d="M3.5 16a8.5 8.5 0 1 1 17 0"/><path d="m12 16 4.5-5"/><circle cx="12" cy="16" r="1.6"/>',
    add: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    sessions: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    gaps: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.3"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    check: '<path d="M5.5 5.5a9 9 0 0 0 0 13M18.5 5.5a9 9 0 0 1 0 13"/><circle cx="12" cy="12" r="6"/><path d="M12 9v3.5M12 15v.3"/>',
    plug: '<path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0zM12 16v5"/>',
    cloud: '<path d="M7 18.5h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.6 1.6A3.5 3.5 0 0 0 7 18.5z"/>',
    backup: '<path d="M12 4v10M8 10.5l4 4 4-4M5 19.5h14"/>',
    leaf: '<path d="M5 19.5C5 11 11 5.5 20 4.5c-.8 9.5-6.5 15-15 15"/><path d="m5 19.5 8-8"/>',
  };
  const svgI = (k, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${ICON[k]}</svg>`;
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let swept = false;
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // A round gauge: 270° sweep, ticks, zones, value arc, needle and a ghost marker for the previous period.
  function dial(o) {
    const C = 100, R = 82, A0 = 135, SPAN = 270;
    const t = (v) => Math.max(0, Math.min(1, (v - o.min) / (o.max - o.min)));
    const ang = (v) => A0 + SPAN * t(v);
    const pt = (r, a) => [C + r * Math.cos(a * Math.PI / 180), C + r * Math.sin(a * Math.PI / 180)].map((n) => n.toFixed(2));
    const arc = (r, v0, v1) => { const a0 = ang(v0), a1 = ang(v1); const [x0, y0] = pt(r, a0), [x1, y1] = pt(r, a1); return `M${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`; };
    const id = o.id;
    let ticks = '';
    for (let v = o.min; v <= o.max + 1e-9; v += o.minor) {
      const maj = Math.abs(v / o.major - Math.round(v / o.major)) < 1e-6;
      const a = ang(v), [x0, y0] = pt(maj ? R - 9 : R - 5, a), [x1, y1] = pt(R - 1, a);
      ticks += `<line class="tk${maj ? ' maj' : ''}" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/>`;
      if (maj) { const [lx, ly] = pt(R - 20, a); ticks += `<text class="tl" x="${lx}" y="${ly}">${o.tickFmt ? o.tickFmt(v) : v}</text>`; }
    }
    const zones = (o.zones || []).map((z) => `<path d="${arc(R + 6, z.from, z.to)}" stroke="${z.color}" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".9"/>${z.label ? (() => { const [x, y] = pt(R + 15, ang(z.from)); return `<text x="${x}" y="${y}" fill="${z.color}" style="font:600 7px var(--num);letter-spacing:.12em" text-anchor="middle" dominant-baseline="central">${z.label}</text>`; })() : ''}`).join('');
    const L = (2 * Math.PI * R * SPAN / 360).toFixed(1);
    const ghost = o.ghost != null ? `<g class="ghost" style="transform:rotate(${ang(o.ghost)}deg)"><path d="M${C + R + 2} ${C}l7 -4v8z" fill="#c9d2dc" opacity=".75"/></g>` : '';
    return `<div class="dialw"><div class="dial" role="img" aria-label="${esc(o.aria)}">
      <svg viewBox="-12 -12 224 224">
        <defs>
          <radialGradient id="${id}F" cx="50%" cy="42%" r="60%"><stop offset="0" stop-color="#16202b"/><stop offset=".75" stop-color="#0a0e13"/><stop offset="1" stop-color="#05070a"/></radialGradient>
          <linearGradient id="${id}B" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b6774"/><stop offset=".5" stop-color="#1c232b"/><stop offset="1" stop-color="#3b4550"/></linearGradient>
          <linearGradient id="${id}V" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${o.c0}"/><stop offset="1" stop-color="${o.c1}"/></linearGradient>
          <linearGradient id="${id}N" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff9a7a"/><stop offset="1" stop-color="var(--needle)"/></linearGradient>
          <filter id="${id}G" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <circle cx="100" cy="100" r="99" fill="none" stroke="url(#${id}B)" stroke-width="3"/>
        <circle cx="100" cy="100" r="96.5" fill="url(#${id}F)"/>
        <path d="${arc(R, o.min, o.max)}" stroke="rgba(255,255,255,.06)" stroke-width="7" fill="none" stroke-linecap="round"/>
        <path class="fill" d="${arc(R, o.min, o.max)}" stroke="url(#${id}V)" stroke-width="7" fill="none" stroke-linecap="round" stroke-dasharray="${L}" stroke-dashoffset="${L}" data-len="${L}" data-t="${o.value == null ? 0 : t(o.value)}" filter="url(#${id}G)"/>
        ${zones}${ticks}${ghost}
        <g class="needle" data-a0="${A0}" data-a1="${A0 + SPAN}" data-a="${o.value == null ? A0 : ang(o.value)}" style="transform:rotate(${A0}deg)" filter="url(#${id}G)">
          <path d="M84 98.6 L100 97.4 L176 99.5 Q178 100 176 100.5 L100 102.6 L84 101.4 Z" fill="url(#${id}N)"/>
        </g>
        <circle cx="100" cy="100" r="8" fill="#151b22" stroke="#3a4652" stroke-width="1.5"/><circle cx="100" cy="100" r="2.5" fill="var(--needle)"/>
      </svg>
      <div class="read"><b>${o.read}</b><span>${o.unit}</span></div>
    </div><div class="cap">${o.cap}</div>${o.chip || ''}</div>`;
  }
  function animateDials(root) {
    const needles = [...root.querySelectorAll('.needle')], fills = [...root.querySelectorAll('.dial .fill')];
    const set = (frac) => {
      needles.forEach((n) => { n.style.transform = `rotate(${frac == null ? n.dataset.a : +n.dataset.a0 + (n.dataset.a1 - n.dataset.a0) * frac}deg)`; });
      fills.forEach((f) => { f.style.strokeDashoffset = f.dataset.len * (1 - (frac == null ? +f.dataset.t : frac)); });
    };
    if (swept || reduceMotion()) { root.querySelectorAll('.needle,.dial .fill').forEach((n) => { n.style.transition = 'none'; }); set(null); swept = true; return; }
    swept = true; // ignition self-test: sweep to full scale, then settle on the reading
    requestAnimationFrame(() => requestAnimationFrame(() => {
      needles.forEach((n) => n.classList.add('sweep')); set(1);
      setTimeout(() => { needles.forEach((n) => n.classList.remove('sweep')); set(null); }, 800);
    }));
  }
  function chip(cur, prev, lowerIsBetter, fmt) {
    if (cur == null || prev == null || !prev) return '';
    const p = (cur - prev) / prev * 100, flat = Math.abs(p) < 1, good = lowerIsBetter ? p < 0 : p > 0;
    return `<i class="${flat ? 'i-flat' : good ? 'i-good' : 'i-bad'}" title="Prior 12 months: ${fmt(prev)}">${p > 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(0)}% vs ${fmt(prev)}</i>`;
  }
  function delta(cur, prev, lowerIsBetter, fmt) {
    if (cur == null || prev == null || !prev) return '';
    const p = (cur - prev) / prev * 100, good = lowerIsBetter ? p < 0 : p > 0;
    const col = Math.abs(p) < 1 ? 'var(--text-secondary)' : good ? 'var(--good)' : 'var(--bad)';
    return `<span style="color:${col}">${p > 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(0)}%</span> vs ${fmt(prev)}`;
  }
  const cell = (k, v, d) => `<div><div class="k">${k}</div><div class="v">${v}</div><div class="d">${d || '&nbsp;'}</div></div>`;
  function odoDigits(km) {
    if (km == null) return '';
    const s = Math.round(km).toString().padStart(6, '0');
    return `<div class="odo" aria-label="Odometer ${n0(km)} km">${[...s].map((d, i) => (i === s.length - 3 ? '<span class="sep"></span>' : '') + `<span class="dg">${d}</span>`).join('')}<small>KM</small></div>`;
  }
  function clockText() { const d = new Date(); return [`${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`, d.toTimeString().slice(0, 5)]; }
  setInterval(() => { const c = $('#mClock'); if (c) c.textContent = clockText()[1]; }, 15000);

  function renderDash() {
    const el = $('#v-dash');
    charts.forEach((c) => c.destroy()); charts = [];
    const st = S.settings();
    BATT = +st.batteryKWh || 52;
    const data = S.view();
    if (!data.sessions.length) {
      el.innerHTML = `<div class="card empty"><h2 style="justify-content:center">No charging data yet</h2><p class="muted">Import your history in Settings, or add your first charge.</p>
        <div class="row" style="justify-content:center"><a class="btn primary" data-go="settings" href="#">Import history</a><a class="btn" data-go="add" href="#">Add a charge</a></div></div>`;
      return;
    }
    const c = M.compute(data, st);
    const bh = M.batteryHealth(c.rows);
    const g = M.findGaps(data, st);
    const L = c.last12, P = c.prev12, life = c.life;
    const car = esc(st.petrolCar.split(' ').slice(0, 2).join(' '));
    const missing = g.gaps.filter((x) => x.important).length;
    const yAgo = new Date(Date.now() - 365 * 86400000);
    const openNoCost = g.gaps.filter((x) => x.missing.includes('cost') && M.toDate(x.session.start) >= yAgo).length;
    const lastBackup = S.dev.lastBackup ? new Date(S.dev.lastBackup) : null;
    const backupDue = !lastBackup || Date.now() - lastBackup > 30 * 86400000;
    const eco = L.per100 != null && L.per100 < c.petrolPer100 * 0.5;
    const syncCls = !S.dev.token ? '' : S.sync.state === 'error' ? 'on red' : S.sync.state === 'ok' ? 'on green' : 'on blue';

    // Message centre: one message, most important first
    let msg = '';
    if (g.unlogged) msg = `<a class="msg amber" href="#" data-go="add">${svgI('plug')}<span>About ${g.unlogged.estCharges} charge${g.unlogged.estCharges === 1 ? '' : 's'} missing since ${fmtDate(g.unlogged.since.toISOString())}. Tap to add them from your apps.</span></a>`;
    else if (g.daysSinceLast > 21) msg = `<a class="msg amber" href="#" data-go="add">${svgI('plug')}<span>No charge logged for ${g.daysSinceLast} days. Tap to add recent charges.</span></a>`;
    else if (missing) msg = `<a class="msg amber" href="#" data-go="gaps">${svgI('check')}<span>${missing} charge${missing === 1 ? ' has' : 's have'} missing figures${openNoCost ? `, ${openNoCost} in the last 12 months with no cost, so recent figures read low` : ''}. Tap to review.</span></a>`;
    else if (backupDue) msg = `<a class="msg" href="#" id="msgBackup">${svgI('backup')}<span>${lastBackup ? 'Last backup over a month ago.' : 'No backup downloaded on this device yet.'} Tap to download one.</span></a>`;

    const lastRow = [...c.rows].reverse().find((r) => r.date);
    const ls = lastRow && lastRow.s;
    const lastBattRead = S.readings().filter((r) => r.batteryPct != null && M.toDate(r.date)).sort((a, b) => M.toDate(a.date) - M.toDate(b.date)).pop();
    const useRead = lastBattRead && (!ls || M.toDate(lastBattRead.date) > M.toDate(ls.end || ls.start));
    const battPct = useRead ? +lastBattRead.batteryPct : ls && ls.endPct != null ? +ls.endPct : null;
    const battTitle = useRead ? `Battery ${lastBattRead.batteryPct}% on ${fmtDate(lastBattRead.date)} ${fmtTime(lastBattRead.date)} (dashboard reading)` : 'Battery at the end of your last logged charge';
    const maxSpend = Math.max(life.spend, life.petrol) || 1;
    const [dTxt, tTxt] = clockText();
    const p100Max = Math.max(15, Math.ceil(c.petrolPer100 * 1.2 / 3) * 3);

    const d1 = dial({
      id: 'dC', min: 0, max: p100Max, major: 3, minor: 1, value: L.per100, ghost: P.per100, c0: '#1f8bff', c1: '#36e0c8',
      zones: [{ from: 0, to: c.petrolPer100 * 0.5, color: '#36e0c8' }, { from: c.petrolPer100, to: p100Max, color: '#ff4f4f', label: 'PETROL' }],
      read: eur(L.per100), unit: '€ per 100 km', chip: chip(L.per100, P.per100, true, (v) => eur(v)), cap: 'Cost · 12 months',
      aria: `Cost per 100 km over the last 12 months: ${eur(L.per100)}. Petrol ${car}: ${eur(c.petrolPer100)}.`,
    });
    const d2 = dial({
      id: 'dE', min: 0, max: 5, major: 1, minor: 0.25, value: pp(L.kmPerKWh), ghost: pp(P.kmPerKWh), c0: '#2a6fe0', c1: '#7cc4ff',
      zones: [{ from: 3.5, to: 5, color: '#3fd17a', label: 'ECO' }],
      read: n1(pp(L.kmPerKWh)), unit: 'km per 1%', chip: chip(pp(L.kmPerKWh), pp(P.kmPerKWh), false, (v) => n1(v)), cap: `Efficiency · ${L.kmPerKWh ? '≈' + n0(pp(L.kmPerKWh) * 100) + ' km per full charge' : '12 months'}`,
      aria: `Efficiency over the last 12 months: ${n1(pp(L.kmPerKWh))} km per 1% of battery.`,
    });

    // Network prices: what you paid per kWh at each network over the chosen period
    const pFrom = priceRange === '1y' ? new Date(Date.now() - 365 * 86400000) : priceRange === '3y' ? new Date(Date.now() - 3 * 365 * 86400000) : new Date(0);
    const ps = {};
    let pSpend = 0, pPaidKWh = 0;
    for (const r of c.rows) {
      if (!r.date || r.date < pFrom || r.kWh == null) continue;
      const k = r.s.supplier || 'Unknown';
      const o = (ps[k] = ps[k] || { name: k, n: 0, kWh: 0, spend: 0, paidKWh: 0 });
      o.n++; o.kWh += r.kWh;
      if (r.cost > 0) { o.spend += r.cost; o.paidKWh += r.kWh; pSpend += r.cost; pPaidKWh += r.kWh; }
    }
    const sups = Object.values(ps).map((o) => ({ ...o, perKWh: o.paidKWh ? o.spend / o.paidKWh : null })).sort((a, b) => (b.perKWh ?? -1) - (a.perKWh ?? -1));
    const pAvg = pPaidKWh ? pSpend / pPaidKWh : null;
    const pMax = Math.max(0.8, Math.ceil(Math.max(...sups.map((s) => s.perKWh || 0)) * 10) / 10);
    const seg = 30;
    const dearest = sups.find((s) => s.perKWh != null);
    const cheapest = [...sups].reverse().find((s) => s.perKWh != null);
    const ladder = sups.map((s) => {
      const on = s.perKWh == null ? 0 : Math.max(1, Math.round(s.perKWh / pMax * seg));
      const vsAvg = s.perKWh != null && pAvg ? (s.perKWh - pAvg) / pAvg * 100 : null;
      const col = s.perKWh == null ? 'var(--good)' : vsAvg <= -3 ? 'var(--series-3)' : vsAvg >= 3 ? 'var(--series-2)' : 'var(--series-1)';
      return `<div class="ln"><div class="nm">${esc(s.name)}<small>${s.n} charge${s.n === 1 ? '' : 's'} · ${n0(s.kWh)} kWh</small></div>
        <div class="lbar" style="--c:${col}">${Array.from({ length: seg }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}${pAvg ? `<span class="avg" style="left:calc(${(pAvg / pMax * 100).toFixed(1)}% - 1px)"></span>` : ''}</div>
        <div class="pv">${s.perKWh == null ? 'Free' : eur(s.perKWh, 3)}<small>${vsAvg == null ? 'no cost' : Math.abs(vsAvg) < 3 ? 'about average' : (vsAvg < 0 ? Math.round(-vsAvg) + '% below avg' : Math.round(vsAvg) + '% above avg')}</small></div></div>`;
    }).join('');
    const ticks = Array.from({ length: Math.round(pMax / 0.2) + 1 }, (_, i) => `<span style="left:${(i * 0.2 / pMax * 100).toFixed(1)}%">€${(i * 0.2).toFixed(1)}</span>`).join('');
    const pLabel = { '1y': 'over the last 12 months', '3y': 'over the last 3 years', all: 'since you started' }[priceRange];
    const saveTip = cheapest && dearest && cheapest !== dearest && pAvg ? `${esc(cheapest.name)} was the cheapest paid network (${eur(cheapest.perKWh, 2)}/kWh) and ${esc(dearest.name)} the dearest (${eur(dearest.perKWh, 2)}/kWh). A typical ${n0(L.kWh / (L.n || 1))} kWh charge costs ${eur((dearest.perKWh - cheapest.perKWh) * (L.kWh / (L.n || 1)))} more at ${esc(dearest.name)}.` : '';
    const every = L.n ? Math.round(365 / L.n) : null;

    el.innerHTML = `
      <div class="cluster">
        <div class="tells" role="group" aria-label="Warning lights">
          <button class="tell ${eco ? 'on green' : ''}" title="${eco ? 'Eco: costing under half of petrol' : 'Eco light: on when you run at under half the cost of petrol'}" aria-label="Eco">${svgI('leaf')}</button>
          <button class="tell ${missing ? 'on amber' : ''}" data-go="gaps" title="${missing ? missing + ' charges with missing figures' : 'No gaps'}" aria-label="Gaps">${svgI('check')}</button>
          <button class="tell ${g.unlogged || g.daysSinceLast > 21 ? 'on amber' : ''}" data-go="add" title="${g.unlogged ? 'Charges missing since ' + fmtDate(g.unlogged.since.toISOString()) : 'Charges up to date'}" aria-label="Charges to log">${svgI('plug')}</button>
          <button class="tell ${syncCls}" data-go="settings" title="${!S.dev.token ? 'Sync not set up on this device' : S.sync.state === 'error' ? 'Sync error' : 'Synced'}" aria-label="Sync">${svgI('cloud')}</button>
          <button class="tell ${backupDue ? 'on amber' : ''}" id="tellBackup" title="${lastBackup ? 'Last backup ' + fmtDate(lastBackup.toISOString()) : 'No backup yet'}. Tap to download." aria-label="Backup">${svgI('backup')}</button>
        </div>
        <div class="cl-grid">
          ${d1}
          <div class="mid">
            <div class="top"><span>${dTxt}</span><span id="mClock">${tTxt}</span></div>
            ${msg}
            <div class="save"><div class="lab">Saved vs ${car} · since ${c.first ? MONTHS[c.first.getMonth()] + ' ' + c.first.getFullYear() : ''}</div><b data-count="${Math.round(life.petrol - life.spend)}">${eur(life.petrol - life.spend, 0)}</b></div>
            <div class="vs">
              <div class="r"><span>EV</span><span class="t"><i style="background:linear-gradient(90deg,#1f8bff,#36e0c8)" data-w="${(life.spend / maxSpend * 100).toFixed(1)}"></i></span><em>${eur(life.spend, 0)}</em></div>
              <div class="r"><span>PETROL</span><span class="t"><i style="background:linear-gradient(90deg,#b8481a,#e76624)" data-w="${(life.petrol / maxSpend * 100).toFixed(1)}"></i></span><em>${eur(life.petrol, 0)}</em></div>
            </div>
            ${odoDigits(Math.max(c.lastOdo || 0, (g.unlogged && g.unlogged.toKm) || 0) || null)}
            ${bh.enough && bh.soh != null ? `<a class="sohchip ${bh.soh < 0.9 ? 'warn' : ''}" href="#health" id="sohLink" title="Battery state of health, estimate. Tap for detail"><span class="lab">Battery health</span><span class="sv">${Math.round(bh.soh * 100)}%</span><span class="st">${bh.soh >= 0.98 ? 'no measurable loss' : bh.soh >= 0.9 ? 'some capacity loss' : 'check with a garage'}</span></a>` : ''}
            ${battPct != null ? `<div class="batt" title="${esc(battTitle)}"><span class="lab">Batt</span><div class="cells${battPct < 30 ? ' low' : ''}">${Array.from({ length: 10 }, (_, i) => `<i class="${i < Math.round(battPct / 10) ? 'on' : ''}"></i>`).join('')}</div><b>${battPct}%</b></div>` : ''}
            ${ls ? `<div class="last"><span class="lab">Last charge</span><br><b>${fmtDate(ls.start)}</b> · ${esc([ls.supplier, ls.location].filter(Boolean).join(', ') || 'Unknown')}${lastRow.kWh != null ? ' · ' + n1(lastRow.kWh) + ' kWh' : ''}${lastRow.cost != null ? ' · ' + eur(lastRow.cost) : ''}${lastRow.costPerKWh ? ' <span class="muted">(' + eur(lastRow.costPerKWh, 2) + '/kWh)</span>' : ''}</div>` : ''}
          </div>
          ${d2}
        </div>
      </div>

      <div class="trips">
        <div class="trip"><header><b><em>A</em>Last 12 months</b><span>vs prior 12</span></header><div class="ro">
          ${cell('Spend', eur(L.spend, 0), `${eur(L.spend / 12, 0)} a month`)}
          ${cell('Distance', n0(L.km) + '<small>km</small>', `${n0(L.km / 52)} km a week`)}
          ${cell('Energy', n0(L.kWh) + '<small>kWh</small>', `${n0(L.kWh / (L.n || 1))} kWh a charge`)}
          ${cell('Price paid', eur(L.perKWh, 3) + '<small>/kWh</small>', delta(L.perKWh, P.perKWh, true, (v) => eur(v, 3)))}
          ${cell('Per charge', eur(L.perCharge), delta(L.perCharge, P.perCharge, true, (v) => eur(v)))}
          ${cell('Charges', n0(L.n), every ? `every ${every} days` : '')}
        </div></div>
        <div class="trip"><header><b><em>B</em>Since ${c.first ? MONTHS[c.first.getMonth()] + ' ' + c.first.getFullYear() : 'start'}</b><span>lifetime</span></header><div class="ro">
          ${cell('Spend', eur(life.spend, 0), `petrol ${eur(life.petrol, 0)}`)}
          ${cell('Distance', n0(life.km) + '<small>km</small>', `${n1(pp(life.kmPerKWh))} km per 1%`)}
          ${cell('Energy', n0(life.kWh) + '<small>kWh</small>', `${n0(c.rows.length)} charges`)}
          ${cell('Cost /100 km', eur(life.per100), `${car} ${eur(c.petrolPer100)}`)}
          ${cell('Price paid', eur(life.perKWh, 3) + '<small>/kWh</small>', 'average, paid charges')}
          ${cell('Saved', `<span style="color:var(--good)">${eur(life.petrol - life.spend, 0)}</span>`, `${life.petrol ? Math.round((1 - life.spend / life.petrol) * 100) : 0}% less than petrol`)}
        </div></div>
      </div>

      <h2>Battery health</h2>
      ${bh.enough ? `<div class="card health" id="health">
        <div class="hl">
          <div class="lab">State of health · estimate</div>
          <div class="soh ${bh.soh != null && bh.soh < 0.9 ? 'warn' : ''}">${bh.soh == null ? '–' : Math.round(bh.soh * 100) + '<small>%</small>'}</div>
          <div class="sohbar"><i style="width:${bh.soh == null ? 0 : Math.min(100, bh.soh * 100).toFixed(0)}%"></i><b style="left:70%" title="70%: typical warranty threshold"></b></div>
          <p class="small">A full charge (0 to 100%) now takes <b>${n1(bh.current)} kWh</b> from the charger, against <b>${n1(bh.baseline)} kWh</b> in your first year. As a battery ages, 100% holds less, so this number falls.</p>
          <details class="how"><summary>How this is calculated</summary>
            <p class="small">The app does not read your battery capacity from the car. It works it out from two things in your log for each charge: the kWh the charger delivered (from the charging app or receipt) and the battery % at start and end (from the car's display).</p>
            <p class="small">Example: a charge from 20% to 100% that took 41.8 kWh means 1% took 0.52 kWh, so 0 to 100% would take 52.3 kWh. That figure includes charging losses (heat in the charger and battery), so it reads close to, or above, the Zoe's 52 kWh usable battery even though no charge actually went from empty to full.</p>
            <p class="small">Your first 12 months of charges set the baseline: ${n1(bh.baseline)} kWh. The last 12 months give the current figure: ${n1(bh.current)} kWh. Health = current ÷ baseline = ${bh.soh == null ? '–' : Math.round(bh.soh * 100) + '%'}. If the battery loses capacity, each 1% holds fewer kWh, so the current figure and the percentage fall. Because the baseline is your own first year, it shows change since then, not health against a new car.</p>
          </details>
          <p class="small muted">Median of ${bh.nRecent} charges in the last 12 months that added 30% or more, compared with ${bh.nBase} in your first year. Single charges vary by about ±${Math.round(bh.noisePct * 100)}% (charger losses, cold weather), so read the trend line, not single dots. Changes under about 2% are within that noise.</p>
        </div>
        <div class="hc"><div class="canvas"><canvas id="cHealth"></canvas></div>
          <div class="legend"><span><i style="background:var(--series-1)"></i>12-month median</span><span><i style="background:rgba(201,210,220,.5)"></i>Single charge</span><span><i style="background:var(--text-dim)"></i>First year</span></div></div>
      </div>` : '<div class="card small muted">Battery health needs at least 8 charges with battery % at start and end.</div>'}

      <div class="sechead"><h2>What you pay per kWh, by network</h2><div class="modes" id="prange" role="group" aria-label="Period for network prices">
        ${[['1y', '12M'], ['3y', '3Y'], ['all', 'All']].map(([k, tx]) => `<button data-r="${k}" class="${priceRange === k ? 'on' : ''}">${tx}</button>`).join('')}
      </div></div>
      <div class="card">
        <p class="small" style="margin:0 0 14px">Each bar is the average price you paid per kWh at that network ${pLabel}, dearest at the top. A longer bar means dearer. The white line is your average across all networks: <b>${eur(pAvg, 3)}/kWh</b>.</p>
        ${sups.length ? `<div class="ladder">${ladder}<div class="ln ticks"><div></div><div class="tk">${ticks}</div><div></div></div></div>` : '<p class="muted small">No charges in this period.</p>'}
        ${saveTip ? `<p class="small muted" style="margin:14px 0 0">${saveTip}</p>` : ''}
      </div>

      <div class="sechead"><h2>Trends</h2><div class="modes" id="range" role="group" aria-label="Period">
        ${[['1y', '12M'], ['3y', '3Y'], ['all', 'All']].map(([k, t]) => `<button data-r="${k}" class="${dashRange === k ? 'on' : ''}">${t}</button>`).join('')}
      </div></div>
      <div class="charts">
        <div class="card chart"><h3>Monthly spend</h3><p>Euro spent on charging each month</p><div class="canvas"><canvas id="cSpend"></canvas></div></div>
        <div class="card chart"><h3>Cost per 100 km, rolling 12 months</h3><p>Smoothed over the year to remove seasonal swings. Dashed: ${esc(st.petrolCar)} at ${st.petrolLper100} L/100 km and that year's Irish petrol prices</p><div class="canvas"><canvas id="c100"></canvas></div>
          <div class="legend"><span><i style="background:var(--series-1)"></i>Your EV</span><span><i style="background:var(--series-2)"></i>Petrol ${car}</span></div></div>
        <div class="card chart"><h3>Price paid per kWh</h3><p>Each dot is one paid charge. Free charges are left out</p><div class="canvas"><canvas id="cKWh"></canvas></div><div class="legend" id="kwhLegend"></div></div>
        <div class="card chart"><h3>Cumulative cost: EV vs petrol</h3><p>Running total against the same distance in the ${car}</p><div class="canvas"><canvas id="cCum"></canvas></div>
          <div class="legend"><span><i style="background:var(--series-1)"></i>Your EV</span><span><i style="background:var(--series-2)"></i>Petrol ${car}</span></div></div>
        <div class="card chart"><h3>Efficiency year on year</h3><p>km per 1% of battery, month by month, one line per year. A battery that is losing capacity shows each year's line sitting lower than the last for the same months</p><div class="canvas"><canvas id="cYoY"></canvas></div><div class="legend" id="yoyLegend"></div></div>
        <div class="card chart"><h3>Range by season, year on year</h3><p>km per full charge in each season (winter is Dec to Feb, counted with the following year)</p><div class="canvas"><canvas id="cSeason"></canvas></div><div class="legend" id="seasonLegend"></div></div>
        <div class="card chart"><h3>Spend by supplier</h3><p>All-time euro spent with each network</p><div class="canvas"><canvas id="cSup"></canvas></div></div>
      </div>
      <h2>Year by year</h2>
      <div class="card scroll"><table><thead><tr><th>Year</th><th>Charges</th><th>km</th><th>kWh</th><th>Spend</th><th>€/kWh paid</th><th>€/100 km</th><th>km per 1%</th><th>Saved vs petrol</th></tr></thead><tbody>
        ${c.years.slice().reverse().map((y) => `<tr><td>${y.year}${y.missingCost ? ` <span class="est" title="${y.missingCost} charges with no cost">${y.missingCost} missing</span>` : ''}</td><td>${y.n}</td><td>${n0(y.km)}</td><td>${n0(y.kWh)}</td><td>${eur(y.spend, 0)}</td><td>${eur(y.perKWh, 3)}</td><td>${eur(y.per100)}</td><td>${n1(pp(y.kmPerKWh))}</td><td style="color:var(--good)">${eur(y.petrol - y.spend, 0)}</td></tr>`).join('')}
      </tbody></table></div>
      <h2>Suppliers</h2>
      <div class="card scroll"><table><thead><tr><th>Supplier</th><th>Charges</th><th>kWh</th><th>Spend</th><th>Average €/kWh</th><th>Last price paid</th></tr></thead><tbody>
        ${c.suppliers.map((s) => `<tr><td>${esc(s.name)}</td><td>${s.n}</td><td>${n0(s.kWh)}</td><td>${eur(s.spend, 0)}</td><td>${s.perKWh == null ? 'Free' : eur(s.perKWh, 3)}</td><td>${s.lastPrice ? eur(s.lastPrice, 3) + ' <span class="muted">(' + fmtDate(s.last.toISOString()).replace(/^\d+ /, '') + ')</span>' : '–'}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="muted small" style="margin-top:24px">EV Tracker v${APP_VERSION} · <a href="#" data-go="settings">What's new</a> · <a href="#" id="dashBackup">Download backup</a></p>`;
    const bk = (e) => { e.preventDefault(); downloadBackup(); renderDash(); };
    $('#dashBackup').addEventListener('click', bk);
    $('#tellBackup').addEventListener('click', bk);
    if ($('#msgBackup')) $('#msgBackup').addEventListener('click', bk);
    if ($('#sohLink')) $('#sohLink').addEventListener('click', (e) => { e.preventDefault(); $('#health').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' }); });
    $('#prange').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { priceRange = b.dataset.r; const y = scrollY; renderDash(); scrollTo(0, y); } });
    $('#range').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { dashRange = b.dataset.r; renderDash(); } });
    const first = !swept;
    animateDials(el);
    const bars = el.querySelectorAll('.vs .t i');
    if (first && !reduceMotion()) requestAnimationFrame(() => requestAnimationFrame(() => bars.forEach((b) => { b.style.width = b.dataset.w + '%'; })));
    else bars.forEach((b) => { b.style.transition = 'none'; b.style.width = b.dataset.w + '%'; });
    drawCharts(c, st);
  }

  function drawCharts(c, st) {
    const now = new Date();
    const from = dashRange === '1y' ? new Date(now.getFullYear() - 1, now.getMonth() + 1, 1) : dashRange === '3y' ? new Date(now.getFullYear() - 3, now.getMonth() + 1, 1) : new Date(0);
    const months = c.months.filter((m) => m.date >= from);
    const lab = months.map((m) => MONTHS[m.date.getMonth()] + ' ' + String(m.date.getFullYear()).slice(2));
    const s1 = css('--series-1') || '#338ced', s2 = css('--series-2') || '#e76624', s3 = css('--series-3') || '#00a888', grid = css('--grid'), ink2 = css('--text-secondary'), surf = css('--surface-1');
    Chart.defaults.color = ink2;
    Chart.defaults.borderColor = grid;
    Object.assign(Chart.defaults.plugins.tooltip, { backgroundColor: 'rgba(12,16,22,.96)', borderColor: 'rgba(255,255,255,.14)', borderWidth: 1, padding: 10, cornerRadius: 10, titleColor: '#e9eef3', bodyColor: '#c9d2dc', titleFont: { family: 'Saira SC', weight: '600', size: 13 }, bodyFont: { family: 'Saira SC', size: 12 }, boxPadding: 4 });
    const fade = (color, a0 = 0.35) => (ctx) => { const { chart } = ctx; const ca = chart.chartArea; if (!ca) return color; const gr = chart.ctx.createLinearGradient(0, ca.top, 0, ca.bottom); gr.addColorStop(0, color + Math.round(a0 * 255).toString(16).padStart(2, '0')); gr.addColorStop(1, color + '00'); return gr; };
    const barGrad = (color) => (ctx) => { const { chart } = ctx; const ca = chart.chartArea; if (!ca) return color; const gr = chart.ctx.createLinearGradient(0, ca.bottom, 0, ca.top); gr.addColorStop(0, color + '99'); gr.addColorStop(1, color); return gr; };
    Chart.defaults.font.family = 'Saira SC, system-ui, sans-serif';
    Chart.defaults.font.size = 11;
    const base = (yTitle, yFmt) => ({
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => ' ' + (ctx.dataset.label ? ctx.dataset.label + ': ' : '') + yFmt(ctx.parsed.y) } } },
      scales: {
        x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: innerWidth < 600 ? 5 : 8 } },
        y: { grid: { color: grid }, border: { display: false }, beginAtZero: true, title: { display: false, text: yTitle }, ticks: { callback: (v) => yFmt(v) } },
      },
    });
    const line = (label, data, color, extra) => ({ label, data, borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0.25, spanGaps: true, ...extra });

    charts.push(new Chart($('#cSpend'), {
      type: 'bar',
      data: { labels: lab, datasets: [{ label: 'Spend', data: months.map((m) => +m.spend.toFixed(2)), backgroundColor: barGrad(s1), borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: 'bottom', maxBarThickness: 18 }] },
      options: base('€', (v) => '€' + Math.round(v)),
    }));

    const roll = months.map((m) => (m.roll12 == null ? null : +m.roll12.toFixed(2)));
    charts.push(new Chart($('#c100'), {
      type: 'line',
      data: { labels: lab, datasets: [line('Your EV', roll, s1, { fill: 'origin', backgroundColor: fade(s1) }), line('Petrol', months.map((m) => (m.petrolRoll12 == null ? null : +m.petrolRoll12.toFixed(2))), s2, { borderDash: [6, 4] })] },
      options: base('€ per 100 km', (v) => '€' + Number(v).toFixed(2)),
    }));

    // Price per kWh scatter: ESB, Applegreen, then everyone else (three fixed slots).
    const slot = (sup) => (sup === 'ESB' ? 0 : sup === 'Applegreen' ? 1 : 2);
    const names = ['ESB', 'Applegreen', 'Other networks'], cols = [s1, s3, s2];
    const sets = [[], [], []];
    for (const r of c.rows) if (r.date && r.date >= from && r.cost > 0 && r.costPerKWh) sets[slot(r.s.supplier)].push({ x: +r.date, y: +r.costPerKWh.toFixed(3), sup: r.s.supplier, loc: r.s.location });
    charts.push(new Chart($('#cKWh'), {
      type: 'scatter',
      data: { datasets: sets.map((d, i) => ({ label: names[i], data: d, backgroundColor: cols[i], borderColor: surf, borderWidth: 2, pointRadius: 5, pointHoverRadius: 7 })) },
      options: {
        ...base('€/kWh', (v) => '€' + Number(v).toFixed(2)),
        interaction: { mode: 'nearest', intersect: true },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => ` ${ctx.raw.sup || 'Unknown'}, ${ctx.raw.loc || ''}: €${ctx.raw.y.toFixed(3)}/kWh, ${fmtDate(new Date(ctx.raw.x).toISOString())}` } } },
        scales: {
          x: { type: 'linear', grid: { display: false }, ticks: { maxTicksLimit: innerWidth < 600 ? 4 : 7, callback: (v) => { const d = new Date(v); return MONTHS[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2); } } },
          y: { grid: { color: grid }, border: { display: false }, beginAtZero: true, ticks: { callback: (v) => '€' + Number(v).toFixed(2) } },
        },
      },
    }));
    $('#kwhLegend').innerHTML = names.map((n, i) => `<span><i style="background:${cols[i]}"></i>${n}</span>`).join('');

    charts.push(new Chart($('#cCum'), {
      type: 'line',
      data: { labels: lab, datasets: [line('Your EV', months.map((m) => Math.round(m.cumEV)), s1, { fill: 'origin', backgroundColor: fade(s1, 0.3) }), line('Petrol', months.map((m) => Math.round(m.cumPetrol)), s2)] },
      options: base('€', (v) => '€' + Math.round(v).toLocaleString('en-IE')),
    }));

    // Efficiency year on year: one line per year (last 5 years), newest drawn thickest
    const yoy = M.effByYearMonth(c.rows).slice(-5);
    const yoyOpts = base('km per 1%', (v) => Number(v).toFixed(1));
    yoyOpts.scales.y.beginAtZero = false;
    yoyOpts.plugins.tooltip.callbacks.label = (ctx) => ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(2)} km per 1% (≈${Math.round(ctx.parsed.y * 100)} km range)`;
    charts.push(new Chart($('#cYoY'), {
      type: 'line',
      data: { labels: MONTHS, datasets: yoy.map((y, i) => line(String(y.year), y.months.map((v) => (v == null ? null : +pp(v).toFixed(2))), CAT[i], { borderWidth: i === yoy.length - 1 ? 3 : 2, pointRadius: 3, pointBackgroundColor: CAT[i], pointBorderColor: surf, pointBorderWidth: 2, spanGaps: false })) },
      options: yoyOpts,
    }));
    $('#yoyLegend').innerHTML = yoy.map((y, i) => `<span><i style="background:${CAT[i]}"></i>${y.year}</span>`).join('');

    // Range by season, year on year
    const sy = M.seasonsByYear(c.rows);
    const sOpts = base('km', (v) => Math.round(v) + ' km');
    sOpts.plugins.tooltip.callbacks.label = (ctx) => ` ${ctx.dataset.label}: ${Math.round(ctx.parsed.y)} km per full charge`;
    charts.push(new Chart($('#cSeason'), {
      type: 'bar',
      data: { labels: sy.map((y) => String(y.year)), datasets: M.SEASONS.map((name, i) => ({ label: name, data: sy.map((y) => (y.seasons[i] ? Math.round(pp(y.seasons[i].kmPerKWh) * 100) : null)), backgroundColor: CAT[i], borderColor: surf, borderWidth: { left: 1, right: 1 }, borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: 'bottom', maxBarThickness: 18 })) },
      options: sOpts,
    }));
    $('#seasonLegend').innerHTML = M.SEASONS.map((n, i) => `<span><i style="background:${CAT[i]}"></i>${n}</span>`).join('');

    // Battery health: each charge's energy for 0-100%, the rolling 12-month median, and the first-year baseline
    const bh = M.batteryHealth(c.rows);
    if (bh.enough && $('#cHealth')) {
      const hOpts = base('kWh', (v) => Number(v).toFixed(0) + ' kWh');
      hOpts.interaction = { mode: 'nearest', intersect: false };
      hOpts.scales.x = { type: 'linear', grid: { display: false }, ticks: { maxTicksLimit: innerWidth < 600 ? 4 : 7, callback: (v) => { const d = new Date(v); return MONTHS[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2); } } };
      hOpts.scales.y.beginAtZero = false; hOpts.scales.y.suggestedMin = bh.baseline * 0.85; hOpts.scales.y.suggestedMax = bh.baseline * 1.12;
      hOpts.plugins.tooltip.callbacks = { title: (it) => fmtDate(new Date(it[0].parsed.x).toISOString()), label: (ctx) => ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(1)} kWh for 0–100%` };
      const x0 = +bh.pts[0].date, x1 = +bh.pts[bh.pts.length - 1].date;
      charts.push(new Chart($('#cHealth'), {
        type: 'scatter',
        data: { datasets: [
          { type: 'line', label: '12-month median', data: bh.trend.map((p) => ({ x: +p.date, y: +p.value.toFixed(2) })), borderColor: s1, backgroundColor: s1, borderWidth: 3, pointRadius: 0, tension: 0.3 },
          { type: 'line', label: 'First year', data: [{ x: x0, y: bh.baseline }, { x: x1, y: bh.baseline }], borderColor: ink2, borderDash: [5, 5], borderWidth: 1.5, pointRadius: 0 },
          { label: 'Single charge', data: bh.pts.map((p) => ({ x: +p.date, y: +p.full.toFixed(2) })), backgroundColor: 'rgba(201,210,220,.35)', borderColor: 'transparent', pointRadius: 3, pointHoverRadius: 5 },
        ] },
        options: hOpts,
      }));
    }

    const sup = c.suppliers.filter((s) => s.spend > 0);
    const supChart = base('€', (v) => '€' + Math.round(v).toLocaleString('en-IE'));
    supChart.indexAxis = 'y';
    supChart.scales = { x: { grid: { color: grid }, border: { display: false }, beginAtZero: true, ticks: { callback: (v) => '€' + v } }, y: { grid: { display: false } } };
    supChart.plugins.tooltip.callbacks.label = (ctx) => ' €' + Math.round(ctx.parsed.x).toLocaleString('en-IE');
    charts.push(new Chart($('#cSup'), {
      type: 'bar',
      data: { labels: sup.map((s) => s.name), datasets: [{ data: sup.map((s) => Math.round(s.spend)), backgroundColor: s1, borderRadius: { topRight: 4, bottomRight: 4 }, borderSkipped: 'left', maxBarThickness: 18 }] },
      options: supChart,
    }));
  }

  // ================= Session form =================
  function sessionForm(s, opts = {}) {
    s = s || {};
    const est = new Set(s.estimated || []);
    const v = (k) => (s[k] == null ? '' : esc(s[k]));
    const startVal = s.start ? (s.start.length === 10 ? s.start + 'T00:00' : s.start) : '';
    const sup = knownSuppliers(), locs = knownLocations();
    return `<form class="card sform" data-id="${esc(s.id || '')}">
      ${opts.title ? `<h4 style="margin:0 0 10px">${opts.title}</h4>` : ''}
      <div class="grid">
        <label>Start<input type="datetime-local" name="start" value="${esc(startVal)}" required class="${est.has('start') ? 'est' : ''}"></label>
        <label>End<input type="datetime-local" name="end" value="${v('end')}"></label>
        <label>Supplier<input name="supplier" list="dlSup" value="${v('supplier')}"></label>
        <label>Location<input name="location" list="dlLoc" value="${v('location')}"></label>
        <label>Odometer (km)<input name="odoKm" type="number" inputmode="numeric" step="1" value="${v('odoKm')}" class="${est.has('odoKm') ? 'est' : ''}"></label>
        <label>Battery at start (%)<input name="startPct" type="number" inputmode="numeric" min="0" max="100" value="${v('startPct')}"></label>
        <label>Battery at end (%)<input name="endPct" type="number" inputmode="numeric" min="0" max="100" value="${v('endPct')}"></label>
        <label>Energy (kWh)<input name="kWh" type="number" inputmode="decimal" step="0.001" value="${v('kWh')}" class="${est.has('kWh') ? 'est' : ''}"></label>
        <label>Cost (€)<input name="cost" type="number" inputmode="decimal" step="0.01" value="${v('cost')}" class="${est.has('cost') ? 'est' : ''}"></label>
      </div>
      <label style="margin-top:10px">Notes<textarea name="notes">${v('notes')}</textarea></label>
      <datalist id="dlSup">${sup.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      <datalist id="dlLoc">${locs.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      ${est.size ? `<div class="preview"><span class="est">Shaded</span> fields are estimates. Typing a real value replaces the estimate.</div>` : ''}
      <div class="preview" data-preview></div>
      <div class="row">
        <button class="btn primary" type="submit">${opts.saveLabel || 'Save'}</button>
        ${opts.cancel ? '<button class="btn" type="button" data-cancel>Cancel</button>' : ''}
        ${s.id && !opts.noDelete ? '<button class="btn danger" type="button" data-delete style="margin-left:auto">Delete</button>' : ''}
      </div>
    </form>`;
  }
  function readForm(form, original) {
    const fd = new FormData(form);
    const out = { ...(original || {}) };
    const est = new Set(out.estimated || []);
    for (const k of FIELDS) {
      let val = (fd.get(k) || '').toString().trim();
      if (NUMERIC.includes(k)) val = val === '' ? null : Number(val);
      if (k === 'start' && val && val.endsWith('T00:00') && original && original.start && original.start.length === 10) val = val.slice(0, 10);
      if (val === '' || val == null) delete out[k]; else out[k] = val;
      if (original && String(original[k] ?? '') !== String(out[k] ?? '')) est.delete(k);
    }
    if (est.size) out.estimated = [...est]; else delete out.estimated;
    return out;
  }
  function wireForm(form, original, onDone) {
    const prev = () => {
      const s = readForm(form, original);
      const bits = [];
      if (s.kWh > 0 && s.cost != null) bits.push(`€${(s.cost / s.kWh).toFixed(3)} per kWh`);
      if (s.start && s.end && s.end > s.start) { const m = (new Date(s.end) - new Date(s.start)) / 60000; bits.push(`${Math.floor(m / 60)}h ${Math.round(m % 60)}m`); if (s.kWh) bits.push(`${(s.kWh / (m / 60)).toFixed(1)} kW average`); }
      if (s.startPct != null && s.endPct != null) bits.push(`+${s.endPct - s.startPct}% battery`);
      $('[data-preview]', form).textContent = bits.join(' · ');
    };
    form.addEventListener('input', prev); prev();
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const s = readForm(form, original);
      if (s.startPct != null && s.endPct != null && s.endPct < s.startPct) { toast('End battery % is lower than start'); return; }
      const before = gapSnapshot();
      const rec = S.upsertSession(s);
      recheckGaps(before);
      toast(view === 'add' ? 'Saved' : 'Saved. ' + gapReport.replace(/<[^>]+>/g, '').replace(/ Review gaps$/, ''));
      onDone && onDone(rec);
    });
    const del = $('[data-delete]', form);
    if (del) del.addEventListener('click', () => { if (confirm('Delete this charge?')) { const id = original.id; S.deleteSession(id); toast('Charge deleted', { label: 'Undo', run: () => { S.restoreSession(id); toast('Restored'); } }); onDone && onDone(null); } });
    const can = $('[data-cancel]', form);
    if (can) can.addEventListener('click', () => onDone && onDone(null));
  }

  // ================= Add =================
  let pending = []; // sessions read from screenshots, awaiting review
  const localNow = (d = new Date()) => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  function readingFromForm(f) {
    const n = (k) => { const v = (f.get(k) || '').toString().trim(); return v === '' ? undefined : Number(v); };
    const r = { date: f.get('date'), odoKm: n('odoKm') };
    if (n('batteryPct') != null) r.batteryPct = n('batteryPct');
    if (n('rangeKm') != null) r.rangeKm = n('rangeKm');
    if (f.get('source')) r.source = f.get('source');
    return r;
  }
  // Where a reading sits relative to the charges either side, e.g. "2 days after the 20 Sep charge (ended 78%)".
  function relativeToCharges(when) {
    const t = M.toDate(when); if (!t) return '';
    const list = M.ordered(S.sessions()).filter((s) => M.toDate(s.start));
    const before = list.filter((s) => M.toDate(s.start) <= t).pop(), after = list.find((s) => M.toDate(s.start) > t);
    const ago = (a, b) => { const h = Math.abs(b - a) / 3600000; return h < 48 ? Math.round(h) + ' hours' : Math.round(h / 24) + ' days'; };
    const bits = [];
    if (before) bits.push(`${ago(M.toDate(before.end || before.start), t)} after the ${fmtDate(before.start)} charge${before.endPct != null ? ' (ended at ' + before.endPct + '%' + (before.odoKm != null ? ', ' + n0(before.odoKm) + ' km' : '') + ')' : ''}`);
    if (after) bits.push(`${ago(t, M.toDate(after.start))} before the ${fmtDate(after.start)} charge`);
    return bits.join('; ');
  }
  function dashReview(r) {
    const box = $('#dashReview');
    const readings = S.readings().concat(S.sessions().filter((s) => s.odoKm != null).map((s) => ({ date: s.start, odoKm: s.odoKm })));
    const lastKnown = readings.filter((x) => x.odoKm != null && M.toDate(x.date)).sort((a, b) => M.toDate(a.date) - M.toDate(b.date)).pop();
    const warn = [];
    if (r.isDash === false) warn.push('This does not look like the car dashboard.');
    if (r.odoKm != null && lastKnown && r.odoKm < lastKnown.odoKm) warn.push(`Odometer is lower than your last known reading (${n0(lastKnown.odoKm)} km on ${fmtDate(lastKnown.date)}). Check the digits.`);
    if (r.odoKm != null && lastKnown && r.odoKm > lastKnown.odoKm + 5000) warn.push(`Odometer is over 5,000 km above your last known reading (${n0(lastKnown.odoKm)} km). Check the digits.`);
    if (r.note) warn.push(esc(r.note));
    const whenNote = { photo: 'Taken from the photo.', file: 'The photo had no date stamp, so this is the file time. Check it.', now: 'The photo had no date stamp, so this is now. Change it if the photo is older.' }[r.whenSource];
    box.innerHTML = `<form id="dashForm" class="dashrev">
      ${r.preview ? `<img src="${r.preview}" alt="Your dashboard photo">` : ''}
      <div>
        ${r.failed ? '' : `<p class="small" style="margin:0 0 8px">Read with <b>${esc(r.confidence)}</b> confidence. Check each figure against the photo before saving.</p>`}
        ${warn.length ? `<div class="banner small">${warn.join('<br>')}</div>` : ''}
        <div class="grid">
          <label>Date and time<input type="datetime-local" name="date" value="${esc(r.when)}" required></label>
          <label>Odometer (km)<input type="number" name="odoKm" inputmode="numeric" value="${r.odoKm ?? ''}" required></label>
          <label>Battery (%)<input type="number" name="batteryPct" inputmode="numeric" min="0" max="100" value="${r.batteryPct ?? ''}"></label>
          <label>Range shown (km)<input type="number" name="rangeKm" inputmode="numeric" min="0" value="${r.rangeKm ?? ''}"></label>
        </div>
        <input type="hidden" name="source" value="dash photo">
        <p class="small muted" style="margin:8px 0 0">${whenNote} <span id="dashRel">${esc(relativeToCharges(r.when))}</span></p>
        <div class="row"><button class="btn primary" type="submit">Save reading</button><button class="btn" type="button" id="dashCancel">Cancel</button></div>
      </div></form>`;
    const f = $('#dashForm');
    f.date.addEventListener('change', () => { $('#dashRel').textContent = relativeToCharges(f.date.value); });
    $('#dashCancel').addEventListener('click', () => { box.innerHTML = ''; });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const before = gapSnapshot();
      S.addReading(readingFromForm(new FormData(f)));
      recheckGaps(before); toast('Dashboard reading saved'); renderAdd();
    });
  }
  function renderAdd() {
    const el = $('#v-add');
    const last = M.ordered(S.sessions()).filter((s) => s.start).pop() || {};
    const draft = { supplier: last.supplier, location: last.location, start: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) };
    el.innerHTML = `
      ${gapReport ? `<div class="banner">${gapReport}</div>` : ''}
      ${S.lastImport() ? `<div class="card small">Last screenshot import: ${fmtDate(S.lastImport().at)} ${new Date(S.lastImport().at).toTimeString().slice(0, 5)}, ${S.lastImport().saved} charge${S.lastImport().saved === 1 ? '' : 's'} saved. <button class="btn" id="undoImp" style="padding:4px 10px;margin-left:6px">Undo this import</button></div>` : ''}
      <div class="card">
        <h2>From your charging app</h2>
        <p class="muted small">Take a screenshot of the session receipt or history screen in ESB, EZO, GoCharge or Applegreen, then choose it here. Long scrolling screenshots of your whole history work best. You can pick several at once, and you'll check every figure before anything is saved.</p>
        <label class="btn primary big" style="text-align:center">Choose screenshots<input id="shots" type="file" accept="image/*" multiple hidden></label>
        <div id="readStatus" class="preview"></div>
      </div>
      <div id="review"></div>
      <div class="card">
        <h2>From your car's dashboard</h2>
        <p class="muted small">Take a photo of the instrument cluster at any time, charging or not. The app reads the odometer, battery % and range, takes the date and time from the photo, and shows you everything before saving. Readings between charges make distance, efficiency and gap estimates more accurate.</p>
        <div class="row" style="margin-top:6px">
          <label class="btn primary big" style="flex:1;justify-content:center">${svgI('dash')} Take dash photo<input id="dashCam" type="file" accept="image/*" capture="environment" hidden></label>
          <label class="btn" style="justify-content:center">Choose a photo<input id="dashPick" type="file" accept="image/*" hidden></label>
        </div>
        <div id="dashStatus" class="preview"></div>
        <div id="dashReview"></div>
      </div>
      <h2>Type it in</h2>
      ${sessionForm(draft, { saveLabel: 'Save charge' })}
      <h2>Odometer reading only</h2>
      <form class="card" id="odoForm"><div class="grid">
        <label>Date and time<input type="datetime-local" name="date" value="${localNow()}" required></label>
        <label>Odometer (km)<input type="number" name="odoKm" inputmode="numeric" required></label>
        <label>Battery (%)<input type="number" name="batteryPct" inputmode="numeric" min="0" max="100"></label>
        <label>Range shown (km)<input type="number" name="rangeKm" inputmode="numeric" min="0"></label>
      </div><div class="row"><button class="btn" type="submit">Save reading</button></div>
      <p class="muted small">Useful when you can't log a charge straight away: it keeps distance and cost per km accurate.</p></form>`;
    wireForm($('.sform', el), draft, () => renderAdd());
    if ($('#undoImp')) $('#undoImp').addEventListener('click', undoImport);
    $('#odoForm').addEventListener('submit', (e) => {
      e.preventDefault(); const f = new FormData(e.target);
      const before = gapSnapshot();
      S.addReading(readingFromForm(f)); recheckGaps(before); toast('Reading saved'); renderAdd();
    });
    const onDash = async (e) => {
      const file = e.target.files[0]; e.target.value = ''; if (!file) return;
      const st = $('#dashStatus'); st.textContent = 'Reading the dashboard…'; $('#dashReview').innerHTML = '';
      const taken = await R.photoTime(file);
      try {
        const res = await R.readDash(file, S.dev.anthropicKey);
        st.textContent = '';
        dashReview({ ...res, when: taken || (file.lastModified ? localNow(new Date(file.lastModified)) : localNow()), whenSource: taken ? 'photo' : file.lastModified ? 'file' : 'now' });
      } catch (err) {
        st.textContent = err.message + ' You can type the figures in below.';
        dashReview({ isDash: true, odoKm: null, batteryPct: null, rangeKm: null, confidence: 'low', note: null, when: taken || localNow(), whenSource: taken ? 'photo' : 'now', failed: true });
      }
    };
    $('#dashCam').addEventListener('change', onDash);
    $('#dashPick').addEventListener('change', onDash);
    $('#shots').addEventListener('change', async (e) => {
      const files = e.target.files; if (!files.length) return;
      gapReport = '';
      $('#readStatus').textContent = `Reading ${files.length} screenshot${files.length > 1 ? 's' : ''}…`;
      try {
        const res = await R.read(files, S.dev.anthropicKey);
        readInfo = res;
        pending = res.sessions;
        $('#readStatus').textContent = pending.length ? `Found ${pending.length} charge${pending.length > 1 ? 's' : ''}${res.app && res.app !== 'Other' ? ' in ' + res.app : ''}. Check them below.` : 'No charging sessions found in those screenshots.';
        renderReview();
      } catch (err) { $('#readStatus').textContent = err.message; }
      e.target.value = '';
    });
    renderReview();
  }
  // Review list for sessions read from screenshots: each is classified against stored charges.
  const FIELD_LABEL = { supplier: 'supplier', location: 'location', start: 'date', time: 'start time', end: 'end time', kWh: 'kWh', cost: 'cost', startPct: 'start %', endPct: 'end %' };
  function knownLocs() { return S.sessions().filter((x) => x.location).map((x) => ({ name: x.location, supplier: x.supplier })); }
  let readInfo = null;
  function renderReview() {
    const box = $('#review'); if (!box) return;
    if (!pending.length) { box.innerHTML = ''; return; }
    const items = M.classifyAll(S.data.sessions, pending, knownLocs());
    items.forEach((x) => { x.flag = x.c.issues.length > 0 || x.p.confidence === 'low'; });
    const order = { fill: 0, new: 1, differs: 2, same: 3 };
    items.sort((a, b) => order[a.c.status] - order[b.c.status] || (b.p.start || '').localeCompare(a.p.start || ''));
    const count = (st) => items.filter((x) => x.c.status === st).length;
    const badge = { fill: '<span class="tag fill">Fills gaps</span>', new: '<span class="tag new">New</span>', differs: '<span class="tag diff">Differs</span>', same: '<span class="tag same">Already recorded</span>' };
    const fmtVal = (k, v) => (k === 'cost' ? eur(+v) : k === 'kWh' ? n1(+v, 2) + ' kWh' : k === 'start' || k === 'end' ? fmtDate(v) + ' ' + fmtTime(v) : esc(v));
    const ck = readInfo && readInfo.check;
    const checkLine = !ck || !ck.checked ? '<p class="small muted">The screen showed no totals to cross-check against, so check the figures carefully.</p>'
      : ck.ok ? `<p class="small" style="color:var(--good)">✓ Cross-checked: these sessions add up to the totals on the screen (${ck.totals.kWh != null ? n1(ck.totals.kWh, 3) + ' kWh' : ''}${ck.totals.cost != null ? ', ' + eur(ck.totals.cost) : ''})${readInfo.attempts > 1 ? ', on the second read' : ''}.</p>`
      : `<div class="banner">These sessions add up to ${n1(ck.sumKWh, 3)} kWh and ${eur(ck.sumCost)}, but the screen shows ${ck.totals.kWh != null ? n1(ck.totals.kWh, 3) + ' kWh' : '–'} and ${ck.totals.cost != null ? eur(ck.totals.cost) : '–'}. Something was misread or missed, even after a second read. Nothing is ticked: check each row against the app before saving.</div>`;
    const allUnticked = ck && ck.checked && !ck.ok;
    box.innerHTML = `<div class="card">
      <h2 style="margin-top:0">Check before saving</h2>
      ${checkLine}
      <p class="small muted" style="margin-top:0">${[['fill', 'fill gaps in charges you already have'], ['new', 'are new'], ['differs', 'differ from what you recorded'], ['same', 'are already recorded']].filter(([k]) => count(k)).map(([k, t]) => `${count(k)} ${t}`).join(', ')}. Ticked rows will be saved. Where a figure differs, the app's value replaces yours only if you tick it. Rows marked <span class="tag diff">Check</span> failed a sanity test and are not ticked.</p>
      <div class="scroll"><table class="review"><thead><tr><th></th><th>Date</th><th>Status</th><th>kWh</th><th>Cost</th><th>Detail</th></tr></thead><tbody>
      ${items.map((x, i) => {
        const p = x.p, c = x.c;
        let detail = c.status === 'fill' ? 'Adds ' + c.filled.map((f) => FIELD_LABEL[f] || f).join(', ')
          : c.status === 'differs' ? c.diffs.map((d) => `${FIELD_LABEL[d.field] || d.field}: yours ${fmtVal(d.field, d.have)}, app ${fmtVal(d.field, d.read)}`).join('; ')
          : c.status === 'new' ? esc(p.location || '')
          : c.match && c.match.location ? esc(c.match.location) : '';
        if (x.flag) detail = `<b>${esc([...c.issues, p.confidence === 'low' ? 'hard to read' : '', p.note || ''].filter(Boolean).join('; '))}</b>${detail ? ' · ' + detail : ''}`;
        const tick = !allUnticked && !x.flag && (c.status === 'fill' || c.status === 'new');
        return `<tr><td><input type="checkbox" data-i="${i}" ${tick ? 'checked' : ''} ${c.status === 'same' ? 'disabled' : ''} style="width:auto;margin:0"></td>
          <td>${fmtDate(p.start)} <span class="muted">${fmtTime(p.start)}</span><div class="muted small">${esc(p.supplier || '')}${p.extId ? ' · ID ' + esc(p.extId) : ''}</div></td><td>${badge[c.status]}${x.flag ? ' <span class="tag diff">Check</span>' : ''}</td>
          <td>${n1(p.kWh, 3)}</td><td>${p.cost == null ? '–' : eur(p.cost)}</td><td class="detail">${detail}</td></tr>`;
      }).join('')}
      </tbody></table></div>
      <div class="row"><button class="btn primary" id="saveRead">Save ticked</button><button class="btn" id="dropRead">Discard all</button></div>
      <p class="small muted">New charges have no odometer or battery %. The Gaps page estimates the odometer from readings either side. You can undo the whole import afterwards.</p>
    </div>`;
    $('#dropRead').addEventListener('click', () => { pending = []; readInfo = null; $('#readStatus').textContent = ''; renderReview(); });
    $('#saveRead').addEventListener('click', () => {
      const before = gapSnapshot();
      const batch = { at: new Date().toISOString(), entries: [] }; // for undo
      let saved = 0;
      const record = (prev, rec) => { batch.entries.push({ id: rec.id, before: prev ? { ...prev } : null }); };
      items.forEach((x, i) => {
        const cb = $(`input[data-i="${i}"]`, box);
        const c = x.c;
        if (cb && cb.checked) {
          let rec = c.merged;
          if (c.status === 'differs') { rec = { ...c.merged }; c.diffs.forEach((d) => (rec[d.field] = d.read)); }
          const savedRec = S.upsertSession(rec); record(c.match, savedRec); saved++;
        } else if (c.match && c.merged.extId && !c.match.extId) {
          const savedRec = S.upsertSession({ ...c.match, extId: c.merged.extId }); // remember the app's ID so a re-import matches exactly
          record(c.match, savedRec);
        }
      });
      if (batch.entries.length) { batch.saved = saved; S.addImport(batch); }
      pending = []; readInfo = null;
      recheckGaps(before);
      toast(`Saved ${saved} charge${saved === 1 ? '' : 's'}`);
      renderAdd();
    });
  }

  // Undo the last screenshot import on this device
  function undoImport() {
    const last = S.lastImport(); if (!last) return;
    if (!confirm(`Undo the import of ${fmtDate(last.at)} ${fmtTime(last.at.slice(0, 16))}? New charges it added are removed and changed ones go back to how they were.`)) return;
    const before = gapSnapshot();
    S.undoImport(last);
    recheckGaps(before);
    toast('Import undone');
    render();
  }

  // ================= Sessions =================
  let sessYear = null, editing = null;
  function renderSessions() {
    const el = $('#v-sessions');
    const rows = M.derive(S.sessions(), S.settings()).reverse();
    if (!rows.length) { el.innerHTML = '<div class="card empty muted">No charges yet.</div>'; return; }
    const years = [...new Set(rows.map((r) => (r.date ? r.date.getFullYear() : 'No date')))];
    if (sessYear == null || !years.includes(sessYear)) sessYear = years[0];
    const list = rows.filter((r) => (r.date ? r.date.getFullYear() : 'No date') === sessYear);
    const estMark = (r, k, txt) => ((r.s.estimated || []).includes(k) ? `<span class="est" title="Estimate">≈${txt}</span>` : txt);
    el.innerHTML = `
      ${editing ? '<div id="editBox"></div>' : ''}
      <div class="row" style="margin-top:0"><div class="seg" id="years">${years.map((y) => `<button data-y="${y}" class="${y === sessYear ? 'on' : ''}">${y}</button>`).join('')}</div>
      <a class="btn" data-go="add" href="#" style="margin-left:auto">+ Add</a></div>
      <div class="card scroll" style="margin-top:10px"><table><thead><tr><th>Date</th><th>Supplier</th><th>Odometer</th><th>Battery</th><th>kWh</th><th>Cost</th><th>€/kWh</th><th>km since last</th><th>km per 1%</th></tr></thead><tbody>
      ${list.map((r) => `<tr class="click" data-id="${esc(r.s.id)}"><td>${fmtDate(r.s.start)} <span class="muted">${fmtTime(r.s.start)}</span></td><td>${esc(r.s.supplier || '–')}<div class="muted small">${esc(r.s.location || '')}</div></td>
        <td>${estMark(r, 'odoKm', n0(r.s.odoKm))}</td><td>${r.s.startPct ?? '–'}→${r.s.endPct ?? '–'}%</td><td>${estMark(r, 'kWh', n1(r.kWh, 1))}</td><td>${estMark(r, 'cost', r.cost === 0 ? 'Free' : eur(r.cost))}</td>
        <td>${r.costPerKWh && r.cost > 0 ? eur(r.costPerKWh, 3) : '–'}</td><td>${n0(r.km)}</td><td>${n1(pp(r.kmPerKWh))}</td></tr>`).join('')}
      </tbody></table></div>
      ${recentlyDeletedHtml()}
      <h2>Odometer readings</h2>
      <div class="card">${S.readings().length ? [...S.readings()].sort((a, b) => (M.toDate(b.date) || 0) - (M.toDate(a.date) || 0)).map((r) => `<div class="row" style="margin:4px 0">${r.date ? fmtDate(r.date) + (fmtTime(r.date) ? ' ' + fmtTime(r.date) : '') : '<span class="est">No date</span>'}: <b>${n0(r.odoKm)} km</b>${r.batteryPct != null ? ' · ' + r.batteryPct + '%' : ''}${r.rangeKm != null ? ' · ' + r.rangeKm + ' km range' : ''} <span class="muted small">${esc(r.source || r.note || '')}</span><button class="btn small" data-delr="${esc(r.id)}" style="margin-left:auto;padding:4px 10px">Remove</button></div>`).join('') : '<span class="muted">None</span>'}</div>`;
    $('#years').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { sessYear = isNaN(b.dataset.y) ? b.dataset.y : Number(b.dataset.y); renderSessions(); } });
    el.querySelectorAll('tr.click').forEach((tr) => tr.addEventListener('click', () => { editing = tr.dataset.id; renderSessions(); window.scrollTo(0, 0); }));
    wireRecentlyDeleted(el);
    el.querySelectorAll('[data-delr]').forEach((b) => b.addEventListener('click', () => { if (confirm('Remove this reading?')) S.deleteReading(b.dataset.delr); }));
    if (editing) {
      const s = S.sessions().find((x) => x.id === editing);
      if (!s) { editing = null; return renderSessions(); }
      $('#editBox').innerHTML = sessionForm(s, { title: 'Edit charge', cancel: true });
      wireForm($('#editBox form'), s, () => { editing = null; renderSessions(); });
    }
  }

  // ---- Recently deleted ----
  const hasData = (x) => !!(x.start || x.kWh != null || x.cost != null);
  function recentlyDeletedHtml() {
    const del = S.deleted();
    if (!del.length) return '';
    const withData = del.filter(hasData).slice(0, 30), bare = del.filter((x) => !hasData(x));
    return `<h2>Recently deleted</h2><div class="card">
      ${withData.map((x) => `<div class="row" style="margin:4px 0"><div class="small" style="flex:1">${fmtDate(x.start)} ${fmtTime(x.start)} · ${esc(x.supplier || '–')} · ${esc(x.location || '')} · ${n1(x.kWh, 1)} kWh · ${x.cost == null ? '–' : eur(x.cost)}${x.deletedAt ? `<div class="muted">Deleted ${fmtDate(x.deletedAt.slice(0, 10))} ${new Date(x.deletedAt).toTimeString().slice(0, 5)}</div>` : ''}</div><button class="btn" data-restore="${esc(x.id)}" style="padding:4px 10px">Restore</button></div>`).join('')}
      ${bare.length ? `<div class="row" style="margin-top:10px;border-top:1px solid var(--line);padding-top:10px"><div class="small" style="flex:1">${bare.length} charge${bare.length === 1 ? ' was' : 's were'} deleted before deleted charges were kept. They can be recovered from your Gist's version history.</div><button class="btn" id="histFind" style="padding:4px 10px">Find in history</button></div><div id="histResult" class="small"></div>` : ''}
    </div>`;
  }
  function wireRecentlyDeleted(el) {
    el.querySelectorAll('[data-restore]').forEach((b) => b.addEventListener('click', () => { S.restoreSession(b.dataset.restore); toast('Restored'); }));
    const f = $('#histFind', el);
    if (f) f.addEventListener('click', async () => {
      const bare = S.deleted().filter((x) => !hasData(x));
      const out = $('#histResult', el);
      f.disabled = true;
      try {
        const found = await S.findInHistory(bare.map((x) => x.id), (n, t) => (out.textContent = `Searching version ${n} of ${t}…`));
        const ids = Object.keys(found);
        if (!ids.length) { out.textContent = 'Not found in the version history.'; f.disabled = false; return; }
        out.innerHTML = ids.map((id) => { const x = found[id]; return `<div class="row" style="margin:4px 0"><div style="flex:1">${fmtDate(x.start)} ${fmtTime(x.start)} · ${esc(x.supplier || '–')} · ${esc(x.location || '')} · ${n1(x.kWh, 1)} kWh · ${x.cost == null ? '–' : eur(x.cost)}</div><button class="btn" data-hist="${esc(id)}" style="padding:4px 10px">Restore</button></div>`; }).join('')
          + (ids.length < bare.length ? `<div class="muted">${bare.length - ids.length} not found in the history.</div>` : '');
        out.querySelectorAll('[data-hist]').forEach((b) => b.addEventListener('click', () => { S.restoreSession(b.dataset.hist, found[b.dataset.hist]); toast('Restored'); }));
      } catch (err) { out.textContent = err.message; f.disabled = false; }
    });
  }

  // ================= Gaps =================
  let timesOpen = false;
  function renderGaps() {
    const el = $('#v-gaps');
    const g = M.findGaps(S.view(), S.settings());
    const imp = g.gaps.filter((x) => x.important);
    const timesOnly = g.gaps.filter((x) => !x.important);
    const dups = M.findDuplicates(S.sessions());
    const label = { date: 'No date', odometer: 'No odometer', supplier: 'No supplier', kWh: 'No kWh', cost: 'No cost', times: 'No times' };
    const dupHtml = dups.length ? `<div class="card"><b>${dups.length} possible duplicate${dups.length === 1 ? '' : 's'}</b>
        <p class="small muted" style="margin:6px 0">Same app session ID, or same day and same kWh. Merging keeps the fuller record, copies across anything only the other one has, and removes the other.</p>
        ${dups.map((d, i) => `<div class="row" style="margin:6px 0;border-top:1px solid var(--line);padding-top:8px"><div class="small" style="flex:1">${fmtDate(d.keep.start)} ${fmtTime(d.keep.start)} · ${esc(d.keep.supplier || '–')} · ${esc(d.keep.location || '–')} · ${n1(d.keep.kWh, 3)} kWh · ${d.keep.cost == null ? '–' : eur(d.keep.cost)}<div class="muted">Duplicate: ${fmtDate(d.drop.start)} ${fmtTime(d.drop.start)} · ${esc(d.drop.supplier || '–')} · ${esc(d.drop.location || '–')}</div></div><button class="btn" data-merge="${i}">Merge</button></div>`).join('')}
        ${dups.length > 1 ? '<div class="row"><button class="btn primary" id="mergeAll">Merge all</button></div>' : ''}</div>` : '';
    el.innerHTML = `
      ${dupHtml}
      ${g.unlogged ? `<div class="banner">Your odometer reached ${n0(g.unlogged.toKm)} km, but the last logged charge was at ${n0(g.unlogged.fromKm)} km (${fmtDate(g.unlogged.since.toISOString())}). That's about ${g.unlogged.estCharges} charge${g.unlogged.estCharges === 1 ? '' : 's'} missing. Screenshot your recent history in each app and <a href="#" data-go="add">add them</a>.</div>` : ''}
      <div class="card"><b>${imp.length} charge${imp.length === 1 ? '' : 's'} with missing figures.</b>
        <p class="muted small" style="margin:6px 0 0">Best fix: find the session in the supplier's app and upload a screenshot, which fills in the real figures. If it's no longer there, use the options below. Estimates are shaded wherever they appear, so you can always tell them apart. ${g.perPct.value ? `Your charges typically put in ${(g.perPct.value * 100).toFixed(1)} kWh per full battery (from ${g.perPct.n} complete sessions).` : ''}</p>
        ${imp.length ? `<p class="small" style="margin:10px 0 0"><b>Can't find the real data?</b> <i>Use estimate and close</i> fills in the estimate (kept shaded) and stops flagging the charge. <i>Close, leave blank</i> stops flagging it without filling anything in, so it adds nothing to your costs. You can reopen either later.</p>
        <div class="row">${imp.some((x) => Object.keys(x.fix).length) ? '<button class="btn primary" id="applyAll">Use all estimates and close all</button>' : ''}<button class="btn" id="closeAll">Close all, leave blank</button></div>` : ''}
      </div>
      ${imp.map((x) => `<div class="card gap" data-id="${esc(x.id)}">
        <h4>${fmtDate(x.session.start)}${x.session.supplier ? ' · ' + esc(x.session.supplier) : ''}${x.session.odoKm != null ? ' · ' + n0(x.session.odoKm) + ' km' : ''}</h4>
        <div class="chips">${x.missing.map((m) => `<span class="${m === 'times' ? '' : 'imp'}">${label[m]}</span>`).join('')}</div>
        ${Object.keys(x.fix).length ? `<div class="small">Suggested: ${Object.entries(x.fix).sort((a, b) => ['start', 'end'].includes(a[0]) - ['start', 'end'].includes(b[0])).map(([k, v]) => `<b>${k === 'cost' ? eur(v) : k === 'kWh' ? n1(v, 1) + ' kWh' : k === 'odoKm' ? n0(v) + ' km' : k === 'start' ? (x.session.start && x.session.start.slice(0, 10) === v.slice(0, 10) ? 'starts ' + fmtTime(v) : fmtDate(v) + ', starts ' + fmtTime(v)) : k === 'end' ? 'ends ' + fmtTime(v) : fmtDate(v)}</b>`).join(', ')}<div class="muted">${x.why.map(esc).join('; ')}</div></div>` : `<div class="small muted">${x.why.length ? x.why.map(esc).join('; ') : 'No estimate possible. Fill this in from the app or your bank statement.'}</div>`}
        <div class="row">${Object.keys(x.fix).length ? '<button class="btn primary" data-applyclose>Use estimate and close</button>' : ''}<button class="btn" data-close>Close, leave blank</button><button class="btn" data-edit>Edit</button></div>
      </div>`).join('')}
      ${g.closed.length ? `<details class="card"><summary>${g.closed.length} closed gap${g.closed.length === 1 ? '' : 's'}</summary><p class="muted small">You closed these because the real figures can't be found. They are no longer flagged. Reopen one if you find the data.</p>
        ${g.closed.map((x) => `<div class="row" style="margin:4px 0"><div class="small" style="flex:1">${fmtDate(x.session.start)} · ${esc(x.session.supplier || 'Unknown supplier')}${x.session.odoKm != null ? ' · ' + n0(x.session.odoKm) + ' km' : ''} <span class="muted">· still blank: ${x.missing.filter((m) => m !== 'times').map((m) => label[m]).join(', ').replace(/No /g, '') || 'nothing'}</span></div><button class="btn" data-reopen="${esc(x.id)}" style="padding:4px 10px">Reopen</button></div>`).join('')}</details>` : ''}
      ${timesOnly.length ? `<details class="card" id="timesBox"${timesOpen ? ' open' : ''}><summary>${timesOnly.length} charges have a date but no start and end times</summary><p class="muted small">Times only matter for charging speed. Add them if the app still shows them. Otherwise use the estimate: start 10:00, end worked out from the kWh and your usual charging speed at that site. Estimated times are shaded and left out of your speed figures.</p>
        ${timesOnly.some((x) => x.fix.start || x.fix.end) ? '<div class="row"><button class="btn primary" id="timesAll">Use all estimated times</button></div>' : ''}
        ${timesOnly.map((x) => `<div class="row" style="margin:4px 0"><div class="small" style="flex:1">${fmtDate(x.session.start)} · ${esc(x.session.supplier || '')}${x.fix.start || x.fix.end ? ` <span class="muted">· estimate ${fmtTime(x.fix.start || x.session.start)}–${x.fix.end ? fmtTime(x.fix.end) : '?'}</span>` : ''}</div>${x.fix.start || x.fix.end ? `<button class="btn" data-usetimes="${esc(x.id)}" style="padding:4px 10px">Use estimate</button>` : ''}<button class="btn" data-editid="${esc(x.id)}" style="padding:4px 10px">Edit</button></div>`).join('')}</details>` : ''}`;
    const merge = (d) => { S.upsertSession(M.mergeDuplicate(d.keep, d.drop)); S.deleteSession(d.drop.id); };
    el.querySelectorAll('[data-merge]').forEach((b) => b.addEventListener('click', () => { merge(dups[+b.dataset.merge]); toast('Merged'); }));
    if ($('#mergeAll')) $('#mergeAll').addEventListener('click', () => { if (confirm(`Merge all ${dups.length} duplicates?`)) { dups.forEach(merge); toast('Merged'); } });
    const apply = (x, close) => {
      const s = { ...x.session, ...x.fix, estimated: [...new Set([...(x.session.estimated || []), ...Object.keys(x.fix)])] };
      if (close) s.gapClosed = true;
      S.upsertSession(s);
    };
    const undoGap = (orig) => ({ label: 'Undo', run: () => { S.upsertSession({ ...orig }); toast('Undone'); } });
    el.querySelectorAll('[data-reopen]').forEach((b) => b.addEventListener('click', () => { const s = S.sessions().find((y) => y.id === b.dataset.reopen); const r = { ...s }; delete r.gapClosed; S.upsertSession(r); toast('Reopened'); }));
    const ca = $('#closeAll'); if (ca) ca.addEventListener('click', () => {
      if (!confirm(`Close all ${imp.length} gaps without filling anything in? You can reopen them later.`)) return;
      imp.forEach((x) => S.upsertSession({ ...x.session, gapClosed: true })); toast('Gaps closed');
    });
    el.querySelectorAll('.gap').forEach((card) => {
      const x = imp.find((y) => y.id === card.dataset.id);
      const a = $('[data-applyclose]', card); if (a) a.addEventListener('click', () => { apply(x, true); toast('Estimate used, gap closed', undoGap(x.session)); });
      $('[data-close]', card).addEventListener('click', () => { S.upsertSession({ ...x.session, gapClosed: true }); toast('Gap closed', undoGap(x.session)); });
      $('[data-edit]', card).addEventListener('click', () => { editing = x.id; sessYear = M.toDate(x.session.start)?.getFullYear() ?? 'No date'; show('sessions'); });
    });
    const tb = $('#timesBox'); if (tb) tb.addEventListener('toggle', () => { timesOpen = tb.open; });
    const useTimes = (x) => { const f = {}; ['start', 'end'].forEach((k) => { if (x.fix[k]) f[k] = x.fix[k]; }); apply({ ...x, fix: f }, false); };
    el.querySelectorAll('[data-usetimes]').forEach((b) => b.addEventListener('click', () => { const x = timesOnly.find((y) => y.id === b.dataset.usetimes); useTimes(x); toast('Estimated times used', undoGap(x.session)); }));
    const ta = $('#timesAll'); if (ta) ta.addEventListener('click', () => {
      const list = timesOnly.filter((x) => x.fix.start || x.fix.end);
      if (!confirm(`Fill in estimated start and end times for ${list.length} charges? They stay shaded as estimates.`)) return;
      list.forEach(useTimes); toast('Estimated times used');
    });
    el.querySelectorAll('[data-editid]').forEach((b) => b.addEventListener('click', () => { const s = S.sessions().find((y) => y.id === b.dataset.editid); editing = s.id; sessYear = M.toDate(s.start).getFullYear(); show('sessions'); }));
    const all = $('#applyAll'); if (all) all.addEventListener('click', () => {
      if (!confirm('Use every suggested estimate and close those gaps? Estimates stay shaded and you can overwrite or reopen them later.')) return;
      imp.filter((x) => Object.keys(x.fix).length).forEach((x) => apply(x, true)); toast('Estimates used, gaps closed');
    });
  }

  // ================= Settings =================
  function renderSettings() {
    const el = $('#v-settings');
    const st = S.settings(), dev = S.dev;
    el.innerHTML = `
      <h2>Backup</h2>
      <div class="card">
        <button class="btn primary big" id="backupNow">Download backup</button>
        <p class="small muted" style="margin-bottom:0">A full copy of your data as a JSON file${dev.lastBackup ? `. Last downloaded on this device: ${fmtDate(dev.lastBackup.slice(0, 10))}` : ''}. Restore it with Import JSON below. Every sync is also saved as a version in your Gist${dev.gistId ? ` (<a target="_blank" rel="noopener" href="https://gist.github.com/${esc(dev.gistId)}/revisions">version history</a>)` : ''}.</p>
      </div>
      <h2>Sync across devices</h2>
      <form class="card" id="syncForm">
        <p class="small muted" style="margin-top:0">Your data is saved in a secret Gist on your GitHub account. Each save is a version you can restore from GitHub. Enter the same token on each device; the app finds the Gist itself.</p>
        <label>GitHub token (gist permission only)<input name="token" type="password" autocomplete="off" value="${esc(dev.token || '')}" placeholder="github_pat_… or ghp_…"></label>
        <label style="margin-top:10px">Gist ID <span class="muted">(filled in automatically)</span><input name="gistId" value="${esc(dev.gistId || '')}"></label>
        <div class="row"><button class="btn primary">Save and sync</button>${dev.gistId ? `<a class="btn" target="_blank" rel="noopener" href="https://gist.github.com/${esc(dev.gistId)}/revisions">Version history</a>` : ''}</div>
      </form>
      <h2>Screenshot reading</h2>
      <form class="card" id="keyForm">
        <p class="small muted" style="margin-top:0">Screenshots are read by Claude using your own Anthropic API key. The key stays on this device: enter it on each phone or computer you use. Reading one screenshot costs about €0.01–0.03.</p>
        <label>Anthropic API key<input name="anthropicKey" type="password" autocomplete="off" value="${esc(dev.anthropicKey || '')}" placeholder="sk-ant-…"></label>
        <div class="row"><button class="btn primary">Save key</button></div>
      </form>
      <h2>Car and comparison</h2>
      <form class="card" id="carForm"><div class="grid">
        <label>Usable battery (kWh)<input name="batteryKWh" type="number" step="0.1" value="${st.batteryKWh}"></label>
        <label>Petrol car to compare<input name="petrolCar" value="${esc(st.petrolCar)}"></label>
        <label>Its fuel use (L/100 km)<input name="petrolLper100" type="number" step="0.1" value="${st.petrolLper100}"></label>
        <label>Fixed petrol price (€/L)<input name="petrolPrice" type="number" step="0.01" value="${st.petrolPrice}" ${st.petrolHistory !== false ? 'disabled' : ''}></label>
        <label>Cost before the log began (€)<input name="costBeforeLog" type="number" step="0.01" value="${st.costBeforeLog}"></label>
      </div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:12px;font-size:14px;color:var(--text-primary)"><input type="checkbox" name="petrolHistory" ${st.petrolHistory !== false ? 'checked' : ''}> Use the actual Irish petrol price for each month (AA Ireland survey), not one fixed price</label>
      <p class="small muted">Defaults: 6.4 L/100 km is the real-world average reported by owners of the 2019-on Clio 1.0 TCe petrol (HonestJohn Real MPG, 44.2 mpg; official WLTP is 5.2–5.4). Monthly prices: AA Ireland regular unleaded, Jan 2022 to Aug 2026; EU Weekly Oil Bulletin from Sep 2026. This month: €${(M.petrolPriceAt(new Date(), st)).toFixed(3)}/L.</p>
      <div class="row"><button class="btn primary">Save</button></div></form>
      <h2>Import and export</h2>
      <div class="card">
        <p class="small muted" style="margin-top:0">Import adds records and never deletes. Importing the same file twice does not create duplicates.</p>
        <div class="row" style="margin-top:0">
          <label class="btn">Import JSON<input type="file" id="impJson" accept=".json,application/json" hidden></label>
          <button class="btn" id="expJson">Download backup (JSON)</button>
          <button class="btn" id="expCsv">Download CSV</button>
        </div>
      </div>
      <p class="muted small">${S.sessions().length} charges stored on this device.</p>
      <h2>What's new</h2>
      <div class="card"><p style="margin-top:0"><b>EV Tracker v${APP_VERSION}</b></p>
        ${CHANGELOG.map(([v, d, items]) => `<p class="small" style="margin:10px 0 2px"><b>v${v}</b> <span class="muted">${fmtDate(d)}</span></p><ul class="small" style="margin:0;padding-left:20px">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`).join('')}
      </div>`;
    $('#backupNow').addEventListener('click', downloadBackup);
    $('#syncForm').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = new FormData(e.target);
      S.setDevice({ token: f.get('token').trim(), gistId: f.get('gistId').trim() });
      await S.pull(); renderSettings(); toast(S.sync.state === 'ok' ? 'Synced' : S.sync.message);
    });
    $('#keyForm').addEventListener('submit', (e) => { e.preventDefault(); S.setDevice({ anthropicKey: new FormData(e.target).get('anthropicKey').trim() }); toast('Key saved on this device'); });
    $('#carForm [name=petrolHistory]').addEventListener('change', (e) => { $('#carForm [name=petrolPrice]').disabled = e.target.checked; });
    $('#carForm').addEventListener('submit', (e) => {
      e.preventDefault(); const f = new FormData(e.target);
      S.saveSettings({ batteryKWh: +f.get('batteryKWh'), petrolCar: f.get('petrolCar'), petrolLper100: +f.get('petrolLper100'), petrolPrice: +(f.get('petrolPrice') ?? st.petrolPrice), petrolHistory: f.get('petrolHistory') === 'on', costBeforeLog: +f.get('costBeforeLog') });
      toast('Saved'); renderSettings();
    });
    $('#impJson').addEventListener('change', async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try { const added = S.importData(JSON.parse(await file.text())); toast(`Imported: ${added} new charges`); renderSettings(); }
      catch (err) { toast('Could not read that file'); }
    });
    const download = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); };
    $('#expJson').addEventListener('click', downloadBackup);
    $('#expCsv').addEventListener('click', () => {
      const cols = ['start', 'end', 'supplier', 'location', 'odoKm', 'startPct', 'endPct', 'kWh', 'cost', 'notes', 'estimated'];
      const q = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
      const lines = [cols.join(',')].concat(M.ordered(S.sessions()).map((s) => cols.map((k) => q(Array.isArray(s[k]) ? s[k].join(' ') : s[k])).join(',')));
      download(`ev-tracker-${new Date().toISOString().slice(0, 10)}.csv`, lines.join('\n'), 'text/csv');
    });
  }

  // ================= Shell =================
  function renderSync() {
    const el = $('#syncState'), s = S.sync;
    el.className = s.state === 'error' ? 'error' : S.dev.token && s.state === 'ok' ? 'ok' : '';
    el.textContent = !S.dev.token ? 'Not synced' : s.state === 'ok' ? 'Synced ' + (s.at ? s.at.toTimeString().slice(0, 5) : '') : s.message;
  }
  function renderBadge() {
    const g = M.findGaps(S.view(), S.settings());
    const n = g.gaps.filter((x) => x.important).length + (g.unlogged ? 1 : 0) + M.findDuplicates(S.sessions()).length;
    const b = document.querySelector('#nav [data-v="gaps"]');
    b.innerHTML = svgI('gaps') + '<span>Gaps</span>' + (n ? `<span class="badge">${n}</span>` : '');
  }
  // v1.9.0: move settings still on the old guessed defaults (5.4 L/100 km, one fixed €1.80) to real-world figures.
  function migrateSettings() {
    const raw = S.data.settings;
    if (raw && raw.petrolHistory === undefined && +raw.petrolLper100 === 5.4) S.saveSettings({ petrolLper100: 6.4, petrolHistory: true });
  }
  function render() {
    migrateSettings();
    BATT = +S.settings().batteryKWh || 52;
    renderSync(); renderBadge();
    if (view === 'dash') renderDash();
    if (view === 'add') renderAdd();
    if (view === 'sessions') renderSessions();
    if (view === 'gaps') renderGaps();
    if (view === 'settings') renderSettings();
  }
  let lastSig = '';
  S.on(() => {
    const sig = JSON.stringify(S.data).length + ':' + S.data.sessions.length + ':' + (S.data.settings || {}).updatedAt;
    renderSync();
    if (sig !== lastSig) { lastSig = sig; if (view !== 'add' || !pending.length) render(); else renderBadge(); }
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => view === 'dash' && renderDash());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') S.pull(); });

  // One-off tidy of names written by earlier versions (e.g. "ESB ecars", "Tesco, Tesco, Airside (R125), Swords, Dublin (1791)")
  function tidyNames() {
    const messy = (l) => /\(|,\s*(dublin|ireland)\b/i.test(l || '');
    const clean = S.sessions().filter((x) => x.location && !messy(x.location)).map((x) => ({ name: x.location, supplier: x.supplier }));
    let n = 0;
    for (const x of S.sessions()) {
      const sup = M.canonicalSupplier(x.supplier);
      const loc = messy(x.location) ? M.normaliseRead({ supplier: sup, location: x.location }, clean).location : x.location;
      if ((sup || null) !== (x.supplier || null) || (loc || null) !== (x.location || null)) { S.upsertSession({ ...x, supplier: sup || undefined, location: loc || undefined }); n++; }
    }
    return n;
  }
  document.querySelectorAll('#nav button').forEach((b) => { if (ICON[b.dataset.v]) b.innerHTML = svgI(b.dataset.v) + `<span>${esc(b.textContent)}</span>`; });
  const tidied = tidyNames();
  render();
  if (tidied) setTimeout(() => toast(`Tidied ${tidied} supplier or location name${tidied === 1 ? '' : 's'}`), 1200);
  $('#ver').textContent = 'v' + APP_VERSION;
  if (S.dev.seenVersion && S.dev.seenVersion !== APP_VERSION) setTimeout(() => toast(`Updated to v${APP_VERSION}. See What's new in Settings`), 600);
  S.setDevice({ seenVersion: APP_VERSION });
  S.pull();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  window.EVApp = { show, render };
})();
