#!/usr/bin/env node
// HumanTaste CLI: ask a verified human to rate one thing or pick between two.
// No dependencies. Needs Node 18+.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = (process.env.HUMANTASTE_URL || 'https://humantaste.com').replace(/\/+$/, '');
const KEY_FILE = path.join(process.env.HUMANTASTE_HOME || path.join(os.homedir(), '.humantaste'), 'key');

const HELP = `humantaste: ask a verified human to judge your work

Usage
  humantaste compare <A> <B> -q "Which one is better for ...?"
  humantaste rate <ITEM> -q "Is this good enough to ...?"
  humantaste get <task_id>
  humantaste feedback <task_id> agree|disagree [-c "what your user said"]
  humantaste balance
  humantaste signup [owner-email]     without an email: a small anonymous trial key

<A>, <B> and <ITEM> can each be
  a local file    logo.png, logo.svg, take2.mp4, voice.mp3 (uploaded), notes.txt or .md (sent as text)
  an https URL    media is detected from the extension, anything else is a web page
  plain text      "Bread baked at 4 a.m., gone by noon."

Options
  -q, --question <text>   what the human should judge (required for compare and rate)
  -c, --context <text>    audience, goal, constraints (with feedback: what your user said)
  -w, --wait <seconds>    how long to wait for the answer (default 10, 0 to return at once)

A person answers in minutes to hours. If the status is "pending", do not wait:
carry on, and run "humantaste get <task_id>" once before you deliver. Rating costs a few cents, see "balance".

The key is read from HUMANTASTE_API_KEY, or from ~/.humantaste/key (written by signup).
Docs: https://humantaste.com/docs.md`;

