export interface BuildingParams {
  floors: number;
  floorMass: number;
  stiffness: number;
  alphaDamping: number;
  betaDamping: number;
  safeLimit: number;
  pga: number;
  duration: number;
  dt: number;
}

export interface EigenResult {
  frequenciesRad: number[];
  frequenciesHz: number[];
  periods: number[];
  modeShapes: number[][];
}

export interface RootIteration {
  iter: number;
  omega: number;
  fx: number;
  dfx: number;
}

export interface CriticalFreqResult {
  criticalOmega: number | null;
  criticalHz: number | null;
  converged: boolean;
  iterations: RootIteration[];
  sweep: { omega: number; amplitude: number }[];
}

export interface TimeStepData {
  t: number;
  groundAcc: number;
  displacementsNoTmd: number[];
  displacementsWithTmd: number[];
  tmdDisplacement: number;
}

export interface OptimizationIteration {
  iter: number;
  massRatio: number;
  tuningRatio: number;
  md: number;
  kd: number;
  peakDisplacement: number;
}

export interface OptimizationResult {
  optimalMd: number;
  optimalKd: number;
  optimalCd: number;
  massRatio: number;
  tuningRatio: number;
  peakWithoutTmd: number;
  peakWithTmd: number;
  reductionPercent: number;
  history: OptimizationIteration[];
}

function get2D(mat: number[][], r: number, c: number): number {
  return mat[r]?.[c] ?? 0;
}

function set2D(mat: number[][], r: number, c: number, val: number): void {
  const row = mat[r];
  if (row && c >= 0 && c < row.length) {
    row[c] = val;
  }
}

export function buildSystemMatrices(params: BuildingParams) {
  const n = params.floors;

  const M: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? params.floorMass : 0))
  );

  const K: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      if (i === j) {
        return i < n - 1 ? 2 * params.stiffness : params.stiffness;
      }
      if (Math.abs(i - j) === 1) {
        return -params.stiffness;
      }
      return 0;
    })
  );

  const C: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from(
      { length: n },
      (_, j) =>
        params.alphaDamping * get2D(M, i, j) +
        params.betaDamping * get2D(K, i, j)
    )
  );

  return { M, K, C };
}

export function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const aug: number[][] = Array.from({ length: n }, (_, i) => [
    ...(A[i] ?? []),
    b[i] ?? 0,
  ]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(get2D(aug, row, col)) > Math.abs(get2D(aug, maxRow, col))) {
        maxRow = row;
      }
    }

    const tempRow = aug[col];
    const swapRow = aug[maxRow];
    if (tempRow && swapRow) {
      aug[col] = swapRow;
      aug[maxRow] = tempRow;
    }

    const pivot = get2D(aug, col, col);
    if (Math.abs(pivot) < 1e-12) continue;

    for (let row = col + 1; row < n; row++) {
      const factor = get2D(aug, row, col) / pivot;
      for (let k = col; k <= n; k++) {
        set2D(aug, row, k, get2D(aug, row, k) - factor * get2D(aug, col, k));
      }
    }
  }

  const x: number[] = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = get2D(aug, i, n);
    for (let j = i + 1; j < n; j++) {
      sum -= get2D(aug, i, j) * (x[j] ?? 0);
    }
    const diag = get2D(aug, i, i);
    x[i] = Math.abs(diag) < 1e-12 ? 0 : sum / diag;
  }

  return x;
}

export function computeStaticResponse(params: BuildingParams) {
  const { K } = buildSystemMatrices(params);
  const n = params.floors;
  const forces = Array.from(
    { length: n },
    (_, i) => params.floorMass * params.pga * ((i + 1) / n)
  );
  const displacements = solveLinearSystem(K, forces);
  return { forces, displacements };
}

