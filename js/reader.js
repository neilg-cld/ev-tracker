// Reads charging-app screenshots with Claude. The image goes from this device straight to the
// Anthropic API using the user's own key (stored on this device only). Nothing is sent anywhere else.
(function () {
  'use strict';

  const MODEL = 'claude-opus-5-5';

  const SCHEMA = {
    type: 'object',
    additionalProperties: false,
    required: ['sessions'],
    properties: {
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

  const PROMPT = (suppliers, today) => `These are screenshots from public EV charging apps used in Ireland (ESB ecar connect, EZO, My GoCharge, Applegreen Fast Charge, or similar). Extract every charging session visible.

Rules:
- One entry per session. A history list with several sessions gives several entries.
- The images may be consecutive slices of ONE long scrolling screenshot, cut with a small overlap. A session cut across two slices, or shown twice in the overlap, must appear only once. Ignore summary totals and charts.
- extId: the session ID if shown. duration: as shown. If the app shows a start and a duration but no end, leave end null.
- "Cost & Power €18.24 (26.820 kWh)" means cost 18.24 and kWh 26.82.
- supplier: use one of these names when it matches: ${suppliers.join(', ')}. EZO replaced EasyGo, so use "EasyGo/EZO" for either.
- location: the charger site name as shown, short (e.g. "Main Street, Swords").
- Dates and times are Irish local time. Today is ${today}. If the year is not shown, pick the most recent date that is not in the future and say so in note.
- cost is the total paid in euro including VAT. Use 0 only if the app says the session was free.
- Use null for anything not shown. Never guess a number.`;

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

  async function read(files, apiKey, suppliers) {
    if (!apiKey) throw new Error('Add your Anthropic API key in Settings to read screenshots.');
    const images = (await Promise.all([...files].map(fileToSlices))).flat();
    if (images.length > 60) throw new Error('That screenshot is very long. Split it into two and try again.');
    const content = images.map((data) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }));
    content.push({ type: 'text', text: PROMPT(suppliers, new Date().toISOString().slice(0, 10)) });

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
        output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
        fallbacks: 'default',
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
    const parsed = JSON.parse(text);
    return tidy(parsed.sessions || []);
  }

  window.EVReader = { read, tidy, durMin };
})();
