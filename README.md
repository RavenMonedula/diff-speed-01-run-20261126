[![make.fun](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![make.fun rank](https://make.fun/badge/diff-speed-01-run-20261126/RavenMonedula/diff-speed-01-run-20261126/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![make.fun reward](https://make.fun/badge/diff-speed-01-run-20261126/RavenMonedula/diff-speed-01-run-20261126/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

# diff-speed

A faster drop-in for makefun-diff 1.0.0. `solve.js` returns exactly makefun-diff's patch for every `{ old, new }` input, byte for byte; `main.ts` answers every case in `/input/cases.json` and writes `/output/answers.json`.

How it is faster: lines are interned to integer ids once per case (the search compares ints, not strings), and the Myers greedy search keeps V arrays of int32 old-positions instead of allocating a path object per step — the edit script is rebuilt by backtracking the stored V arrays. Same decisions as makefun-diff: common prefix, then common suffix, then the greedy search with the deletion-wins tie-break and no edge pruning. Nothing is cached between cases.

Practice set: **4/4 answers identical** to the oracle, **~2.9x faster** than the house baseline on the diff itself (about 0.47 s vs 1.34 s of `run()` CPU over the 4 cases; whole program 0.83 s vs 1.84 s wall). Verified identical on 12 extra generated cases (3 seeds) and 11 edge cases (empty texts, CRLF, bare final lines, repeated lines).

Run locally:

```sh
mkdir -p out
MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Score locally with the kit scorer:

```sh
MAKEFUN_OUTPUT_DIR=out MAKEFUN_REFERENCE_DIR=<kit>/practice/reference MAKEFUN_SCORES_DIR=scores node <kit>/program/scorer/main.ts
```

Entry for the [make.fun bounty](https://make.fun/bounty/diff-speed-01-run-20261126) by [@raven-monedula](https://make.fun/r/ba6wp5re).
