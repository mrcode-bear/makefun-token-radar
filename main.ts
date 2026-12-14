// Token launch radar entry (Node 22, standard library only).
//
// Reads the sealed snapshot (/input/snapshot.json, or --input <file|dir>),
// fits the comps curve in lib/model.ts, and writes to /output:
//   board.json    the ranked board (watchlist covered, early rows added)
//   data.js       the same board + fit + live comps for the dashboard
//   dashboard/    this repo's static page (no network, no framework)
//   screenshots/  board, detail and filtered views of that page
//   dossier.json  buildDossier from vendor/makefun-board.ts, written last
//                 because the scorer rebuilds and byte-compares it.
//
// Local run:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AIRDROP_POOL_SHARE,
  LAUNCH_PROB_EARLY,
  LAUNCH_PROB_WATCHLIST,
  MODEL_VERSION,
  auditSnapshot,
  boardIssue,
  buildBoard,
  categoryStats,
  compPoints,
  fitComps,
  liveRows,
  parseSnapshot,
} from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && process.argv[at + 1]) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq ? eq.slice(name.length + 3) : fallback;
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const fit = fitComps(snapshot);
const rows = buildBoard(snapshot, fit);
const issue = boardIssue(rows, snapshot);
if (issue) {
  process.stderr.write(`token radar: board refused by its own gate check: ${issue}\n`);
  process.exit(1);
}
const live = liveRows(snapshot);
const radar = {
  as_of: snapshot.as_of,
  source: snapshot.source,
  floor_usd: snapshot.floor_usd,
  model_version: MODEL_VERSION,
  fit,
  watchlist_size: snapshot.watchlist.length,
  board_size: rows.length,
  early_size: rows.filter((r) => !r.watchlist).length,
  protocols_total: snapshot.protocols.length,
  assumptions: {
    airdrop_pool_share: AIRDROP_POOL_SHARE,
    launch_prob_watchlist: LAUNCH_PROB_WATCHLIST,
    launch_prob_early: LAUNCH_PROB_EARLY,
  },
  audit: auditSnapshot(snapshot, rows),
  categories: categoryStats(snapshot, fit, rows),
  comps: compPoints(snapshot, fit),
  rows,
  live,
};

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows })}\n`);
writeFileSync(join(out, 'data.js'), `window.RADAR=${JSON.stringify(radar)};\n`);

function copyDir(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyDir(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyDir(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} images, needs 3\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: bad screenshot name ${name}\n`);
    process.exit(1);
  }
}
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: TEXT_MAX_BYTES,
    screenshots: SCREENSHOT_CAPS,
    dashboard: { max_files: 400, max_bytes: 4_194_304 },
  }),
);

const top = rows[0]!;
process.stdout.write(
  `token radar: fit log10(mcap)=${fit.intercept}+${fit.slope}*log10(tvl) on ${fit.comps} live comps (R2 ${fit.r2})\n` +
    `token radar: ${rows.length} rows (${snapshot.watchlist.length} watchlist + ${radar.early_size} early), ` +
    `top ${top.name} $${top.implied_value_usd.toLocaleString('en-US')} implied on $${top.tvl_usd.toLocaleString('en-US')} TVL\n` +
    `token radar: wrote board.json, data.js, dashboard/, screenshots/ (${shots.length}) and dossier.json to ${out}\n`,
);
