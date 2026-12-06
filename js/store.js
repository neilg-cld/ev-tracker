// Data store: localStorage on this device, synced to a secret GitHub Gist.
(function () {
  'use strict';
  const M = window.EVMetrics;
  const LS_DATA = 'ev.data.v1';
  const LS_DEV = 'ev.device.v1'; // per-device secrets: token, gist id, Anthropic key
  const GIST_FILE = 'ev-tracker-data.json';
  const GIST_DESC = 'EV Tracker data (do not rename)';

  const DEFAULT_SETTINGS = {
    batteryKWh: 52,           // Renault Zoe ZE50 usable capacity
    petrolCar: 'Renault Clio 1.0 TCe 90',
    petrolLper100: 6.4,       // real-world average for the Clio V 1.0 TCe 90/100 (HonestJohn Real MPG 44.2 mpg)
    petrolHistory: true,      // use monthly Irish petrol prices (AA Ireland survey) instead of one fixed price
    petrolPrice: 1.80,        // EUR per litre, used only when petrolHistory is false
    costBeforeLog: 18,        // first charge, before the log began
    odoAtPurchase: 0,
    updatedAt: '',
  };

  const now = () => new Date().toISOString();
  const uid = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(LS_DATA));
      if (d && d.sessions) return d;
    } catch (e) { /* fall through */ }
    return { version: 1, sessions: [], odometerReadings: [], settings: { ...DEFAULT_SETTINGS } };
  }
  function device() {
    try { return JSON.parse(localStorage.getItem(LS_DEV)) || {}; } catch (e) { return {}; }
  }

  const Store = {
    data: load(),
    dev: device(),
    listeners: [],
    sync: { state: 'idle', message: '' },

    settings() { return { ...DEFAULT_SETTINGS, ...(this.data.settings || {}) }; },
    sessions() { return this.data.sessions.filter((s) => !s.deleted); },
    readings() { return (this.data.odometerReadings || []).filter((r) => !r.deleted); },
    view() { return { sessions: this.sessions(), odometerReadings: this.readings() }; },

    on(fn) { this.listeners.push(fn); },
    emit() { this.listeners.forEach((f) => f()); },

    persist(skipSync) {
      localStorage.setItem(LS_DATA, JSON.stringify(this.data));
      this.emit();
      if (!skipSync) this.scheduleSave();
    },
    setDevice(patch) {
      this.dev = { ...this.dev, ...patch };
      localStorage.setItem(LS_DEV, JSON.stringify(this.dev));
    },

    upsertSession(s) {
      const rec = { ...s, id: s.id || uid(), updatedAt: now() };
      const i = this.data.sessions.findIndex((x) => x.id === rec.id);
      if (i >= 0) this.data.sessions[i] = rec; else this.data.sessions.push(rec);
      this.persist();
      return rec;
    },
    deleteSession(id) {
      const i = this.data.sessions.findIndex((x) => x.id === id);
      if (i >= 0) this.data.sessions[i] = { ...this.data.sessions[i], deleted: true, deletedAt: now(), updatedAt: now() }; // keep the data so it can be restored
      this.persist();
    },
    addReading(r) {
      this.data.odometerReadings = this.data.odometerReadings || [];
      const rec = { ...r, id: r.id || uid(), updatedAt: now() };
      const i = this.data.odometerReadings.findIndex((x) => x.id === rec.id);
      if (i >= 0) this.data.odometerReadings[i] = rec; else this.data.odometerReadings.push(rec);
      this.persist();
    },
    deleted() { return this.data.sessions.filter((s) => s.deleted).sort((a, b) => (b.deletedAt || b.updatedAt || '').localeCompare(a.deletedAt || a.updatedAt || '')); },
    restoreSession(id, data) {
      const i = this.data.sessions.findIndex((x) => x.id === id);
      const base = data || (i >= 0 ? this.data.sessions[i] : null);
      if (!base) return null;
      const rec = { ...base, id, updatedAt: now() };
      delete rec.deleted; delete rec.deletedAt;
      if (i >= 0) this.data.sessions[i] = rec; else this.data.sessions.push(rec);
      this.persist();
      return rec;
    },
    // Records deleted by v1.4 or earlier kept no data. Look for their last full copy in the Gist's revision history.
    async findInHistory(ids, onProgress) {
      if (!this.dev.token || !this.dev.gistId) throw new Error('Sync is not set up on this device, so there is no history to search.');
      const want = new Set(ids), found = {};
      const commits = await this.gh('/gists/' + this.dev.gistId + '/commits?per_page=100');
      for (let n = 0; n < commits.length && want.size; n++) {
        onProgress && onProgress(n + 1, commits.length);
        const g = await this.gh('/gists/' + this.dev.gistId + '/' + commits[n].version);
        const f = g.files && g.files[GIST_FILE];
        if (!f) continue;
        let d;
        try { d = JSON.parse(f.truncated ? await (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content); } catch (e) { continue; }
        for (const r of d.sessions || []) if (want.has(r.id) && !r.deleted && (r.start || r.kWh != null)) { found[r.id] = r; want.delete(r.id); }
      }
      return found;
    },
    deleteReading(id) {
      const i = (this.data.odometerReadings || []).findIndex((x) => x.id === id);
      if (i >= 0) this.data.odometerReadings[i] = { ...this.data.odometerReadings[i], deleted: true, deletedAt: now(), updatedAt: now() };
      this.persist();
    },
    saveSettings(patch) {
      this.data.settings = { ...this.settings(), ...patch, updatedAt: now() };
      this.persist();
    },
    // Import: merge records by id (existing newer edits win), never wipes data.
    importData(obj) {
      const before = this.sessions().length;
      this.data = M.merge(this.data, { sessions: obj.sessions || [], odometerReadings: obj.odometerReadings || [], settings: obj.settings || {} });
      if (!this.data.settings) this.data.settings = { ...DEFAULT_SETTINGS };
      this.persist();
      return this.sessions().length - before;
    },
    // Screenshot import history (this device): last 10 batches, for undo.
    imports() { try { return JSON.parse(localStorage.getItem('ev.imports.v1')) || []; } catch (e) { return []; } },
    addImport(b) { const l = [b, ...this.imports()].slice(0, 10); localStorage.setItem('ev.imports.v1', JSON.stringify(l)); },
    lastImport() { return this.imports()[0] || null; },
    undoImport(b) {
      for (const e of b.entries) {
        const i = this.data.sessions.findIndex((x) => x.id === e.id);
        const cur = i >= 0 ? this.data.sessions[i] : { id: e.id };
        const rec = e.before ? { ...e.before, updatedAt: now() } : { ...cur, deleted: true, deletedAt: now(), updatedAt: now() };
        if (i >= 0) this.data.sessions[i] = rec; else this.data.sessions.push(rec);
      }
      localStorage.setItem('ev.imports.v1', JSON.stringify(this.imports().filter((x) => x.at !== b.at)));
      this.persist();
    },
    exportJSON() { return JSON.stringify(this.data, null, 1); },

    // ---------- Gist sync ----------
    setSync(state, message) { this.sync = { state, message, at: new Date() }; this.emit(); },
    async gh(path, opts = {}) {
      const r = await fetch('https://api.github.com' + path, {
        ...opts,
        headers: { Authorization: 'Bearer ' + this.dev.token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', ...(opts.headers || {}) },
        cache: 'no-store',
      });
      if (r.status === 401) throw new Error('GitHub token rejected. Check it in Settings.');
      if (r.status === 404) { const e = new Error('Gist not found'); e.notFound = true; throw e; }
      if (!r.ok) throw new Error('GitHub error ' + r.status);
      return r.json();
    },
    async findOrCreateGist() {
      if (this.dev.gistId) return this.dev.gistId;
      for (let page = 1; page <= 5; page++) {
        const list = await this.gh('/gists?per_page=100&page=' + page);
        const hit = list.find((g) => g.files && g.files[GIST_FILE]);
        if (hit) { this.setDevice({ gistId: hit.id }); return hit.id; }
        if (list.length < 100) break;
      }
      const g = await this.gh('/gists', { method: 'POST', body: JSON.stringify({ description: GIST_DESC, public: false, files: { [GIST_FILE]: { content: this.exportJSON() } } }) });
      this.setDevice({ gistId: g.id });
      return g.id;
    },
    async pull() {
      if (!this.dev.token) { this.setSync('off', 'Sync is off on this device'); return; }
      this.setSync('busy', 'Syncing…');
      try {
        const id = await this.findOrCreateGist();
        const g = await this.gh('/gists/' + id);
        const f = g.files[GIST_FILE];
        let remote = { sessions: [], odometerReadings: [] };
        if (f) {
          const text = f.truncated ? await (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content;
          remote = JSON.parse(text || '{}');
        }
        const merged = M.merge(this.data, remote);
        const changedLocal = JSON.stringify(merged) !== JSON.stringify(this.data);
        const changedRemote = JSON.stringify(merged) !== JSON.stringify({ version: 1, sessions: remote.sessions || [], odometerReadings: remote.odometerReadings || [], settings: remote.settings });
        this.data = merged;
        if (!this.data.settings) this.data.settings = { ...DEFAULT_SETTINGS };
        if (changedLocal) this.persist(true);
        if (changedRemote) await this.push();
        this.setSync('ok', 'Synced');
      } catch (e) {
        if (e.notFound) { this.setDevice({ gistId: '' }); }
        this.setSync('error', e.message);
      }
    },
    async push() {
      const id = await this.findOrCreateGist();
      await this.gh('/gists/' + id, { method: 'PATCH', body: JSON.stringify({ files: { [GIST_FILE]: { content: this.exportJSON() } } }) });
    },
    _t: null,
    scheduleSave() {
      if (!this.dev.token) return;
      clearTimeout(this._t);
      this.setSync('pending', 'Saving…');
      this._t = setTimeout(async () => {
        try {
          // Pull first so an edit made on another device is never overwritten.
          await this.pull();
        } catch (e) { this.setSync('error', e.message); }
      }, 1200);
    },
  };

  window.EVStore = Store;
})();