export function solveEigenSystem(params: BuildingParams): EigenResult {
  const { M, K } = buildSystemMatrices(params);
  const n = params.floors;

  const invSqrtM = Array.from({ length: n }, (_, i) => {
    const mVal = get2D(M, i, i);
    return mVal > 0 ? 1 / Math.sqrt(mVal) : 0;
  });

  const A: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from(
      { length: n },
      (_, j) => (invSqrtM[i] ?? 0) * get2D(K, i, j) * (invSqrtM[j] ?? 0)
    )
  );

  const V: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))
  );

  for (let sweep = 0; sweep < 100; sweep++) {
    let offDiag = 0;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const val = get2D(A, p, q);
        offDiag += val * val;
      }
    }
    if (Math.sqrt(offDiag) < 1e-10) break;

    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = get2D(A, p, q);
        if (Math.abs(apq) < 1e-12) continue;

        const app = get2D(A, p, p);
        const aqq = get2D(A, q, q);
        const tau = (aqq - app) / (2 * apq);
        const t =
          tau >= 0
            ? 1 / (tau + Math.sqrt(1 + tau * tau))
            : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;

        set2D(A, p, p, app - t * apq);
        set2D(A, q, q, aqq + t * apq);
        set2D(A, p, q, 0);
        set2D(A, q, p, 0);

        for (let r = 0; r < n; r++) {
          if (r !== p && r !== q) {
            const arp = get2D(A, r, p);
            const arq = get2D(A, r, q);
            const newArp = c * arp - s * arq;
            const newArq = s * arp + c * arq;
            set2D(A, r, p, newArp);
            set2D(A, p, r, newArp);
            set2D(A, r, q, newArq);
            set2D(A, q, r, newArq);
          }
          const vrp = get2D(V, r, p);
          const vrq = get2D(V, r, q);
          set2D(V, r, p, c * vrp - s * vrq);
          set2D(V, r, q, s * vrp + c * vrq);
        }
      }
    }
  }

  const modes = Array.from({ length: n }, (_, idx) => {
    const omega = Math.sqrt(Math.max(get2D(A, idx, idx), 0));
    const rawVec = Array.from(
      { length: n },
      (_, r) => get2D(V, r, idx) * (invSqrtM[r] ?? 0)
    );
    const maxAbs = Math.max(...rawVec.map(Math.abs), 1e-12);
    const topVal = rawVec[n - 1] ?? 0;
    const sign = topVal >= 0 ? 1 : -1;
    const normalized = rawVec.map((val) => (val / maxAbs) * sign);
    return { omega, vec: normalized };
  });

  modes.sort((a, b) => a.omega - b.omega);

  return {
    frequenciesRad: modes.map((m) => m.omega),
    frequenciesHz: modes.map((m) => m.omega / (2 * Math.PI)),
    periods: modes.map((m) => (m.omega > 0 ? (2 * Math.PI) / m.omega : 0)),
    modeShapes: modes.map((m) => m.vec),
  };
}

export function steadyStateRoofAmplitude(
  params: BuildingParams,
  omega: number
): number {
  const { M, K, C } = buildSystemMatrices(params);
  const n = params.floors;
  const size = 2 * n;
  const sys: number[][] = Array.from({ length: size }, () =>
    Array(size).fill(0)
  );
  const rhs: number[] = Array(size).fill(0);

  for (let i = 0; i < n; i++) {
    rhs[i] = -get2D(M, i, i) * params.pga;
    for (let j = 0; j < n; j++) {
      const kDyn = get2D(K, i, j) - omega * omega * get2D(M, i, j);
      const cDyn = omega * get2D(C, i, j);
      set2D(sys, i, j, kDyn);
      set2D(sys, i, n + j, -cDyn);
      set2D(sys, n + i, j, cDyn);
      set2D(sys, n + i, n + j, kDyn);
    }
  }

  const sol = solveLinearSystem(sys, rhs);
  const reTop = sol[n - 1] ?? 0;
  const imTop = sol[2 * n - 1] ?? 0;
  return Math.sqrt(reTop * reTop + imTop * imTop);
}

