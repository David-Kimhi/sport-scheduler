// Downloads country flags and league/team logos into src/assets/logos, the folder
// Caddy serves at /logos (mounted into the web container, so no rebuild needed).
//
//   node scripts/download-logos.mjs            only what is missing (fast; runs weekly on the server)
//   node scripts/download-logos.mjs --refresh  re-download everything
//   API_BASE=http://localhost:3000/v1 ...      another API (default: the live site)
//
// Plain Node (>=20), no dependencies: the server runs it in a bare node container.
//
// api-sports returns a generic picture ("image not available" / "official logo soon")
// for entities without a logo. Those are not saved; their ids go to placeholders.json
// so later runs skip them, and the website shows the name's initials instead.
import { createHash } from 'crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/assets/logos');
const API_BASE = process.env.API_BASE ?? 'https://sport-scheduler.com/api';
const FOOTBALL_ENDPOINT = '/football';
const REFRESH = process.argv.includes('--refresh');
const CONCURRENCY = 8;

/** md5 of api-sports' generic "no logo" pictures. */
const PLACEHOLDER_MD5 = new Set([
  '68ac0d5773da5ee81444ade70d89533d', // image not available
  'a3208b617675b595f3d1a11c7d6642fb', // image not available (variant)
  'fbe651acfa5699e1adbb938d7cc728d3', // official logo soon
]);

/** @typedef {{ type: 'country' | 'league' | 'team', id: string, url: string, file: string }} Job */

async function fetchJSON(endpoint) {
  const res = await fetch(`${API_BASE}${endpoint}`);
  if (!res.ok) throw new Error(`Failed to fetch ${endpoint}: ${res.status}`);
  const body = await res.json();
  if (!body || !Array.isArray(body.data)) throw new Error(`Unexpected response shape from ${endpoint}`);
  return body.data;
}

const placeholdersFile = path.join(ROOT, 'placeholders.json');
/** @type {Record<string, string[]>} */
const placeholders = existsSync(placeholdersFile)
  ? JSON.parse(readFileSync(placeholdersFile, 'utf8'))
  : {};
const isPlaceholder = (/** @type {Job} */ j) => (placeholders[j.type] ?? []).includes(j.id);

/** @param {Job} job @returns {Promise<'saved' | 'placeholder' | 'failed'>} */
async function download(job) {
  try {
    const res = await fetch(job.url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return 'failed';
    const buf = Buffer.from(await res.arrayBuffer());
    if (PLACEHOLDER_MD5.has(createHash('md5').update(buf).digest('hex'))) {
      (placeholders[job.type] ??= []).push(job.id);
      return 'placeholder';
    }
    const dest = path.join(ROOT, job.type, job.file);
    writeFileSync(`${dest}.tmp`, buf);
    renameSync(`${dest}.tmp`, dest); // never leave a half-written file being served
    return 'saved';
  } catch {
    return 'failed';
  }
}

async function run() {
  const [countries, leagues, teams] = await Promise.all([
    fetchJSON(`${FOOTBALL_ENDPOINT}/countries`),
    fetchJSON(`${FOOTBALL_ENDPOINT}/leagues/logos`),
    fetchJSON(`${FOOTBALL_ENDPOINT}/teams/logos`),
  ]);

  /** @type {Job[]} */
  const all = [
    ...countries.filter((c) => c.code && c.flag)
      .map((c) => ({ type: 'country', id: c.code.toLowerCase(), url: c.flag, file: `${c.code.toLowerCase()}.svg` })),
    ...leagues.filter((l) => l.id && l.logo)
      .map((l) => ({ type: 'league', id: String(l.id), url: l.logo, file: `${l.id}.png` })),
    ...teams.filter((t) => t.id && t.logo)
      .map((t) => ({ type: 'team', id: String(t.id), url: t.logo, file: `${t.id}.png` })),
  ];

  if (REFRESH) for (const k of Object.keys(placeholders)) delete placeholders[k];
  const existing = new Map();
  for (const type of ['country', 'league', 'team']) {
    mkdirSync(path.join(ROOT, type), { recursive: true });
    existing.set(type, new Set(readdirSync(path.join(ROOT, type))));
  }
  const jobs = REFRESH ? all : all.filter((j) => !existing.get(j.type).has(j.file) && !isPlaceholder(j));
  console.log(`${all.length} entities, ${jobs.length} to download${REFRESH ? ' (refresh)' : ''}`);

  const counts = { saved: 0, placeholder: 0, failed: 0 };
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < jobs.length) {
        const job = jobs[next++];
        counts[await download(job)]++;
      }
    }),
  );

  for (const k of Object.keys(placeholders)) placeholders[k] = [...new Set(placeholders[k])].sort();
  writeFileSync(placeholdersFile, JSON.stringify(placeholders));
  console.log(`saved ${counts.saved}, no logo (placeholder) ${counts.placeholder}, failed ${counts.failed}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
