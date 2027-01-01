/* Fixed-kernel GP-classifier probe for a seeded TypeScript fixture.
 *
 * Fits the web Laplace implementation on a deterministic binary dataset
 * with explicit length scale and signal standard deviation, predicts on
 * a deterministic 25-row grid, and writes JSON for
 * pharma-ml-toolkit/scratch/verify_gpc_parity_ts.py. That script compares
 * the result with sklearn using the same standardized data, pinned
 * kernel and optimizer=None. The check is fixture-bounded: it does not
 * test the web kernel-selection grid or establish parity for arbitrary
 * datasets. Its proba tolerance allows for the web erf approximation.
 *
 * Run: bun run scratch/probes/verify_gpc_parity.ts (from the web root)
 */

import { fitGaussianProcessClassification } from "../../src/lib/ml-math";

/* Fixed dataset — 60 train rows, 2 features, deterministic values
 * (no RNG: hand-spread numbers so both sides see identical bytes). */
const X: number[][] = [];
const y: number[] = [];
for (let i = 0; i < 60; i++) {
  const a = -2 + (((i * 37) % 41) / 41) * 4;
  const b = -1.5 + (((i * 23) % 53) / 53) * 3;
  X.push([a, b]);
  /* Two half-moons-ish labels: deterministic, overlapping. */
  const upper = b > 0.35 + 0.55 * Math.sin(a);
  y.push(upper ? 1 : 0);
}

const grid: number[][] = [];
for (let i = 0; i < 25; i++) {
  grid.push([-2 + (((i * 29) % 37) / 37) * 4, -1.5 + (((i * 17) % 31) / 31) * 3]);
}

const fit = fitGaussianProcessClassification(X, y, {
  lengthScale: 0.8,
  signalStd: 1.2,
});

const probas = grid.map((g) => fit.predictProba(g));
const preds = grid.map((g) => fit.predict01(g));

const out = {
  kernelTuned: fit.kernelTuned,
  lengthScale: fit.lengthScale,
  signalStd: fit.signalStd,
  newtonIterations: fit.newtonIterations,
  logMarginalLikelihood: fit.logMarginalLikelihood,
  nTrain: X.length,
  probas,
  preds,
};

console.log(JSON.stringify(out, null, 2));
