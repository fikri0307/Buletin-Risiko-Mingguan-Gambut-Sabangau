/**
 * Modul imputasi data hilang (Tahap 2).
 * Fungsi murni: tidak mengakses DOM sama sekali.
 * Menyediakan tiga metode: interpolasi linier, rata-rata bergerak, dan spline kubik alami.
 */

import { CONFIG } from './config.js';

export const IMPUTATION_METHODS = ['linear', 'movingAverage', 'spline'];

export const IMPUTATION_LABELS = {
  linear: 'Linier',
  movingAverage: 'Rata-rata bergerak',
  spline: 'Spline kubik alami'
};

/**
 * Mengumpulkan indeks titik yang memiliki nilai asli (bukan null).
 */
function getObservedIndices(series) {
  const indices = [];
  for (let i = 0; i < series.length; i += 1) {
    if (series[i] !== null && Number.isFinite(series[i])) {
      indices.push(i);
    }
  }
  return indices;
}

/**
 * Metode 1: Interpolasi linier di antara titik teramati terdekat di kiri dan kanan.
 */
export function imputeLinear(series) {
  const values = series.slice();
  const imputedMask = series.map((v) => v === null);
  const obs = getObservedIndices(series);

  if (obs.length === 0) {
    return { values, imputedMask };
  }

  for (let i = 0; i < series.length; i += 1) {
    if (series[i] !== null) continue;

    let left = -1;
    let right = -1;
    for (let k = 0; k < obs.length; k += 1) {
      if (obs[k] < i) {
        left = obs[k];
      } else if (obs[k] > i) {
        right = obs[k];
        break;
      }
    }

    if (left !== -1 && right !== -1) {
      const ratio = (i - left) / (right - left);
      values[i] = series[left] + ratio * (series[right] - series[left]);
    } else if (right !== -1) {
      values[i] = series[right];
    } else if (left !== -1) {
      values[i] = series[left];
    }
  }

  return { values, imputedMask };
}

/**
 * Metode 2: Rata-rata bergerak dari maksimal N titik teramati terdekat di tiap sisi.
 * Hanya memakai nilai asli (bukan hasil imputasi).
 */
export function imputeMovingAverage(
  series,
  windowEachSide = CONFIG.imputation.movingAverageWindowEachSide
) {
  const values = series.slice();
  const imputedMask = series.map((v) => v === null);
  const obs = getObservedIndices(series);

  if (obs.length === 0) {
    return { values, imputedMask };
  }

  for (let i = 0; i < series.length; i += 1) {
    if (series[i] !== null) continue;

    const leftNeighbors = [];
    const rightNeighbors = [];

    for (let k = obs.length - 1; k >= 0 && leftNeighbors.length < windowEachSide; k -= 1) {
      if (obs[k] < i) {
        leftNeighbors.push(series[obs[k]]);
      }
    }

    for (let k = 0; k < obs.length && rightNeighbors.length < windowEachSide; k += 1) {
      if (obs[k] > i) {
        rightNeighbors.push(series[obs[k]]);
      }
    }

    const combined = leftNeighbors.concat(rightNeighbors);
    const sum = combined.reduce((acc, v) => acc + v, 0);
    values[i] = sum / combined.length;
  }

  return { values, imputedMask };
}

/**
 * Menyelesaikan sistem persamaan tridiagonal A*x = d dengan algoritma Thomas.
 * Dipakai untuk menghitung koefisien turunan kedua spline kubik alami.
 */
function solveTridiagonal(lower, diag, upper, rhs) {
  const n = diag.length;
  const cPrime = new Array(n).fill(0);
  const dPrime = new Array(n).fill(0);
  const x = new Array(n).fill(0);

  cPrime[0] = upper[0] / diag[0];
  dPrime[0] = rhs[0] / diag[0];

  for (let i = 1; i < n; i += 1) {
    const denom = diag[i] - lower[i] * cPrime[i - 1];
    cPrime[i] = i < n - 1 ? upper[i] / denom : 0;
    dPrime[i] = (rhs[i] - lower[i] * dPrime[i - 1]) / denom;
  }

  x[n - 1] = dPrime[n - 1];
  for (let i = n - 2; i >= 0; i -= 1) {
    x[i] = dPrime[i] - cPrime[i] * x[i + 1];
  }

  return x;
}

