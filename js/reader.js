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
          required: ['supplier', 'location', 'start', 'end', 'kWh', 'cost', 'startPct', 'endPct', 'confidence', 'note'],
          properties: {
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
- supplier: use one of these names when it matches: ${suppliers.join(', ')}. EZO replaced EasyGo, so use "EasyGo/EZO" for either.
- location: the charger site name as shown, short (e.g. "Main Street, Swords").
- Dates and times are Irish local time. Today is ${today}. If the year is not shown, pick the most recent date that is not in the future and say so in note.
- cost is the total paid in euro including VAT. Use 0 only if the app says the session was free.
- Use null for anything not shown. Never guess a number.`;

  function fileToBase64(file) {
    return new Promise((res, rej) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        // Downscale long screenshots to keep requests small; keep text legible.
        const maxH = 2400, maxW = 1200;
        const k = Math.min(1, maxW / img.width, maxH / img.height);
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', 0.88).split(',')[1]);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not open ' + file.name)); };
      img.src = url;
    });
  }

  async function read(files, apiKey, suppliers) {
    if (!apiKey) throw new Error('Add your Anthropic API key in Settings to read screenshots.');
    const images = await Promise.all([...files].map(fileToBase64));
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
        max_tokens: 8000,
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
    return parsed.sessions || [];
  }

  window.EVReader = { read };
})();
