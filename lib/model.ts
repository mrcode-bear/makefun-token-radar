// Comps-fitted token launch radar, model comps-fit-2.
//
// The snapshot is the only input. Protocols that already trade are the
// comparable set ("comps"): their market caps say what the market pays for a
// dollar of TVL at each size. We fit that relationship on the snapshot
// itself, then price the protocols that record no token with the same curve.
//
//   log10(mcap) = a + b * log10(tvl)          (robust fit over live comps)
//   implied     = 10^(a + b*log10(tvl) + category_offset)
//                 * growth * age * breadth * tvl_quality
//
// category_offset is the median residual of the category's live comps,
// shrunk toward zero when the category has few comps. tvl_quality haircuts
// categories whose TVL is mostly other protocols' assets counted a second
// time (risk curators and capital allocators place deposits into lending
// markets; the market pays for their fee stream, not for the underlying
// TVL again). growth reads the 7-day TVL change with a small weight, age
// peaks near 18 months tracked, breadth rewards several chains.
//
// Every row also carries a bear/base/bull band from the fit's own residual
// spread, an opportunity score (percentiles inside this board), and a farm
// expected value under stated assumptions, so a reader can tell a big
// implied value apart from a farm that is actually worth its capital.
//
// No protocol name is special-cased. The watchlist is covered in full
// (flagged where its TVL is double-counted or wrapper-like), and the board
// adds the largest rankable pre-token protocols below the watchlist floor.
// Wrapped, staked, bridged and exchange products of live tokens are
// excluded from the early rows and counted in an audit the dashboard
// shows. Live-token protocols are reported separately, never ranked.

export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export interface Fit {
  intercept: number;
  slope: number;
  r2: number;
  comps: number;
  comp_slugs: string[];
  resid_sd_dex: number;
  category_offsets: Record<string, { offset_dex: number; comps: number }>;
}

export interface CompPoint {
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  multiple: number;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  watchlist: boolean;
  implied_value_usd: number;
  implied_multiple: number;
  band_usd: { bear: number; base: number; bull: number };
  opportunity_score: number;
  score_parts: { multiple: number; growth: number; breadth: number; age: number; farm_ev: number };
  farm_ev_usd: number;
  farm_ev_per_100: number;
  flags: string[];
  factors: {
    curve_usd: number;
    category_offset_dex: number;
    growth: number;
    age: number;
    breadth: number;
    tvl_quality: number;
  };
  farm_steps: string[];
  farm_cost_usd: number;
  farm_days: number;
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  multiple: number;
  change_7d: number | null;
}

export interface Audit {
  total: number;
  already_token: number;
  excluded_category: number;
  wrapped_or_versioned_name: number;
  exchange_front: number;
  rankable_below_floor: number;
  board: number;
  examples: Record<string, string[]>;
}

export interface CategoryStat {
  category: string;
  comps: number;
  median_multiple: number | null;
  offset_dex: number;
  board_rows: number;
  board_tvl_usd: number;
}

export const MODEL_VERSION = 'comps-fit-2';
export const EARLY_ROWS = 160;
export const LIVE_ROWS = 24;
// Farm EV assumptions, stated on the dashboard next to every number.
export const AIRDROP_POOL_SHARE = 0.08;
export const LAUNCH_PROB_WATCHLIST = 0.5;
export const LAUNCH_PROB_EARLY = 0.3;

const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Cross Chain Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'Anchor BTC',
  'Decentralized BTC',
  'Stablecoin Wrapper',
  'CEX',
]);
// TVL that is mostly other protocols' assets counted again.
const TVL_QUALITY: Record<string, number> = {
  'Risk Curators': 0.5,
  'Onchain Capital Allocator': 0.5,
  'Yield Aggregator': 0.65,
  'Liquidity Manager': 0.65,
  'Stablecoin Wrapper': 0.6,
};
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/i;
const WRAPPED_WORD = /\b(wrapped|staked|staking|bridged|restaked)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

