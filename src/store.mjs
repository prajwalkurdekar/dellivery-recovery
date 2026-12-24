import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export class Store {
  constructor(directory = '.local') {
    mkdirSync(directory, { recursive: true });
    const path = directory + '/storage.key';
    try {
      writeFileSync(path, randomBytes(32), { flag: 'wx', mode: 0o600 });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    this.key = readFileSync(path);
    this.db = new DatabaseSync(directory + '/conversations.sqlite');
    this.db.exec(`PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, content BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS demo_starts (id TEXT PRIMARY KEY, created INTEGER NOT NULL, content BLOB NOT NULL);
      CREATE INDEX IF NOT EXISTS demo_created ON demo_starts(created);
      CREATE TABLE IF NOT EXISTS demo_requests (scope TEXT NOT NULL, started INTEGER NOT NULL);`);
    // Build a process-local lookup from the encrypted rows. A paired phone
    // polls frequently and should only ever decrypt its own conversation.
    this.customerTokens = new Map();
    this.pairTokens = new Map();
    this.links = new Map();
    // Materialize each bounded page while the SQLite statement is live. A
    // temporary statement's iterator can be finalized by Node during decryption.
    const page = this.db.prepare('SELECT rowid, content FROM conversations WHERE rowid > ? ORDER BY rowid LIMIT 128');
    let cursor = 0;
    for (;;) {
      const rows = page.all(cursor);
      if (!rows.length) break;
      for (const row of rows) this.index(this.decode(row.content));
      cursor = rows.at(-1).rowid;
    }
  }

  index(c) {
    const before = this.links.get(c.id);
    const customer = c.customerToken;
    const pair = c.pair?.phone || c.pair?.invite;
    if (before?.customer === customer && before?.pair === pair) return;
    if (before?.customer) this.customerTokens.delete(before.customer);
    if (before?.pair) this.pairTokens.delete(before.pair);
    if (customer) this.customerTokens.set(customer, c.id);
    if (pair) this.pairTokens.set(pair, c.id);
    if (customer || pair) this.links.set(c.id, { customer, pair });
    else this.links.delete(c.id);
  }

  encode(value) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, nonce);
    const body = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), body]);
  }

  decode(data) {
    const blob = Buffer.from(data);
    const decipher = createDecipheriv('aes-256-gcm', this.key, blob.subarray(0, 12));
    decipher.setAuthTag(blob.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(blob.subarray(28)), decipher.final()]));
  }

  get(id) {
    const row = this.db.prepare('SELECT content FROM conversations WHERE id = ?').get(id);
    return row && this.decode(row.content);
  }

  demoStart(id) {
    const row = this.db.prepare('SELECT content FROM demo_starts WHERE id = ?').get(id);
    return row && this.decode(row.content);
  }

  saveDemoStart(id, start) {
    this.db.prepare('DELETE FROM demo_starts WHERE created < ?').run(Date.now() - 86400000);
    this.db.prepare('INSERT OR REPLACE INTO demo_starts VALUES (?, ?, ?)').run(id, Date.now(), this.encode(start));
  }

  // One server process. Count actual network attempts, including retries, across restarts.
  reserveDemoRequest(scope, limit, time = Date.now()) {
    this.db.prepare('DELETE FROM demo_requests WHERE started <= ?').run(time - 61000);
    if (this.db.prepare('SELECT count(*) AS n FROM demo_requests WHERE scope = ?').get(scope).n >= limit) return false;
    this.db.prepare('INSERT INTO demo_requests VALUES (?, ?)').run(scope, time);
    return true;
  }

  insert(conversation) {
    this.db.prepare('INSERT OR IGNORE INTO conversations VALUES (?, ?)').run(conversation.id, this.encode(conversation));
    const saved = this.get(conversation.id);
    this.index(saved);
    return saved;
  }

  save(conversation) {
    this.db.prepare('UPDATE conversations SET content = ? WHERE id = ?').run(this.encode(conversation), conversation.id);
    this.index(conversation);
  }

  all() {
    return this.db.prepare('SELECT content FROM conversations').all().map(row => this.decode(row.content));
  }

  findByCustomerToken(token) {
    const id = this.customerTokens.get(token);
    const c = id && this.get(id);
    return c && c.customerToken === token ? c : undefined;
  }

  findByPairToken(token) {
    const id = this.pairTokens.get(token);
    const c = id && this.get(id);
    return c && (c.pair?.invite === token || c.pair?.phone === token) ? c : undefined;
  }
}
