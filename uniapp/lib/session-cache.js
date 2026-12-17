const copy = (value) => JSON.parse(JSON.stringify(value));

// Private data stays in memory and is discarded when the login session changes.
export class SessionCache {
  constructor({ now = Date.now, maxBytes = 8 * 1024 * 1024, maxEntries = 64 } = {}) {
    this.now = now;
    this.maxBytes = maxBytes;
    this.maxEntries = maxEntries;
    this.session = "";
    this.revision = 0;
    this.entries = new Map();
    this.pending = new Map();
    this.bytes = 0;
    this.stats = { hits: 0, joined: 0, network: 0 };
  }

  select(session) {
    if (this.session === session) return;
    this.session = session;
    this.invalidate(() => true);
    this.stats = { hits: 0, joined: 0, network: 0 };
  }

  remove(key) {
    const entry = this.entries.get(key);
    if (entry) this.bytes -= entry.bytes;
    this.entries.delete(key);
  }

  read(session, key) {
    this.select(session);
    const entry = this.entries.get(key);
    if (!session || !entry) return null;
    if (this.now() - entry.time >= entry.maxAge) {
      this.remove(key);
      return null;
    }
    // Touch for eviction order without extending freshness.
    this.entries.delete(key);
    this.entries.set(key, entry);
    return { data: JSON.parse(entry.serialized), fresh: this.now() - entry.time < entry.ttl };
  }

  invalidate(matches) {
    this.revision++;
    for (const key of this.entries.keys()) if (matches(key)) this.remove(key);
    this.pending.clear();
  }

  async load(session, key, loader, { ttl, maxAge = ttl, force = false } = {}) {
    this.select(session);
    const cached = this.read(session, key);
    if (!force && cached?.fresh) {
      this.stats.hits++;
      return cached.data;
    }
    let pending = this.pending.get(key);
    if (pending) {
      this.stats.joined++;
    } else {
      const revision = this.revision;
      this.stats.network++;
      pending = Promise.resolve().then(loader).then((data) => {
        if (this.session !== session) throw new Error("登录状态已变化，请重新打开页面。");
        // A write completed while this read was in flight. Fetch the new state.
        if (revision !== this.revision) {
          return this.load(session, key, loader, { ttl, maxAge, force: true });
        }
        if (session && ttl > 0) {
          const serialized = JSON.stringify(data);
          const bytes = serialized.length * 2;
          if (bytes <= this.maxBytes) {
            this.remove(key);
            while (this.entries.size >= this.maxEntries || this.bytes + bytes > this.maxBytes) this.remove(this.entries.keys().next().value);
            this.entries.set(key, { serialized, bytes, time: this.now(), ttl, maxAge });
            this.bytes += bytes;
          }
        }
        return data;
      });
      this.pending.set(key, pending);
    }
    try { return copy(await pending); }
    finally { if (this.pending.get(key) === pending) this.pending.delete(key); }
  }
}