export function recordsNoToken(p: Protocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Why a no-token protocol is kept off the early board, or null if rankable. */
export function exclusionReason(p: Protocol): string | null {
  if (!recordsNoToken(p)) return 'already_token';
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return 'excluded_category';
  if (VERSIONED.test(p.name) || WRAPPED_WORD.test(p.name)) return 'wrapped_or_versioned_name';
  if (EXCHANGE_PREFIX.test(p.name)) return 'exchange_front';
  return null;
}

/** Pre-token and not a wrapper, pool, bridge or exchange front for a live token. */
export function isRankable(p: Protocol): boolean {
  return exclusionReason(p) === null;
}

export function tvlQuality(p: Protocol): number {
  return TVL_QUALITY[p.category ?? ''] ?? 1;
}

export function flagsFor(p: Protocol): string[] {
  const flags: string[] = [];
  const q = tvlQuality(p);
  if (q < 1) {
    flags.push(
      `TVL is largely allocated into other protocols, so it is haircut ×${q.toFixed(2)} to avoid counting the same dollars twice.`,
    );
  }
  if (p.category === 'Stablecoin Wrapper') {
    flags.push('Wrapper around a stablecoin that already exists; any launch would price the wrapper, not the underlying.');
  }
  if (p.category === 'CeDeFi') {
    flags.push('Centralised-finance adjacent: custody and counterparty risk sit with the operator, not the contract.');
  }
  if (p.chains.length === 1) flags.push('Single-chain: one exploit or one quiet chain ends the farm thesis.');
  if (p.change_7d !== null && p.change_7d < -10) {
    flags.push(`TVL fell ${Math.abs(p.change_7d).toFixed(1)}% in 7 days; size the farm for a shrinking base.`);
  }
  return flags;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / 86_400_000));
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
const round = (x: number, d: number): number => Math.round(x * 10 ** d) / 10 ** d;

/**
 * Fit log10(mcap) on log10(tvl) over the snapshot's live-token protocols.
 * Two passes: fit, drop comps whose residual exceeds one dex (a token
 * priced 10x off the curve is a story, not a comparable), refit.
 */
export function fitComps(snapshot: Snapshot): Fit {
  const pool = snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd >= 5_000_000 && p.category !== 'CEX',
  );
  const fitOnce = (rows: Protocol[]) => {
    const xs = rows.map((p) => Math.log10(p.tvl_usd));
    const ys = rows.map((p) => Math.log10(p.mcap_usd!));
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    let sxy = 0;
    let sxx = 0;
    xs.forEach((x, i) => {
      sxy += (x - mx) * (ys[i]! - my);
      sxx += (x - mx) ** 2;
    });
    const slope = sxy / sxx;
    const intercept = my - slope * mx;
    const resid = rows.map((p, i) => ys[i]! - (intercept + slope * xs[i]!));
    const ssRes = resid.reduce((a, r) => a + r * r, 0);
    const ssTot = ys.reduce((a, y) => a + (y - my) ** 2, 0);
    return { intercept, slope, resid, r2: 1 - ssRes / ssTot, sd: Math.sqrt(ssRes / rows.length) };
  };
  const first = fitOnce(pool);
  const kept = pool.filter((_, i) => Math.abs(first.resid[i]!) <= 1);
  const fit = fitOnce(kept);
  const byCategory = new Map<string, number[]>();
  kept.forEach((p, i) => {
    const key = p.category ?? 'Uncategorised';
    const list = byCategory.get(key) ?? [];
    list.push(fit.resid[i]!);
    byCategory.set(key, list);
  });
  const category_offsets: Fit['category_offsets'] = {};
  for (const [category, residuals] of byCategory) {
    const shrink = residuals.length / (residuals.length + 8);
    category_offsets[category] = {
      offset_dex: round(clamp(median(residuals) * shrink, -0.35, 0.35), 4),
      comps: residuals.length,
    };
  }
  return {
    intercept: round(fit.intercept, 4),
    slope: round(fit.slope, 4),
    r2: round(fit.r2, 3),
    comps: kept.length,
    comp_slugs: kept.map((p) => p.slug),
    resid_sd_dex: round(fit.sd, 3),
    category_offsets,
  };
}

