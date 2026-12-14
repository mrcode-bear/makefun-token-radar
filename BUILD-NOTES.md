# Build notes — token launch radar (comps-fit-2)

Snapshot: 758 protocols, 40 on the watchlist, floor $50,000,000 TVL.
Board: 174 rows — all 40 watchlist protocols plus the 134 largest rankable
pre-token protocols below the floor. Rankable means the record carries no
token and the protocol is not a wrapped, staked, bridged or exchange product
of a token that already trades. The dashboard shows the full exclusion
audit with examples, because "we excluded wrappers" is a claim a reader
should be able to check.

## What changed from comps-fit-1, and why

The first version ranked Steakhouse Financial and Gauntlet at roughly
$100M / $86M implied. Both are risk curators: their TVL is deposits they
allocate into other lending markets, so pricing it like owned TVL counts
the same dollars twice — once at the curator, once at the market
underneath. comps-fit-2 haircuts categories whose TVL is mostly other
protocols' assets (Risk Curators and Onchain Capital Allocator ×0.50,
Yield Aggregator and Liquidity Manager ×0.65, Stablecoin Wrapper ×0.60)
and flags every affected row in its detail view. Steakhouse stays #1 at
$49.9M, but now the number is defensible, and RWA protocols with owned TVL
(OnRe, OpenTrade, Plume Vaults) move up behind it.

Also new: bear/base/bull bands from the fit's residual spread, an
opportunity score (percentiles inside the board), farm expected value
under stated assumptions, category multiple stats, a comps scatter chart,
and farm plans with a category risk note and an explicit exit rule. The
best opportunity score (Theo Network thBill, 94/100, rank #40 by value)
is deliberately not the top of the value ranking: the biggest implied
value is rarely the best farm, and the dashboard says so.

## Model

- Comparable set: snapshot protocols with a live market cap and at least
  $5M TVL, exchanges excluded.
- Fit `log10(mcap) = a + b * log10(tvl)`, drop comps whose residual exceeds
  one dex, refit. On this snapshot: a = 3.878, b = 0.417, 92 comps kept,
  R² = 0.31, residual 0.49 dex. The slope below 1 is the point: the market
  pays less per TVL dollar as protocols get bigger, so a flat multiple
  overvalues the largest rows.
- Category offset: median comp residual per category, shrunk by
  n / (n + 8) and capped at ±0.35 dex. Categories with no live comp get a
  zero offset and the dashboard counts them.
- TVL-quality haircut as above; growth factor
  `10^(0.004 * clamp(change_7d, -30, 30))`, age factor peaking near 540
  days tracked, breadth factor `1 + 0.03 * log2(chains)`.
- Band: implied value ×/÷ 10^(0.5 × residual SD), about ×1.76 / ÷1.76.
- Opportunity score: percentiles inside the board — 30% implied multiple,
  20% 7-day growth, 15% chain breadth, 15% age factor, 20% farm EV.
- Farm EV: 8% community pool × launch probability (50% watchlist, 30%
  early) × plan cost / TVL. A conservative pro-rata floor, stated wherever
  the number appears.

Farm plans are generated from each protocol's own record: category picks
the action and the risk note, TVL picks the capital ($35–$250 plus a
second position), age picks the holding window (45–75 days), chain count
picks the gas budget. Every step states its cost and time, and the last
step is an exit rule (TVL down 40%, peg/vault break, or no signal after
the window plus 45 days).

Dashboard: static, no network, no framework. Evidence charts, board with
search, category and chain filters, watchlist toggle and seven sort
orders; a detail view per protocol with factor breakdown, band, flags,
farm maths and the full plan; the exclusion audit; the live-token
comparable set shown separately below the board. Screenshots are the
board, a detail view and a filtered view of this same page.

Limits: implied value is a claim about a hypothetical launch at snapshot
figures, not a prediction. TVL is not revenue, the fit explains only about
a third of log market-cap variance, a protocol that records no token on
DefiLlama may still have one, and the TVL-quality haircuts are judgement
calls — stated, uniform by category, and easy to argue with, which is the
point of showing them.