export function findCriticalFrequency(
  params: BuildingParams,
  omega1: number
): CriticalFreqResult {
  const sweep: { omega: number; amplitude: number }[] = [];
  const maxOmega = Math.max(omega1 * 2.4, 15);
  const steps = 80;
  for (let i = 1; i <= steps; i++) {
    const w = (maxOmega * i) / steps;
    sweep.push({ omega: w, amplitude: steadyStateRoofAmplitude(params, w) });
  }

  const g = (w: number) =>
    steadyStateRoofAmplitude(params, w) - params.safeLimit;

  let wCurr = omega1 * 0.65;
  const h = 1e-4;
  const iterations: RootIteration[] = [];
  let converged = false;

  for (let iter = 1; iter <= 25; iter++) {
    const fx = g(wCurr);
    const dfx = (g(wCurr + h) - g(wCurr - h)) / (2 * h);
    iterations.push({ iter, omega: wCurr, fx, dfx });

    if (Math.abs(fx) < 1e-6) {
      converged = true;
      break;
    }
    if (Math.abs(dfx) < 1e-10) break;

    const step = fx / dfx;
    wCurr = Math.max(0.05, Math.min(omega1 * 1.05, wCurr - step));
  }

  const validRoot =
    converged && wCurr > 0 && wCurr <= omega1 * 1.05 ? wCurr : null;

  return {
    criticalOmega: validRoot,
    criticalHz: validRoot ? validRoot / (2 * Math.PI) : null,
    converged: validRoot !== null,
    iterations,
    sweep,
  };
}

export function generateEarthquakeRecord(
  duration: number,
  dt: number,
  pga: number,
  omega1: number,
  mode: "seismic" | "resonance",
  customCsv?: { t: number; acc: number }[]
): { t: number; acc: number }[] {
  if (customCsv && customCsv.length > 2) {
    return customCsv;
  }

  const steps = Math.floor(duration / dt);
  const record: { t: number; acc: number }[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    let acc = 0;
    if (mode === "resonance") {
      const ramp = Math.min(1, t / 1.5);
      acc = pga * ramp * Math.sin(omega1 * t);
    } else {
      const envelope = t < 1.5 ? t / 1.5 : Math.exp(-0.22 * (t - 1.5));
      const wave =
        0.55 * Math.sin(omega1 * 0.98 * t) +
        0.3 * Math.sin(omega1 * 1.75 * t + 0.7) +
        0.2 * Math.sin(omega1 * 2.6 * t + 1.9);
      acc = pga * envelope * wave;
    }
    record.push({ t, acc });
  }
  return record;
}

function rk4Integrate(
  Mdiag: number[],
  K: number[][],
  C: number[][],
  record: { t: number; acc: number }[]
): number[][] {
  const dof = Mdiag.length;
  let x: number[] = Array(dof).fill(0);
  let v: number[] = Array(dof).fill(0);
  const history: number[][] = [[...x]];

  const accel = (disp: number[], vel: number[], ag: number): number[] => {
    const a: number[] = Array(dof).fill(0);
    for (let i = 0; i < dof; i++) {
      let fInternal = 0;
      for (let j = 0; j < dof; j++) {
        fInternal +=
          get2D(K, i, j) * (disp[j] ?? 0) + get2D(C, i, j) * (vel[j] ?? 0);
      }
      const mass = Mdiag[i] ?? 1;
      a[i] = -ag - fInternal / mass;
    }
    return a;
  };

  for (let step = 0; step < record.length - 1; step++) {
    const currPt = record[step];
    const nextPt = record[step + 1];
    if (!currPt || !nextPt) continue;

    const dt = nextPt.t - currPt.t;
    const ag0 = currPt.acc;
    const ag1 = nextPt.acc;
    const agMid = 0.5 * (ag0 + ag1);

    const k1x = v;
    const k1v = accel(x, v, ag0);

    const x2 = x.map((xi, i) => xi + 0.5 * dt * (k1x[i] ?? 0));
    const v2 = v.map((vi, i) => vi + 0.5 * dt * (k1v[i] ?? 0));
    const k2x = v2;
    const k2v = accel(x2, v2, agMid);

    const x3 = x.map((xi, i) => xi + 0.5 * dt * (k2x[i] ?? 0));
    const v3 = v.map((vi, i) => vi + 0.5 * dt * (k2v[i] ?? 0));
    const k3x = v3;
    const k3v = accel(x3, v3, agMid);

    const x4 = x.map((xi, i) => xi + dt * (k3x[i] ?? 0));
    const v4 = v.map((vi, i) => vi + dt * (k3v[i] ?? 0));
    const k4x = v4;
    const k4v = accel(x4, v4, ag1);

    x = x.map(
      (xi, i) =>
        xi +
        (dt / 6) *
          ((k1x[i] ?? 0) +
            2 * (k2x[i] ?? 0) +
            2 * (k3x[i] ?? 0) +
            (k4x[i] ?? 0))
    );
    v = v.map(
      (vi, i) =>
        vi +
        (dt / 6) *
          ((k1v[i] ?? 0) +
            2 * (k2v[i] ?? 0) +
            2 * (k3v[i] ?? 0) +
            (k4v[i] ?? 0))
    );
    history.push([...x]);
  }

  return history;
}

