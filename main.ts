// Undervisited Radar: rank the eligible games most likely to pass 100,000
// visits within the 30 days after the snapshot.
//
// Reads the single snapshot /input/<id>.in, writes {"ranked":[...]} to /output/<id>.out.
// Offline, deterministic, no randomness.
import * as fs from "node:fs";
import * as path from "node:path";

type Game = {
  id: string;
  name?: string;
  creator?: string;
  visits: number;
  favorites?: number;
  avg_session_min?: number;
  days_since_release?: number;
  daily_visits?: number[];
};

function median(a: number[]): number {
  if (a.length === 0) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function logSlope(dv: number[]): number {
  // OLS slope of log(v+5) over the available days.
  const pts = dv.map((v, j) => [j, Math.log(v + 5)] as [number, number]);
  const n = pts.length;
  if (n < 2) return 0;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const [j, y] of pts) { sx += j; sy += y; sxx += j * j; sxy += j * y; }
  const den = n * sxx - sx * sx;
  return den === 0 ? 0 : (n * sxy - sx * sy) / den;
}

function upRatio(dv: number[]): number {
  const n = dv.length;
  if (n < 2) return 0;
  let up = 0;
  const from = Math.max(1, n - 6);
  for (let j = from; j < n; j++) if (dv[j] >= dv[j - 1]) up++;
  return up / (n - from);
}

type Feats = {
  id: string; visits: number; days: number;
  r5: number; d1: number; growth: number;
  need: number; needd: number;
  ld1: number; lvis: number; lr5: number; lgrowth: number;
  fav: number; sess: number; ldays: number; ups: number;
};

function features(g: Game): Feats {
  const dvAll = g.daily_visits ?? [];
  const vis = g.visits;
  const days = Math.max(1, g.days_since_release ?? 1);
  const r5n = Math.min(5, dvAll.length);
  const r5 = median(dvAll.slice(dvAll.length - r5n));
  const d1 = dvAll.length ? dvAll[dvAll.length - 1] : 0;
  const prevWin = days > 10 ? dvAll.slice(3, 10) : dvAll.slice(0, Math.max(1, Math.min(days, dvAll.length)));
  const prev = median(prevWin);
  const growth = Math.min(Math.max(r5 / Math.max(1e-9, prev), 1e-9), 50);
  const fav = (g.favorites ?? 0) / Math.max(1, vis);
  const sess = g.avg_session_min ?? 0;
  const need = (100000 - vis) / 30 / Math.max(1e-9, r5);
  const needd = (100000 - vis) / 30 / Math.max(1e-9, Math.max(d1, r5));
  return {
    id: g.id, visits: vis, days,
    r5, d1, growth,
    need: Math.log(Math.min(need, 1e7)),
    needd: Math.log(Math.min(needd, 1e7)),
    ld1: Math.log(1 + d1), lvis: Math.log(1 + vis), lr5: Math.log(1 + r5),
    lgrowth: Math.log(growth),
    fav, sess, ldays: Math.log(days),
    ups: upRatio(dvAll),
  };
}

// Logistic weights fitted on the kit's 12 practice snapshots (z-scored, L2=1.0).
type Model = { keys: string[]; w: number[]; b: number; mu: number[]; sd: number[] };
const MODELS: Record<string, Model> = {
  A: { keys: ["needd", "ld1", "lvis", "fav", "sess", "ldays"], w: [-0.39466, 0.704839, -0.149081, 0.387637, 0.409051, -0.344382], b: -3.550527, mu: [2.23799, 5.827486, 6.807263, 0.052419, 13.374551, 0.953523], sd: [1.053981, 1.026851, 1.198137, 0.031008, 7.64464, 0.503753] },
  B: { keys: ["need", "lr5", "lgrowth", "fav", "sess", "ldays", "ups"], w: [-0.17692, 0.262244, 0.174083, 0.402616, 0.078824, 0.366275, 0.799448], b: -4.135653, mu: [2.519358, 5.546852, 1.558093, 0.052445, 13.477509, 2.288087, 0.461361], sd: [1.226599, 1.165162, 1.961627, 0.030586, 7.865281, 0.263391, 0.216013] },
  C: { keys: ["need", "lr5", "lgrowth", "fav", "sess", "ldays", "ups"], w: [-0.645737, 0.742144, 0.17798, 0.353864, 0.169668, -0.383836, 1.069184], b: -5.005376, mu: [3.764252, 4.309735, 0.151431, 0.05248, 14.07309, 4.304916, 0.512241], sd: [1.564576, 1.468714, 0.557158, 0.029485, 7.740879, 1.092502, 0.195249] },
};

function groupOf(f: Feats): string {
  return f.days <= 5 ? "A" : f.days <= 14 ? "B" : "C";
}

function scoreOf(f: Feats, viral: boolean): number {
  const m = MODELS[groupOf(f)];
  let z = m.b;
  for (let i = 0; i < m.keys.length; i++) {
    const v = (f as unknown as Record<string, number>)[m.keys[i]];
    z += m.w[i] * ((v - m.mu[i]) / m.sd[i]);
  }
  if (viral) z += 0.4 * Math.max(0, f.lgrowth);
  return z;
}

function main() {
  const inDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const files = fs.readdirSync(inDir).filter((f) => f.endsWith(".in")).sort();
  if (files.length === 0) throw new Error("no input file");
  const inFile = files[0];
  const id = inFile.slice(0, -3);
  const snap = JSON.parse(fs.readFileSync(path.join(inDir, inFile), "utf8")) as { games: Game[] };
  const games = snap.games ?? [];

  // Platform week kind from the established (>=25k) games and the eligible field.
  const est = games.filter((g) => g.visits >= 25000);
  const slopes = est.map((g) => logSlope(g.daily_visits ?? [])).sort((a, b) => a - b);
  const ms = slopes.length ? median(slopes) : 0;
  const eligAll = games.filter((g) => g.visits < 25000);
  const grows = eligAll.map((g) => {
    const f = features(g);
    return Math.log((sum(g.daily_visits ?? [], Math.max(0, (g.daily_visits ?? []).length - 3)) / 3) / Math.max(1e-9, sum(g.daily_visits ?? [], 0, Math.min(7, (g.daily_visits ?? []).length)) / 7));
  });
  const mg = grows.length ? median(grows) : 0;

  let kind: "none" | "quiet" | "normal" | "viral";
  if (ms < -0.015) kind = "none";
  else if (ms > 0.012 || mg > 0.35) kind = "viral";
  else if (mg < 0.05) kind = "quiet";
  else kind = "normal";

  const K = kind === "quiet" ? 5 : kind === "normal" ? 8 : 10;

  const feats = eligAll.map(features);
  const ranked = kind === "none" ? [] : feats
    .map((f) => ({ id: f.id, s: scoreOf(f, kind === "viral") }))
    .sort((a, b) => b.s - a.s)
    .slice(0, K)
    .map((x) => x.id);

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, id + ".out"), JSON.stringify({ ranked }));
}

function sum(a: number[], from: number, to?: number): number {
  let s = 0;
  for (let j = from; j < (to === undefined ? a.length : Math.min(to, a.length)); j++) s += a[j];
  return s;
}

main();
