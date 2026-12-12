# makefun-token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/mrcode-bear/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/mrcode-bear/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar that prices pre-token protocols from the snapshot's own
live-token comparables: a robust log-log fit of market cap on TVL, category
offsets shrunk by comp count, and small growth, age and chain-breadth factors.
The board covers the full 40-protocol watchlist plus 138 early protocols below
the floor (178 rows in all), each with a costed, timed farm plan, and the static dashboard shows
the board, a detail view per protocol, filters, sorting, and the live-token
comparable set kept apart from the ranking.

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
adjusted by its category's median comp residual (shrunk toward zero when the
category has few comps, capped at ±0.35 dex), a clamped 7-day growth factor,
an age factor peaking near 18 months tracked, and a chain-breadth factor.
No protocol name is special-cased; the dashboard states the fitted numbers.

Implied value is this board's own claim, not a prediction that a token will
be issued. "Records no token" means DefiLlama's record carries none.

---

<sub>Entered on [make.fun](https://make.fun/?ref=72g0pjvz&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
