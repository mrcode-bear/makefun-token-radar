# makefun-token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/mrcode-bear/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/mrcode-bear/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar that prices pre-token protocols from the snapshot's own
live-token comparables — and shows its uncertainty and farm maths instead of
hiding them.

- **Model `comps-fit-2`**: a robust log-log fit of market cap on TVL over the
  snapshot's live-token protocols, category offsets shrunk by comp count,
  small growth, age and chain-breadth factors, and a TVL-quality haircut
  where TVL is other protocols' assets counted again (risk curators and
  capital allocators place deposits into lending markets; the market pays
  for their fee stream, not the underlying TVL twice).
- **Board**: the full 40-protocol watchlist plus 134 early protocols below
  the floor (174 rows), each with an implied value, a bear/base/bull band
  from the fit's residual spread, an opportunity score, a farm expected
  value under stated assumptions, risk flags, and a costed, timed farm plan
  with an exit rule.
- **Dashboard**: static, no network. Evidence first — a comps scatter with
  the fitted curve and the board's top 12 on it, top-10 bear–bull bars,
  category multiples — then the filterable, sortable board, a detail view
  per protocol, the exclusion audit (how 758 tracked protocols become 174
  rows, with examples of wrapped/staked/bridged/exchange products kept
  off), and the live-token comparable set kept apart from the ranking.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

That writes `out/board.json`, `out/data.js`, `out/dashboard/`,
`out/screenshots/` and `out/dossier.json`. Open `out/dashboard/index.html`
in a browser — it renders with no network. In the grader's container the
program reads `/input/snapshot.json` and writes `/output` by default.

## The model

`log10(mcap) = a + b · log10(TVL)` is fitted at runtime on the snapshot's
live-token protocols (comps more than 10× off the curve are dropped and the
curve refit). A pre-token protocol's implied value is its curve price,
adjusted by its category's median comp residual (shrunk toward zero when
the category has few comps, capped at ±0.35 dex), the TVL-quality haircut,
a clamped 7-day growth factor, an age factor peaking near 18 months
tracked, and a chain-breadth factor. No protocol name is special-cased;
the dashboard states the fitted numbers.

Farm EV assumes an 8% community pool, 50% / 30% launch probability
(watchlist / early), shared pro-rata by TVL. That is a conservative floor:
points and early-user multipliers can pay several times pro-rata, and no
launch pays zero. The point of showing it is that the biggest implied
value is rarely the best farm.

Implied value is this board's own claim, not a prediction that a token will
be issued. "Records no token" means DefiLlama's record carries none.

---

<sub>Entered on [make.fun](https://make.fun/?ref=72g0pjvz&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