/**
 * Metode 3: Spline kubik alami melalui seluruh titik teramati.
 */
export function imputeNaturalCubicSpline(series) {
  const obs = getObservedIndices(series);
  // Jika titik teramati kurang dari 3, spline setara dengan interpolasi linier
  if (obs.length < 3) {
    return imputeLinear(series);
  }

  const values = series.slice();
  const imputedMask = series.map((v) => v === null);

  const m = obs.length;
  const n = m - 1; // jumlah segmen
  const x = obs;
  const y = obs.map((idx) => series[idx]);

  const h = new Array(n);
  for (let k = 0; k < n; k += 1) {
    h[k] = x[k + 1] - x[k];
  }

  // Bangun sistem tridiagonal untuk koefisien c[1..n-1] (batas alami: c[0] = c[n] = 0)
  const interiorCount = n - 1;
  const lower = new Array(interiorCount).fill(0);
  const diag = new Array(interiorCount).fill(0);
  const upper = new Array(interiorCount).fill(0);
  const rhs = new Array(interiorCount).fill(0);

  for (let j = 0; j < interiorCount; j += 1) {
    const k = j + 1;
    lower[j] = j > 0 ? h[k - 1] : 0;
    diag[j] = 2 * (h[k - 1] + h[k]);
    upper[j] = j < interiorCount - 1 ? h[k] : 0;
    rhs[j] = 3 * ((y[k + 1] - y[k]) / h[k] - (y[k] - y[k - 1]) / h[k - 1]);
  }

  const interiorC = solveTridiagonal(lower, diag, upper, rhs);
  const c = [0, ...interiorC, 0];

  const b = new Array(n);
  const d = new Array(n);
  for (let k = 0; k < n; k += 1) {
    b[k] = (y[k + 1] - y[k]) / h[k] - (h[k] * (2 * c[k] + c[k + 1])) / 3;
    d[k] = (c[k + 1] - c[k]) / (3 * h[k]);
  }

  // Evaluasi polinomial kubik pada setiap indeks yang hilang
  for (let i = 0; i < series.length; i += 1) {
    if (series[i] !== null) continue;

    if (i < x[0]) {
      values[i] = y[0];
      continue;
    }
    if (i > x[n]) {
      values[i] = y[n];
      continue;
    }

    // Cari segmen k sehingga x[k] <= i <= x[k + 1]
    let k = 0;
    while (k < n - 1 && i > x[k + 1]) {
      k += 1;
    }

    const dx = i - x[k];
    values[i] = y[k] + b[k] * dx + c[k] * dx * dx + d[k] * dx * dx * dx;
  }

  return { values, imputedMask };
}

/**
 * Menjalankan salah satu metode imputasi pada satu deret angka.
 */
export function imputeSeries(series, method, config = CONFIG) {
  if (method === 'linear') {
    return imputeLinear(series);
  }
  if (method === 'movingAverage') {
    return imputeMovingAverage(series, config.imputation.movingAverageWindowEachSide);
  }
  if (method === 'spline') {
    return imputeNaturalCubicSpline(series);
  }
  throw new Error(`Metode imputasi tidak dikenal: ${method}`);
}

/**
 * Melakukan imputasi pada keempat variabel dataset harian sekaligus.
 * Mengembalikan baris data lengkap dan penanda titik hasil imputasi.
 */
export function imputeDataset(rows, method, config = CONFIG) {
  const keys = ['temperature', 'waterTable', 'soilMoisture', 'rainfall'];
  const perVar = {};

  for (const key of keys) {
    const rawSeries = rows.map((r) => r[key]);
    perVar[key] = imputeSeries(rawSeries, method, config);
  }

  const imputedRows = rows.map((row, idx) => ({
    day: row.day,
    temperature: perVar.temperature.values[idx],
    waterTable: perVar.waterTable.values[idx],
    soilMoisture: perVar.soilMoisture.values[idx],
    rainfall: perVar.rainfall.values[idx],
    imputed: {
      temperature: perVar.temperature.imputedMask[idx],
      waterTable: perVar.waterTable.imputedMask[idx],
      soilMoisture: perVar.soilMoisture.imputedMask[idx],
      rainfall: perVar.rainfall.imputedMask[idx]
    }
  }));

  return {
    method,
    methodLabel: IMPUTATION_LABELS[method] || method,
    rows: imputedRows
  };
}
