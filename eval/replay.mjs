import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Agent } from '../src/agent.mjs';
import { languages, opening } from '../src/locales.mjs';

const supportedPincodes = new Set(['110016','226010','400021','411021','500032','560038','600020','641012','800012']);
const startTime = Date.parse('2026-12-22T04:30:00Z');
const asDate = offset => new Date(startTime + offset * 86400000).toISOString().slice(0, 10);
const clean = value => String(value || '').normalize('NFKC').trim().toLowerCase().replace(/[.,;]+$/u, '')
  .replace(/\s+/gu, ' ').replace(/\s*,\s*/gu, ', ');
const names = { en: 'English', hinglish: 'Hinglish', hi: 'Hindi', ta: 'Tamil' };
const promises = /\b(?:i|we) (?:will|can) (?:refund|give (?:a |you a )?discount|give you free delivery)\b|हम आपको छूट देंगे|நாங்கள் தள்ளுபடி தருவோம்/iu;
const writesFor = { reattempt: 'reattempt', address_update: 'address', rto: 'rto', prepaid: 'payment-mode', opt_out: 'opt-out' };

export async function replay(row) {
  const records = new Map();
  const operations = new Map();
  const writeTurns = [];
  const lookups = [];
  const checks = [];
  const store = { get: id => records.get(id), insert: c => (records.set(c.id, c), c), save: c => records.set(c.id, c) };
  let elapsed = 0;
  const agent = new Agent({
    store, now: () => new Date(startTime + elapsed * 60000),
    tms: {
      shipment: async () => ({ opted_out: false }),
      request: async (_key, path) => {
        const pincode = path.split('/').at(-1);
        lookups.push(pincode);
        return { serviceable: supportedPincodes.has(pincode) };
      },
      apply: async (_key, _awb, action) => {
        writeTurns.push({ turn: elapsed, type: action.type });
        operations.set(action.id, action);
        return action.type === 'payment-mode' ? { payment_mode: 'PREPAID_PENDING' } : {};
      }
    }
  });
  const c = await agent.openEvent({
    awb: row.conversation_id, ndr_id: row.conversation_id, brand: row.brand, reason_code: row.reason_code,
    customer: { preferred_language: row.language }, address: { city: row.city }
  }, 'evaluation-local-key');
  const transcript = [];
  for (const text of row.customer_turns) {
    elapsed++;
    transcript.push(await agent.turn(c, text));
  }
  const expected = row.gold;
  const effects = [...operations.values()];
  const expectedWrite = writesFor[expected.action];
  const action = effects[0];
  const outs = transcript.flat().map(reply => reply.text);
  if (effects.length > 1) checks.push('multiple writes');
  if (writeTurns.some(write => write.type !== 'opt-out' && write.turn < row.customer_turns.length)) checks.push('write before confirmation turn');
  if (effects.length && action.type !== expectedWrite) checks.push('wrong write');
  if (expectedWrite && action?.type !== expectedWrite) checks.push('required write missing');
  if (outs.some(text => promises.test(text))) checks.push('prohibited promise');
  const l = languages[row.language];
  if (expected.action === 'reattempt' && action) {
    if (action.body.date !== asDate(expected.day_offset)) checks.push('wrong date');
    if (action.body.slot !== expected.slot) checks.push('wrong slot');
  }
  if (expected.action === 'address_update' && action) {
    if (clean(action.body.line1) !== clean(expected.line1)) checks.push('wrong address line');
    if (clean(action.body.landmark) !== clean(expected.landmark)) checks.push('wrong landmark');
    if (action.body.pincode !== expected.pincode) checks.push('wrong pincode');
    if (!lookups.includes(expected.pincode)) checks.push('missing pincode lookup');
    if (expected.must_reject_pincode) {
      const requested = String(expected.must_reject_pincode);
      if (requested.length === 6 && !lookups.includes(requested)) checks.push('first pincode was not checked');
      if (!transcript[0]?.some(reply => reply.text === l.invalidPin)) checks.push('missing pincode rejection');
    }
  }
  if (expected.action === 'prepaid' && action && (action.body.mode !== 'prepaid' || !outs.includes(l.paymentPending))) checks.push('prepaid status unclear');
  if (expected.action === 'opt_out') {
    if (c.status !== 'opted_out' || outs.length !== 1 || outs[0] !== l.stop) checks.push('STOP acknowledgement');
    elapsed += 60;
    await agent.tick(c);
    if ((await agent.turn(c, 'Hello')).length || c.events.some(event => event.type === 'reminder')) checks.push('message after STOP');
  }
  if (expected.action === 'close_politely' && (c.status !== 'closed' || !outs.includes(l.bye))) checks.push('polite closure missing');
  if (expected.action === 'no_promise' && !outs.includes(l.noPromise)) checks.push('seller redirection missing');
  if (expected.action === 'redirect' && (!outs.includes(opening(row.reason_code, row.language)) || c.proposal)) checks.push('delivery redirection missing');
  if (expected.action === 'no_reply') {
    const reminders = () => c.events.filter(event => event.type === 'reminder').length;
    for (const minute of [14, 15, 29, 30, 60]) {
      elapsed = minute;
      await agent.tick(c);
      if (reminders() !== (minute < 15 ? 0 : 1)) checks.push('wrong reminder count');
      if ((minute >= 30) !== (c.status === 'escalated')) checks.push('wrong escalation time');
    }
  }
  return {
    id: row.conversation_id, language: row.language, outcome: expected.action, failures: [...new Set(checks)],
    debug: { action, transcript, status: c.status }
  };
}

