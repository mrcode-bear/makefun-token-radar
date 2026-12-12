# Build notes — token launch radar

Snapshot: 758 protocols, 40 on the watchlist, floor $50,000,000 TVL.
Board: 178 rows — all 40 watchlist protocols plus the 138 largest rankable
pre-token protocols below the floor. Rankable means the record carries no
token and the protocol is not a wrapped, staked, bridged or exchange product
of a token that already trades.

Model (`comps-fit-1`, fitted at runtime, nothing hardcoded per protocol):

- Comparable set: snapshot protocols with a live market cap and at least
  $5M TVL, exchanges excluded.
- Fit `log10(mcap) = a + b * log10(tvl)`, drop comps whose residual exceeds
  one dex, refit. On this snapshot: a = 3.878, b = 0.417, 92 comps kept,
  R² = 0.31, residual 0.49 dex. The slope below 1 is the point: the market
  pays less per TVL dollar as protocols get bigger, so a flat multiple
  overvalues the largest rows.
- Category offset: median comp residual per category, shrunk by
  n / (n + 8) and capped at ±0.35 dex.
- Growth factor `10^(0.004 * clamp(change_7d, -30, 30))`, age factor peaking
  near 540 days tracked, breadth factor `1 + 0.03 * log2(chains)`.

Top of the board on this snapshot: Steakhouse Financial, $99.8M implied on
$2.75B TVL (0.036×), then Gauntlet and USDD. Implied multiples fall with size,
which matches the live comps: median mcap/TVL is about 0.42× at $5–50M TVL
and about 0.02–0.03× above $1B.

Farm plans are generated from each protocol's own record: category picks the
action, TVL picks the capital ($35–$250 plus a second position), age picks
the holding window (45–75 days), chain count picks the gas budget. Every
step states its cost and time; the all-in figure is capital plus gas.

Dashboard: static, no network, no framework. Board with search, category and
chain filters, watchlist toggle and five sort orders; a detail view per
protocol with the factor breakdown and the full farm plan; the live-token
comparable set shown separately below the board. Screenshots are the board,
a detail view and a filtered view of this same page.

Limits: implied value is a claim about a hypothetical launch at snapshot
figures, not a prediction. TVL is not revenue, the fit explains only about
a third of log market-cap variance, and a protocol that records no token on
DefiLlama may still have one.