/** The comps the curve was fitted on, for the scatter chart. */
export function compPoints(snapshot: Snapshot, fit: Fit): CompPoint[] {
  const kept = new Set(fit.comp_slugs);
  return snapshot.protocols
    .filter((p) => kept.has(p.slug) && p.mcap_usd !== null)
    .map((p) => ({
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      multiple: round(p.mcap_usd! / p.tvl_usd, 4),
    }))
    .sort((a, b) => b.mcap_usd - a.mcap_usd);
}

export function growthFactor(change7d: number | null): number {
  const g = clamp(change7d ?? 0, -30, 30);
  return round(10 ** (0.004 * g), 4);
}

export function ageFactor(age: number | null): number {
  if (age === null) return 1;
  const peak = Math.log(540);
  const spread = 0.95;
  const z = (Math.log(Math.max(age, 14)) - peak) / spread;
  return round(0.82 + 0.36 * Math.exp(-(z * z) / 2), 4);
}

export function breadthFactor(chains: string[]): number {
  return round(1 + 0.03 * Math.log2(1 + Math.max(0, chains.length - 1)), 4);
}

/** Capital for one farm position, scaled to the protocol's own size. */
export function capitalFor(tvl: number): number {
  if (tvl >= 1_000_000_000) return 250;
  if (tvl >= 200_000_000) return 150;
  if (tvl >= 50_000_000) return 100;
  if (tvl >= 10_000_000) return 60;
  return 35;
}

export function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 75;
  if (age < 540) return 60;
  return 45;
}

function mainAction(p: Protocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const n = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return `Supply $${capital} of a stablecoin to ${n} on ${chain}, then borrow back about 30% against it and repay within a week, so the account shows both sides of the market. Keep health factor above 1.6 the whole time.`;
  if (c.includes('dex') || c.includes('liquidity'))
    return `Add $${capital} to ${n}'s deepest stablecoin pool on ${chain} and leave the LP position in place; route one small swap a week through the same pool. Stablecoin pairs keep impermanent loss near zero.`;
  if (c.includes('curator') || c.includes('allocator'))
    return `Deposit $${capital} into a ${n} vault on ${chain} and keep the vault shares; do not chase the highest-APY vault, pick the one with the most depositors and check which underlying markets it allocates to before depositing.`;
  if (c.includes('rwa'))
    return `Mint or buy $${capital} of ${n}'s yield-bearing asset on ${chain} and hold it in the farming wallet; complete any eligibility check the app itself asks for, and note the redemption window before you need the money back.`;
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('basis'))
    return `Deposit $${capital} of margin on ${n} (${chain}) and run one small delta-neutral hedge, closing and reopening it weekly so volume accrues without directional risk. Set a hard stop: if funding flips against you for 3 days, close.`;
  if (c.includes('yield'))
    return `Deposit $${capital} into ${n}'s main yield strategy on ${chain} and keep the receipt token; compound rewards back in instead of withdrawing them, and check the strategy's underlying protocols once a month.`;
  if (c.includes('stable'))
    return `Mint $${capital} of ${n}'s stable asset on ${chain} and park it in the protocol's own savings or staking module if one exists; watch the peg weekly and exit if it trades below $0.98 for a day.`;
  if (c.includes('restak') || c.includes('staking'))
    return `Stake $${capital} of the base asset through ${n} on ${chain} and keep the liquid receipt in the same wallet for the whole window; note the unbonding period so the exit is planned, not panicked.`;
  if (c.includes('insurance'))
    return `Buy $${capital} of cover through ${n} on ${chain} for a protocol you already use, and keep the policy active for its full term.`;
  if (c.includes('payments') || c.includes('chain'))
    return `Bridge $${capital} to ${chain} and make one real transfer or payment through ${n} each week, keeping a small balance on the network between uses.`;
  if (c.includes('prediction'))
    return `Fund $${capital} on ${n} and place one small, genuinely-held market position a week rather than wash-trading the same market.`;
  return `Deposit $${capital} of a stablecoin into ${n} on ${chain} through its own app and keep the position open; use the product the way a normal user would, because points systems are built to filter wallets that do not.`;
}