export function runTimeSimulation(
  params: BuildingParams,
  record: { t: number; acc: number }[],
  tmd: { md: number; kd: number; cd: number }
): TimeStepData[] {
  const { M, K, C } = buildSystemMatrices(params);
  const n = params.floors;
  const mBase = Array.from({ length: n }, (_, i) => get2D(M, i, i));

  const noTmdHist = rk4Integrate(mBase, K, C, record);

  const mExt = [...mBase, tmd.md];
  const kExt: number[][] = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i < n && j < n ? get2D(K, i, j) : 0))
  );
  set2D(kExt, n - 1, n - 1, get2D(kExt, n - 1, n - 1) + tmd.kd);
  set2D(kExt, n, n, get2D(kExt, n, n) + tmd.kd);
  set2D(kExt, n - 1, n, get2D(kExt, n - 1, n) - tmd.kd);
  set2D(kExt, n, n - 1, get2D(kExt, n, n - 1) - tmd.kd);

  const cExt: number[][] = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i < n && j < n ? get2D(C, i, j) : 0))
  );
  set2D(cExt, n - 1, n - 1, get2D(cExt, n - 1, n - 1) + tmd.cd);
  set2D(cExt, n, n, get2D(cExt, n, n) + tmd.cd);
  set2D(cExt, n - 1, n, get2D(cExt, n - 1, n) - tmd.cd);
  set2D(cExt, n, n - 1, get2D(cExt, n, n - 1) - tmd.cd);

  const withTmdHist = rk4Integrate(mExt, kExt, cExt, record);

  return record.map((pt, idx) => {
    const noTmdRow = noTmdHist[idx] ?? Array(n).fill(0);
    const withTmdRow = withTmdHist[idx] ?? Array(n + 1).fill(0);
    return {
      t: pt.t,
      groundAcc: pt.acc,
      displacementsNoTmd: noTmdRow,
      displacementsWithTmd: withTmdRow.slice(0, n),
      tmdDisplacement: withTmdRow[n] ?? 0,
    };
  });
}