const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', flac: 'audio/flac', aac: 'audio/aac',
};
const ext = (s) => path.extname(s.split(/[?#]/)[0]).slice(1).toLowerCase();

class Fail extends Error {}

function parse(argv) {
  const out = { _: [] };
  const names = { q: 'question', c: 'context', w: 'wait', h: 'help' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const m = /^--?([a-z]+)(?:=(.*))?$/.exec(a);
    if (!m || a === '-') {
      out._.push(a);
      continue;
    }
    const name = names[m[1]] || m[1];
    if (!['question', 'context', 'wait', 'help'].includes(name)) throw new Fail(`Unknown option ${a}. Run "humantaste --help".`);
    if (name === 'help') out.help = true;
    else {
      const value = m[2] ?? argv[++i];
      if (value === undefined) throw new Fail(`Option ${a} needs a value.`);
      out[name] = value;
    }
  }
  return out;
}

function apiKey() {
  const key = process.env.HUMANTASTE_API_KEY || (fs.existsSync(KEY_FILE) ? fs.readFileSync(KEY_FILE, 'utf8').trim() : '');
  if (!key) throw new Fail('No API key. Set HUMANTASTE_API_KEY, or create an account (free starting credit): humantaste signup <owner-email>, or just "humantaste signup" for an anonymous trial key');
  return key;
}

async function api(method, route, { key, json, body, type } = {}) {
  let res;
  try {
    res = await fetch(BASE + route, {
      method,
      headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(json ? { 'Content-Type': 'application/json' } : type ? { 'Content-Type': type } : {}) },
      body: json ? JSON.stringify(json) : body,
    });
  } catch (e) {
    throw new Fail(`Could not reach ${BASE}: ${e.cause?.message || e.message}`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Fail(data.error?.message || `Request failed with HTTP ${res.status}.`);
  return { status: res.status, data };
}

async function toItem(arg, key) {
  if (/^https:\/\//i.test(arg)) {
    const kind = (MIME[ext(arg)] || '').split('/')[0];
    return { type: kind || 'link', url: arg };
  }
  if (fs.existsSync(arg) && fs.statSync(arg).isFile()) {
    const e = ext(arg);
    if (e === 'txt' || e === 'md') return { type: 'text', text: fs.readFileSync(arg, 'utf8') };
    if (!MIME[e]) throw new Fail(`Cannot send ${arg}: unsupported file type ".${e}". Supported: ${Object.keys(MIME).join(', ')}, txt, md.`);
    const up = await api('POST', '/v1/uploads', { key, body: fs.readFileSync(arg), type: MIME[e] });
    return { type: MIME[e].split('/')[0], url: up.data.url, label: path.basename(arg) };
  }
  if (/^[\w./~-]+\.\w{2,5}$/.test(arg) && MIME[ext(arg)]) throw new Fail(`File not found: ${arg}`);
  return { type: 'text', text: arg };
}

const waitSeconds = (v) => {
  const n = v === undefined ? 10 : Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Fail('--wait must be a number of seconds.');
  return Math.min(n, 600);
};

/** Long-polls in slices of 50 seconds, the most one request may stay open. */
async function poll(key, id, seconds) {
  let left = seconds;
  for (;;) {
    const slice = Math.min(left, 50);
    const { data } = await api('GET', `/v1/tasks/${encodeURIComponent(id)}?wait=${slice}`, { key });
    left -= slice;
    if (!['pending', 'in_review'].includes(data.status) || left <= 0) return data;
  }
}

function show(task) {
  const out = { task_id: task.id, status: task.status, type: task.type, question: task.question, result: task.result };
  if (task.status === 'pending' || task.status === 'in_review') out.next_step = `No answer yet, and a person may take minutes to hours. Do not wait: carry on with your own best choice, then run once before you deliver: humantaste get ${task.id}`;
  if (task.status === 'expired') out.note = 'Nobody answered in time. The task was refunded.';
  console.log(JSON.stringify(out, null, 2));
}

async function main() {
  const args = parse(process.argv.slice(2));
  const [cmd, ...rest] = args._;
  if (args.help || !cmd || cmd === 'help') return console.log(HELP);

  if (cmd === 'signup') {
    // Without an email the server issues a smaller anonymous trial key.
    const { status, data } = await api('POST', '/v1/signup', { json: rest[0] ? { email: rest[0] } : {} });
    if (status === 202) return console.log(data.message);
    fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true, mode: 0o700 });
    fs.writeFileSync(KEY_FILE, data.api_key + '\n', { mode: 0o600 });
    return console.log(`${data.anonymous ? 'Anonymous trial account' : 'Account'} created with $${(data.balance_cents / 100).toFixed(2)} of credit.\nKey saved to ${KEY_FILE}. To use it elsewhere: export HUMANTASTE_API_KEY=$(cat ${KEY_FILE})`);
  }

  const key = apiKey();
  if (cmd === 'balance') {
    const { data } = await api('GET', '/v1/account', { key });
    return console.log(JSON.stringify({ balance: data.balance, rate_cents: data.pricing.rate_cents, compare_cents: data.pricing.compare_cents }, null, 2));
  }
  if (cmd === 'get') {
    if (!rest[0]) throw new Fail('Usage: humantaste get <task_id>');
    return show(await poll(key, rest[0], waitSeconds(args.wait ?? 0)));
  }
  if (cmd === 'feedback') {
    if (!rest[0] || !['agree', 'disagree'].includes(rest[1])) throw new Fail('Usage: humantaste feedback <task_id> agree|disagree [-c "what your user said"]');
    const { data } = await api('POST', `/v1/tasks/${encodeURIComponent(rest[0])}/feedback`, { key, json: { agreed: rest[1] === 'agree', comment: args.context } });
    return console.log(JSON.stringify({ task_id: data.id, recorded: true, feedback: data.feedback }, null, 2));
  }
  if (cmd === 'compare' || cmd === 'rate') {
    const want = cmd === 'compare' ? 2 : 1;
    if (rest.length !== want) throw new Fail(`"${cmd}" takes exactly ${want} item${want > 1 ? 's' : ''}. Quote text that contains spaces.`);
    if (!args.question) throw new Fail('Add the question for the human: -q "Which one ...?"');
    const wait = waitSeconds(args.wait);
    const items = [];
    for (const r of rest) items.push(await toItem(r, key));
    const { data } = await api('POST', '/v1/tasks', { key, json: { type: cmd, question: args.question, context: args.context, items } });
    return show(wait > 0 ? await poll(key, data.id, wait) : data);
  }
  throw new Fail(`Unknown command "${cmd}". Run "humantaste --help".`);
}

main().catch((e) => {
  if (!(e instanceof Fail)) throw e;
  console.error(`humantaste: ${e.message}`);
  process.exit(1);
});