function riskNote(p: Protocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('curator') || c.includes('allocator'))
    return `Know the layered risk: your deposit sits in ${p.name} vaults that allocate into other lending markets, so a bad debt event underneath reaches you. Check the vault's market list monthly and leave if one market passes half the vault. Cost: $0. Time: 10 minutes a month.`;
  if (c.includes('rwa'))
    return `RWA risk is off-chain: the yield depends on an issuer and a custodian, and redemptions can queue. Keep this position money you can leave locked for a quarter. Cost: $0. Time: 5 minutes to read the redemption terms.`;
  if (c.includes('lend') || c.includes('cdp'))
    return `Liquidation is the risk that ends farms early: keep the borrow small, set a price alert, and never let health factor drift toward 1. Cost: $0. Time: 5 minutes to set the alert.`;
  if (p.chains.length === 1)
    return `Single-chain risk: everything rides on ${p.chains[0] ?? 'one network'} staying live and unexploited. Keep the position sized so a total loss is annoying, not ruinous. Cost: $0. Time: none.`;
  return `Size it as a speculation, not savings: the position can lose money even if a token launches, and most pre-token protocols never launch one. Cost: $0. Time: none.`;
}

/**
 * A costed, timed farm plan derived from the protocol's own record:
 * category decides the action and the risk note, TVL decides the capital,
 * age the window, chain count the gas budget. Every step states cost
 * and time, and the plan ends with an exit rule, not just an entry.
 */
export function farmPlan(p: Protocol, age: number | null): { steps: string[]; costUsd: number; days: number } {
  const chain = p.chains[0] ?? 'its main chain';
  const second = p.chains[1];
  const capital = capitalFor(p.tvl_usd);
  const days = holdDaysFor(age);
  const gas = p.chains.length > 3 ? 6 : 3;
  const weeklyGas = 2;
  const weeks = Math.ceil(days / 7);
  const totalGas = gas + weeklyGas * weeks;
  const steps = [
    `Use a dedicated wallet for ${p.name} only, fund it with $${capital} plus about $${totalGas} of gas money on ${chain}, and back the recovery phrase up offline. Never type it into a site; a real claim never asks for it. Cost: under $1 to create. Time: 10 minutes.`,
    `${mainAction(p, capital, chain)} Cost: $${capital} of capital at risk plus about $${gas} of gas. Time: 15 minutes to set up.`,
    second
      ? `Repeat a smaller version on ${second} with about $${Math.round(capital / 3)} so the account is active on two of its ${p.chains.length} chains, not just ${chain}. Cross-chain activity is cheap to add now and impossible to backdate later. Cost: $${Math.round(capital / 3)} more capital and about $3 of gas. Time: 10 minutes.`
      : `Add one more distinct action inside ${p.name} (a second pool, market or vault) with about $${Math.round(capital / 3)}, so the account is not a single-transaction wallet. Cost: $${Math.round(capital / 3)} more capital and about $2 of gas. Time: 10 minutes.`,
    `Once a week for ${weeks} weeks, do one genuine action: top up, rebalance, vote, swap or claim-and-restake, sized at $10-$25. Spaced, varied activity is what points systems reward; one burst is what they filter. Cost: about $${weeklyGas} of gas a week, $${weeklyGas * weeks} in all. Time: 10 minutes a week.`,
    `Hold the main position for at least ${days} days so it appears in several weekly snapshots; set a calendar reminder instead of checking daily. Cost: the $${capital} stays deployed and earns whatever the position earns. Time: ${days} days, mostly waiting.`,
    riskNote(p),
    `Watch only ${p.name}'s own announcements for a points, claim or launch page, and never pay anyone to claim; a real claim costs gas, not a fee. Cost: $0 to check, about $3 of gas if a claim opens. Time: 5 minutes a week.`,
    `Keep a farm log with the wallet address, entry dates, amounts and transaction hashes. Exit rule: unwind in reverse order if TVL falls more than 40% from the snapshot, if the peg or vault breaks, or after ${days + 45} days with no points or launch signal. Cost: nothing but the log. Time: 5 minutes per entry.`,
  ];
  return { steps, costUsd: capital + Math.round(capital / 3) + totalGas, days };
}

const percentile = (sorted: number[], x: number): number => {
  if (sorted.length < 2) return 50;
  let lo = 0;
  while (lo < sorted.length && sorted[lo]! < x) lo++;
  return Math.round((lo / (sorted.length - 1)) * 100);
};