export function optimizeTMD(
  params: BuildingParams,
  omega1: number,
  record: { t: number; acc: number }[]
): OptimizationResult {
  const totalMass = params.floors * params.floorMass;
  const { M, K, C } = buildSystemMatrices(params);
  const n = params.floors;
  const mBase = Array.from({ length: n }, (_, i) => get2D(M, i, i));
  const noTmdHist = rk4Integrate(mBase, K, C, record);
  const peakWithoutTmd = Math.max(
    ...noTmdHist.map((d) => Math.abs(d[n - 1] ?? 0)),
    1e-9
  );

  const evaluatePeak = (mu: number, gamma: number) => {
    const md = mu * totalMass;
    const wd = gamma * omega1;
    const kd = md * wd * wd;
    const zetaOpt = Math.sqrt((3 * mu) / (8 * (1 + mu)));
    const cd = 2 * zetaOpt * md * wd;

    const mExt = [...mBase, md];
    const kExt: number[][] = Array.from({ length: n + 1 }, (_, i) =>
      Array.from({ length: n + 1 }, (_, j) => (i < n && j < n ? get2D(K, i, j) : 0))
    );
    set2D(kExt, n - 1, n - 1, get2D(kExt, n - 1, n - 1) + kd);
    set2D(kExt, n, n, get2D(kExt, n, n) + kd);
    set2D(kExt, n - 1, n, get2D(kExt, n - 1, n) - kd);
    set2D(kExt, n, n - 1, get2D(kExt, n, n - 1) - kd);

    const cExt: number[][] = Array.from({ length: n + 1 }, (_, i) =>
      Array.from({ length: n + 1 }, (_, j) => (i < n && j < n ? get2D(C, i, j) : 0))
    );
    set2D(cExt, n - 1, n - 1, get2D(cExt, n - 1, n - 1) + cd);
    set2D(cExt, n, n, get2D(cExt, n, n) + cd);
    set2D(cExt, n - 1, n, get2D(cExt, n - 1, n) - cd);
    set2D(cExt, n, n - 1, get2D(cExt, n, n - 1) - cd);

    const hist = rk4Integrate(mExt, kExt, cExt, record);
    const peak = Math.max(...hist.map((d) => Math.abs(d[n - 1] ?? 0)));
    return { peak, md, kd, cd };
  };

  const history: OptimizationIteration[] = [];
  let iterCount = 0;

  const goldenSearch = (
    low: number,
    high: number,
    fn: (val: number) => number,
    maxIter: number
  ) => {
    const phi = (Math.sqrt(5) - 1) / 2;
    let a = low;
    let b = high;
    let c = b - phi * (b - a);
    let d = a + phi * (b - a);
    let fc = fn(c);
    let fd = fn(d);

    for (let i = 0; i < maxIter; i++) {
      if (fc < fd) {
        b = d;
        d = c;
        fd = fc;
        c = b - phi * (b - a);
        fc = fn(c);
      } else {
        a = c;
        c = d;
        fc = fd;
        d = a + phi * (b - a);
        fd = fn(d);
      }
    }
    return 0.5 * (a + b);
  };

  let bestMu = 0.05;
  let bestGamma = 0.95;

  bestGamma = goldenSearch(0.65, 1.25, (g) => {
    const res = evaluatePeak(bestMu, g);
    iterCount++;
    history.push({
      iter: iterCount,
      massRatio: bestMu,
      tuningRatio: g,
      md: res.md,
      kd: res.kd,
      peakDisplacement: res.peak,
    });
    return res.peak;
  }, 10);

  bestMu = goldenSearch(0.015, 0.1, (m) => {
    const res = evaluatePeak(m, bestGamma);
    iterCount++;
    history.push({
      iter: iterCount,
      massRatio: m,
      tuningRatio: bestGamma,
      md: res.md,
      kd: res.kd,
      peakDisplacement: res.peak,
    });
    return res.peak;
  }, 10);

  bestGamma = goldenSearch(
    Math.max(0.55, bestGamma - 0.12),
    Math.min(1.35, bestGamma + 0.12),
    (g) => {
      const res = evaluatePeak(bestMu, g);
      iterCount++;
      history.push({
        iter: iterCount,
        massRatio: bestMu,
        tuningRatio: g,
        md: res.md,
        kd: res.kd,
        peakDisplacement: res.peak,
      });
      return res.peak;
    },
    8
  );

  const finalEval = evaluatePeak(bestMu, bestGamma);
  const reductionPercent =
    ((peakWithoutTmd - finalEval.peak) / peakWithoutTmd) * 100;

  return {
    optimalMd: finalEval.md,
    optimalKd: finalEval.kd,
    optimalCd: finalEval.cd,
    massRatio: bestMu,
    tuningRatio: bestGamma,
    peakWithoutTmd,
    peakWithTmd: finalEval.peak,
    reductionPercent,
    history,
  };
}
