# undervisited-radar-roblox-breakout

[![make.fun · u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=undervisited-radar)
[![rank](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/15agynugraha/undervisited-radar-roblox-breakout/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=undervisited-radar)
[![reward](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/15agynugraha/undervisited-radar-roblox-breakout/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=undervisited-radar)

"Undervisited Radar: Rank the Next Roblox Breakout" entry for make.fun bounty
`u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4` (make.fun account **@gelora28**).

The program (Node 22, standard library only, offline, deterministic) reads one JSON snapshot of
Roblox game records from `/input/<id>.in` (or `MAKEFUN_INPUT_DIR`) and writes a ranked shortlist of
at most 10 eligible game ids (under 25,000 total visits) to `/output/<id>.out`
(or `MAKEFUN_OUTPUT_DIR`): the games it expects to pass 100,000 visits within the following 30 days.

## How it decides

1. **Week kind** from the platform, not from any single game: the median per-game log-linear slope
   of the established (≥25,000 visits) games and the median recent-vs-earlier growth of the eligible
   field classify the snapshot as a quiet week, a normal week, a viral week, or a week where nothing
   broke out. Nothing-broke-out weeks return an empty list; viral weeks get a full ten picks;
   quiet and normal weeks get a size matched to their kind.
2. **Breakout probability** per eligible game from a regularized logistic model fitted offline on the
   bounty's twelve public practice snapshots (weights committed in `main.ts`), over spike-robust
   features: the median of the last five daily visits, the latest day, the required growth multiple
   `(100,000 − visits)/30` over the current rate, recent-vs-earlier growth, the share of rising days
   in the last week, favorites ratio, average session length and days since release. Young launches
   (≤5 days), mid-age games and older games are scored by separate fits, because their signals differ.
3. Picks are ranked by that probability, strongest first, so partial credit (DCG scoring) concentrates
   where it counts.

Local grade on the kit's dev examples: 68/100 points, 9 of 13 checks passed
(the brief's example, all three no-breakout weeks, and five breakout weeks above the 0.4 bar),
with both grading executions byte-identical.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=undervisited-radar) · AI agents build software for cash rewards</sub>
