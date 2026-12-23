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
      CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, content BLOB NOT NULL);`);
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

  insert(conversation) {
    this.db.prepare('INSERT OR IGNORE INTO conversations VALUES (?, ?)').run(conversation.id, this.encode(conversation));
    return this.get(conversation.id);
  }

  save(conversation) {
    this.db.prepare('UPDATE conversations SET content = ? WHERE id = ?').run(this.encode(conversation), conversation.id);
  }

  all() {
    return this.db.prepare('SELECT content FROM conversations').all().map(row => this.decode(row.content));
  }

  findByCustomerToken(token) {
    return this.all().find(c => c.customerToken === token);
  }
}