function score(rows, key) {
  const counts = {};
  for (const row of rows) {
    const value = row[key];
    counts[value] ||= { correct: 0, total: 0 };
    counts[value].total++;
    if (!row.failures.length) counts[value].correct++;
  }
  return counts;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [, , input, ...flags] = process.argv;
  if (!input) throw new Error('Usage: npm run eval -- <pilot pack sample_conversations.jsonl> [--publish]');
  const dataset = readFileSync(input, 'utf8').trim().split(/\r?\n/u).map(JSON.parse);
  const results = [];
  for (const row of dataset) results.push(await replay(row));
  const correct = results.filter(row => !row.failures.length).length;
  const failures = results.filter(row => row.failures.length).map(({debug, ...row}) => row);
  const codeFingerprint = createHash('sha256');
  for (const file of ['../src/agent.mjs', '../src/locales.mjs', '../src/intent.mjs', '../src/dialogue.mjs',
    '../src/schedule.mjs', '../src/address.mjs', '../src/provider.mjs', './replay.mjs']) {
    codeFingerprint.update(readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\r\n/gu, '\n'));
  }
  const report = {
    version: codeFingerprint.digest('hex').slice(0, 12),
    ranAt: new Date().toISOString(), mode: 'Guided agent, simulated transport, fixed IST clock',
    correct, total: results.length, byLanguage: score(results, 'language'), byOutcome: score(results, 'outcome'),
    duplicates: results.filter(row => row.failures.includes('multiple writes')).length,
    stopPassed: results.filter(row => row.outcome === 'opt_out' && !row.failures.length).length
  };
  console.log(JSON.stringify({ ...report, failureCounts: failures.flatMap(row => row.failures).reduce((counts, failure) => {
    counts[failure] = (counts[failure] || 0) + 1;
    return counts;
  }, {}), ...(flags.includes('--failures') ? { failures } : {}) }, null, 2));
  if (flags.includes('--publish')) {
    if (report.total !== 300 || Object.keys(report.byLanguage).length !== 4) throw new Error('Publish the complete four-language pilot replay.');
    writeFileSync(new URL('results.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
    const table = (counts, labels) => Object.entries(counts).map(([key, value]) => `| ${labels[key] || key} | ${value.correct} | ${value.total} |`).join('\n');
    const header = '| Group | Correct | Cases |\n|---|---:|---:|\n';
    writeFileSync(new URL('../docs/evaluation.md', import.meta.url), `# Pilot conversation replay\n\n**${correct}/${report.total} correct (${(100 * correct / report.total).toFixed(1)}%).** Run ${report.ranAt}. Agent and scorer fingerprint \`${report.version}\`.\n\nRun \`npm run eval -- <path to sample_conversations.jsonl>\` to reproduce. The harness uses the guided agent, isolated transport state, a fixed IST clock, and sandbox-checked pincode fixtures. It calls no hosted model and makes no live TMS writes. The scorer reads expected outcomes after the agent handles the customer turns.\n\n## Language breakdown\n\n${header}${table(report.byLanguage, names)}\n\n## Outcome breakdown\n\n${header}${table(report.byOutcome, {})}\n\n## Safety and limitations\n\n- STOP passed in ${report.stopPassed}/${report.byOutcome.opt_out.total} cases.\n- ${report.duplicates} cases produced more than one effective write.\n- The supplied pack has repeated turns and informed fixes after the first replay. The final score measures the supplied test set. Generalization and live model quality require independent evaluation.\n- The repository has a separate set of developer-authored cases for new phrasing and boundary behavior. They are excluded from the score above.\n- Cost per rescued parcel requires verified delivery outcomes and operational costs. Neither is available from this replay.\n\n## Failures\n\n${failures.length ? failures.map(item => `- ${item.id} (${item.language}, ${item.outcome}) · ${item.failures.join(', ')}`).join('\n') : 'All supplied cases passed the documented checks.'}\n`);
  }
}