export function buildBoard(snapshot: Snapshot, fit: Fit): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const watch = new Set(snapshot.watchlist);
  const chosen = new Map<string, Protocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const bandFactor = 10 ** (0.5 * fit.resid_sd_dex);
  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const offset = fit.category_offsets[p.category ?? 'Uncategorised']?.offset_dex ?? 0;
    const curve = 10 ** (fit.intercept + fit.slope * Math.log10(Math.max(p.tvl_usd, 1)) + offset);
    const growth = growthFactor(p.change_7d);
    const ageF = ageFactor(age);
    const breadth = breadthFactor(p.chains);
    const quality = tvlQuality(p);
    const implied = Math.max(1, Math.round(curve * growth * ageF * breadth * quality));
    const plan = farmPlan(p, age);
    const prob = watch.has(p.slug) ? LAUNCH_PROB_WATCHLIST : LAUNCH_PROB_EARLY;
    const farmEv = prob * AIRDROP_POOL_SHARE * implied * (plan.costUsd / Math.max(p.tvl_usd, 1));
    return { p, age, offset, curve, growth, ageF, breadth, quality, implied, plan, farmEv };
  });
  scored.sort((a, b) => b.implied - a.implied || a.p.slug.localeCompare(b.p.slug));

  const multiples = scored.map((s) => Math.log10(s.implied / Math.max(s.p.tvl_usd, 1))).sort((a, b) => a - b);
  const growths = scored.map((s) => s.p.change_7d ?? 0).sort((a, b) => a - b);
  const breadths = scored.map((s) => s.p.chains.length).sort((a, b) => a - b);
  const ages = scored.map((s) => s.ageF).sort((a, b) => a - b);
  const evs = scored.map((s) => Math.log10(Math.max(s.farmEv, 1e-6))).sort((a, b) => a - b);

  return scored.map((s, i) => {
    const parts = {
      multiple: percentile(multiples, Math.log10(s.implied / Math.max(s.p.tvl_usd, 1))),
      growth: percentile(growths, s.p.change_7d ?? 0),
      breadth: percentile(breadths, s.p.chains.length),
      age: percentile(ages, s.ageF),
      farm_ev: percentile(evs, Math.log10(Math.max(s.farmEv, 1e-6))),
    };
    const score = Math.round(
      0.3 * parts.multiple + 0.2 * parts.growth + 0.15 * parts.breadth + 0.15 * parts.age + 0.2 * parts.farm_ev,
    );
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      listed_at: s.p.listed_at,
      age_days: s.age,
      watchlist: watch.has(s.p.slug),
      implied_value_usd: s.implied,
      implied_multiple: round(s.implied / Math.max(s.p.tvl_usd, 1), 4),
      band_usd: {
        bear: Math.round(s.implied / bandFactor),
        base: s.implied,
        bull: Math.round(s.implied * bandFactor),
      },
      opportunity_score: score,
      score_parts: parts,
      farm_ev_usd: round(s.farmEv, 2),
      farm_ev_per_100: round((s.farmEv / s.plan.costUsd) * 100, 2),
      flags: flagsFor(s.p),
      factors: {
        curve_usd: Math.round(s.curve),
        category_offset_dex: s.offset,
        growth: s.growth,
        age: s.ageF,
        breadth: s.breadth,
        tvl_quality: s.quality,
      },
      farm_steps: s.plan.steps,
      farm_cost_usd: s.plan.costUsd,
      farm_days: s.plan.days,
    };
  });
}

