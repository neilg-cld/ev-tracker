// Reads charging-app screenshots with Claude. The image goes from this device straight to the
// Anthropic API using the user's own key (stored on this device only). Nothing is sent anywhere else.
(function () {
  'use strict';

  const MODEL = 'claude-opus-5-5';

  const SCHEMA = {
    type: 'object',
    additionalProperties: false,
    required: ['app', 'totals', 'sessions'],
    properties: {
      app: { type: 'string', enum: ['ESB ecar connect', 'Applegreen Fast Charge', 'My GoCharge', 'EZO', 'Other'], description: 'Which app the screenshots come from' },
      totals: {
        type: ['object', 'null'], additionalProperties: false, required: ['kWh', 'cost'],
        description: 'Summary totals printed at the top of a history screen (Total Energy, Total Cost), if shown',
        properties: { kWh: { type: ['number', 'null'] }, cost: { type: ['number', 'null'] } },
      },
      sessions: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['extId', 'supplier', 'location', 'start', 'end', 'duration', 'kWh', 'cost', 'startPct', 'endPct', 'confidence', 'note'],
          properties: {
            extId: { type: ['string', 'null'], description: 'Session or transaction ID shown by the app' },
            duration: { type: ['string', 'null'], description: 'Charging duration as shown, HH:MM:SS or HH:MM' },
            supplier: { type: ['string', 'null'] },
            location: { type: ['string', 'null'] },
            start: { type: ['string', 'null'], description: 'Local start, YYYY-MM-DDTHH:MM, or YYYY-MM-DD if no time shown' },
            end: { type: ['string', 'null'], description: 'Local end, YYYY-MM-DDTHH:MM' },
            kWh: { type: ['number', 'null'] },
            cost: { type: ['number', 'null'], description: 'Total charged in EUR including VAT' },
            startPct: { type: ['number', 'null'] },
            endPct: { type: ['number', 'null'] },
            confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
            note: { type: ['string', 'null'], description: 'Anything uncertain, e.g. year not shown' },
          },
        },
      },
    },
  };

  const PROMPT = (today) => `These images are screenshots from a public EV charging app used in Ireland. Transcribe every charging session exactly as printed. Do not infer, round or correct anything.

Which app:
- "ESB ecar connect": blue header, "Charge history", fields ID, Date, Member, Duration, Charge point, Connector, Address, Billing plan (e.g. Pay As You Go), "Cost & Power". supplier = "ESB".
- "Applegreen Fast Charge": green header, same layout, Billing plan "Applegreen Electric Irish Plan". supplier = "Applegreen".
- "My GoCharge": supplier = "GoCharge". "EZO" (formerly EasyGo, at Lidl): supplier = "EasyGo/EZO". Otherwise "Other", with the network name as supplier.

Fields, for each session card:
- extId: the number next to "ID", digits only, exactly as printed. This is the most important field: copy it digit by digit.
- start: the "Date" value as local time YYYY-MM-DDTHH:MM (e.g. "21 Feb 2025 14:32" -> "2025-02-21T14:32"). "Sept" means September. Today is ${today}; nothing is in the future.
- duration: the "Duration" value as printed (HH:MM:SS). end: null unless an end time is printed.
- location: the "Charge point" value exactly as printed (not the Address).
- cost and kWh: from "Cost & Power", e.g. "€21.37 (41.096 kWh)" -> cost 21.37, kWh 41.096. Keep every decimal.
- startPct, endPct: only if battery percentages are printed, else null.
- confidence: "high" if every field was clearly legible; otherwise "medium" or "low" and say which field in note.

The images may be consecutive slices of ONE long scrolling screenshot, cut with an overlap. A card cut across two slices, or repeated in the overlap, is ONE session: list each ID once, in the order shown.
totals: the "Total Energy" and "Total Cost" figures at the top of the history screen if printed, else null. Ignore charts.`;

  // Tall screenshots (long scrolling captures) are cut into overlapping slices at full width,
  // so text stays legible. Returns an array of base64 JPEGs.
  function fileToSlices(file) {
    return new Promise((res, rej) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 1000 / img.width);
        const W = Math.round(img.width * k), H = Math.round(img.height * k);
        const sliceH = Math.round(W * 2.2), overlap = Math.round(W * 0.35);
        const out = [];
        for (let y = 0; y < H; y += sliceH - overlap) {
          const h = Math.min(sliceH, H - y);
          const c = document.createElement('canvas');
          c.width = W; c.height = h;
          c.getContext('2d').drawImage(img, 0, y / k, img.width, h / k, 0, 0, W, h);
          out.push(c.toDataURL('image/jpeg', 0.85).split(',')[1]);
          if (y + h >= H) break;
        }
        URL.revokeObjectURL(url);
        res(out);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not open ' + file.name)); };
      img.src = url;
    });
  }

  // "01:42:37" -> minutes
  function durMin(d) {
    if (!d) return null;
    const p = d.split(':').map(Number);
    if (p.some(isNaN)) return null;
    return p.length === 3 ? p[0] * 60 + p[1] + p[2] / 60 : p[0] * 60 + p[1];
  }
  function addMin(start, m) {
    const d = new Date(start); d.setMinutes(d.getMinutes() + Math.round(m));
    const z = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
  }
  // Fill end from duration; drop duplicates (same ID, or same start and kWh).
  function tidy(list) {
    const seen = new Set(), out = [];
    for (const x of list) {
      if (!x.end && x.start && x.start.length > 10 && durMin(x.duration)) x.end = addMin(x.start, durMin(x.duration));
      const key = x.extId ? 'id:' + x.extId : 'k:' + (x.start || '') + '|' + (x.kWh ?? '') + '|' + (x.cost ?? '');
      if (seen.has(key)) continue;
      seen.add(key); out.push(x);
    }
    return out;
  }

  async function callOnce(content, apiKey) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'server-side-fallback-2026-07-01',
        'anthropic-dangerous-direct-browser-access': 'true',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 16000,
        // Transcription needs care, not speed. (This model takes no temperature setting; effort and a strict schema keep it consistent.)
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
        fallbacks: 'default',
        system: 'You transcribe EV charging receipts into structured data. Accuracy matters more than completeness: copy what is printed, and use null rather than guess.',
        messages: [{ role: 'user', content }],
      }),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = (body.error && body.error.message) || 'HTTP ' + r.status;
      if (r.status === 401) throw new Error('Anthropic API key rejected. Check it in Settings.');
      if (/credit/i.test(msg)) throw new Error('Your Anthropic API account is out of credit (console.anthropic.com, Plans & Billing).');
      throw new Error('Screenshot reading failed: ' + msg);
    }
    if (body.stop_reason === 'refusal') throw new Error('The screenshot could not be read. Try a clearer crop.');
    if (body.stop_reason === 'max_tokens') throw new Error('Too many sessions in one go. Try fewer screenshots.');
    const text = (body.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    return JSON.parse(text);
  }

  // Do the sessions add up to the totals printed on screen?
  function totalsCheck(res, list) {
    const t = res.totals;
    if (!t || (t.kWh == null && t.cost == null)) return { checked: false, ok: true };
    const k = list.reduce((a, x) => a + (x.kWh || 0), 0), c = list.reduce((a, x) => a + (x.cost || 0), 0);
    const okK = t.kWh == null || Math.abs(k - t.kWh) < 0.05, okC = t.cost == null || Math.abs(c - t.cost) < 0.05;
    return { checked: true, ok: okK && okC, sumKWh: k, sumCost: c, totals: t };
  }

  async function read(files, apiKey) {
    if (!apiKey) throw new Error('Add your Anthropic API key in Settings to read screenshots.');
    const images = (await Promise.all([...files].map(fileToSlices))).flat();
    if (images.length > 60) throw new Error('That screenshot is very long. Split it into two and try again.');
    const content = images.map((data) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }));
    content.push({ type: 'text', text: PROMPT(new Date().toISOString().slice(0, 10)) });

    let res = await callOnce(content, apiKey);
    let list = tidy(res.sessions || []);
    let check = totalsCheck(res, list);
    let attempts = 1;
    if (!check.ok) {
      // One more careful read; keep whichever matches the printed totals
      const res2 = await callOnce(content, apiKey);
      const list2 = tidy(res2.sessions || []);
      const check2 = totalsCheck(res2, list2);
      attempts = 2;
      if (check2.ok) { res = res2; list = list2; check = check2; }
    }
    return { sessions: list, app: res.app, check, attempts, slices: images.length };
  }

  window.EVReader = { read, tidy, durMin };
})();
