import { randomBytes, scryptSync } from 'node:crypto';
import { readFileSync } from 'node:fs';

const password = readFileSync(0, 'utf8').replace(/\r?\n$/u, '');
if (password.length < 12 || password.length > 256) {
  console.error('Use a password between 12 and 256 characters.');
  process.exitCode = 1;
} else {
  const salt = randomBytes(16).toString('hex');
  console.log(salt + ':' + scryptSync(password, salt, 64).toString('hex'));
}