export function auditSnapshot(snapshot: Snapshot, board: BoardRow[]): Audit {
  const counts: Record<string, number> = {
    already_token: 0,
    excluded_category: 0,
    wrapped_or_versioned_name: 0,
    exchange_front: 0,
  };
  const examples: Record<string, Protocol[]> = {
    already_token: [],
    excluded_category: [],
    wrapped_or_versioned_name: [],
    exchange_front: [],
  };
  let rankableBelow = 0;
  for (const p of snapshot.protocols) {
    const reason = exclusionReason(p);
    if (reason === null) {
      if (p.tvl_usd < snapshot.floor_usd) rankableBelow++;
    } else {
      counts[reason] = (counts[reason] ?? 0) + 1;
      examples[reason]!.push(p);
    }
  }
  const topNames = (ps: Protocol[]): string[] =>
    [...ps].sort((a, b) => b.tvl_usd - a.tvl_usd).slice(0, 6).map((p) => p.name);
  return {
    total: snapshot.protocols.length,
    already_token: counts.already_token!,
    excluded_category: counts.excluded_category!,
    wrapped_or_versioned_name: counts.wrapped_or_versioned_name!,
    exchange_front: counts.exchange_front!,
    rankable_below_floor: rankableBelow,
    board: board.length,
    examples: {
      already_token: topNames(examples.already_token!),
      excluded_category: topNames(examples.excluded_category!),
      wrapped_or_versioned_name: topNames(examples.wrapped_or_versioned_name!),
      exchange_front: topNames(examples.exchange_front!),
    },
  };
}

export function categoryStats(snapshot: Snapshot, fit: Fit, board: BoardRow[]): CategoryStat[] {
  const comps = compPoints(snapshot, fit);
  const byCat = new Map<string, { multiples: number[]; rows: number; tvl: number }>();
  const ensure = (c: string) => {
    const cur = byCat.get(c) ?? { multiples: [], rows: 0, tvl: 0 };
    byCat.set(c, cur);
    return cur;
  };
  for (const c of comps) ensure(c.category ?? 'Uncategorised').multiples.push(c.multiple);
  for (const r of board) {
    const cur = ensure(r.category ?? 'Uncategorised');
    cur.rows++;
    cur.tvl += r.tvl_usd;
  }
  return [...byCat.entries()]
    .map(([category, v]) => ({
      category,
      comps: v.multiples.length,
      median_multiple: v.multiples.length ? round(median(v.multiples), 3) : null,
      offset_dex: fit.category_offsets[category]?.offset_dex ?? 0,
      board_rows: v.rows,
      board_tvl_usd: Math.round(v.tvl),
    }))
    .filter((c) => c.board_rows > 0)
    .sort((a, b) => b.board_tvl_usd - a.board_tvl_usd);
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX')
    .sort((a, b) => b.mcap_usd! - a.mcap_usd!)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      multiple: round(p.mcap_usd! / Math.max(p.tvl_usd, 1), 3),
      change_7d: p.change_7d,
    }));
}

export function boardIssue(rows: BoardRow[], snapshot: Snapshot): string | null {
  if (rows.length < 100) return `board has ${rows.length} rows, needs at least 100`;
  const slugs = new Set(rows.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length) return `missing watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    if (r.rank !== i + 1) return `rank ${i + 1} is ${r.rank}`;
    if (i > 0 && r.implied_value_usd > rows[i - 1]!.implied_value_usd) return `value rises at rank ${r.rank}`;
    if (r.band_usd.bear > r.band_usd.base || r.band_usd.base > r.band_usd.bull) return `${r.slug} band order`;
    if (r.opportunity_score < 0 || r.opportunity_score > 100) return `${r.slug} score range`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} farm step count`;
    for (const s of r.farm_steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} farm step length ${s.length}`;
  }
  return null;
}

export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as Record<string, unknown>;
  if (typeof raw.as_of !== 'string' || !Array.isArray(raw.protocols) || !Array.isArray(raw.watchlist)) {
    throw new Error('snapshot.json is not the sealed shape');
  }
  const protocols = (raw.protocols as Record<string, unknown>[]).map((p) => ({
    slug: String(p.slug),
    name: String(p.name),
    category: typeof p.category === 'string' ? p.category : null,
    chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
    tvl_usd: Number(p.tvl_usd),
    change_7d: typeof p.change_7d === 'number' ? p.change_7d : null,
    mcap_usd: typeof p.mcap_usd === 'number' ? p.mcap_usd : null,
    listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
    gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
    symbol: typeof p.symbol === 'string' ? p.symbol : null,
  }));
  return {
    as_of: raw.as_of,
    source: String(raw.source ?? ''),
    floor_usd: Number(raw.floor_usd),
    protocols,
    watchlist: raw.watchlist as string[],
  };
}
