/**
 * Modul evaluasi metode imputasi (Tahap 2).
 * Fungsi murni: tidak mengakses DOM sama sekali.
 * Menyembunyikan ±10 % titik teramati bagian dalam selama 50 putaran berbenih tetap.
 */

import { CONFIG } from './config.js';
import {
  IMPUTATION_METHODS,
  IMPUTATION_LABELS,
  imputeSeries
} from './imputation.js';

export const EVALUATED_VARIABLES = [
  { key: 'waterTable', label: 'Muka Air Tanah (cm)', coreRisk: true },
  { key: 'soilMoisture', label: 'Kelembapan Tanah (%)', coreRisk: false },
  { key: 'temperature', label: 'Suhu Udara (°C)', coreRisk: false },
  { key: 'rainfall', label: 'Curah Hujan (skala belum pasti)', coreRisk: false }
];

/**
 * Generator bilangan acak deterministik (Mulberry32) berbenih tetap.
 */
export function createSeededRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Memilih secara acak k indeks dari array menggunakan Fisher-Yates sebagian.
 */
function pickRandomSubset(indices, count, rng) {
  const pool = indices.slice();
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, count);
}

/**
 * Menghitung RMSE dan MAPE pada daftar indeks uji yang disembunyikan.
 * Jika includeMape bernilai false (misalnya ada nilai 0), MAPE bernilai null.
 */
function computeMetrics(actualSeries, predictedSeries, testIndices, includeMape) {
  let sqErrorSum = 0;
  let absPctSum = 0;

  for (let i = 0; i < testIndices.length; i += 1) {
    const idx = testIndices[i];
    const actual = actualSeries[idx];
    const pred = predictedSeries[idx];
    const err = pred - actual;
    sqErrorSum += err * err;

    if (includeMape && actual !== 0) {
      absPctSum += Math.abs(err / actual) * 100;
    }
  }

  const rmse = Math.sqrt(sqErrorSum / testIndices.length);
  const mape = includeMape ? absPctSum / testIndices.length : null;
  return { rmse, mape };
}

/**
 * Mengevaluasi ketiga metode imputasi untuk seluruh variabel dan menentukan metode terbaik.
 */
export function evaluateImputationMethods(rows, config = CONFIG) {
  const { hideRatio, rounds, randomSeed } = config.evaluation;
  const rng = createSeededRng(randomSeed);

  const byVariable = {};

  for (const variable of EVALUATED_VARIABLES) {
    const series = rows.map((r) => r[variable.key]);

    // Kumpulkan indeks teramati dan buang titik pertama & terakhir
    const observedIndices = [];
    let hasZeroObserved = false;
    for (let i = 0; i < series.length; i += 1) {
      if (series[i] !== null && Number.isFinite(series[i])) {
        observedIndices.push(i);
        if (series[i] === 0) {
          hasZeroObserved = true;
        }
      }
    }

    const innerObserved = observedIndices.slice(1, -1);
    const hideCount = Math.max(1, Math.round(innerObserved.length * hideRatio));
    const includeMape = !hasZeroObserved;

    const sums = {};
    for (const method of IMPUTATION_METHODS) {
      sums[method] = { rmse: 0, mape: 0 };
    }

    for (let round = 0; round < rounds; round += 1) {
      const hiddenIndices = pickRandomSubset(innerObserved, hideCount, rng);
      const maskedSeries = series.slice();
      for (let i = 0; i < hiddenIndices.length; i += 1) {
        maskedSeries[hiddenIndices[i]] = null;
      }

      for (const method of IMPUTATION_METHODS) {
        const { values } = imputeSeries(maskedSeries, method, config);
        const { rmse, mape } = computeMetrics(series, values, hiddenIndices, includeMape);
        sums[method].rmse += rmse;
        if (includeMape && mape !== null) {
          sums[method].mape += mape;
        }
      }
    }

    const methodsResult = {};
    for (const method of IMPUTATION_METHODS) {
      methodsResult[method] = {
        method,
        label: IMPUTATION_LABELS[method],
        rmse: sums[method].rmse / rounds,
        mape: includeMape ? sums[method].mape / rounds : null
      };
    }

    byVariable[variable.key] = {
      key: variable.key,
      label: variable.label,
      coreRisk: variable.coreRisk,
      innerObservedCount: innerObserved.length,
      hiddenPerRound: hideCount,
      includeMape,
      mapeNote: includeMape
        ? null
        : 'MAPE tidak dihitung karena variabel memiliki banyak nilai nol (curah hujan).',
      methods: methodsResult
    };
  }

  // Peringkat metode terbaik berdasarkan RMSE terendah pada muka air tanah (independen terhadap skala hujan)
  const wtMethods = byVariable.waterTable.methods;
  const ranking = IMPUTATION_METHODS.slice().sort(
    (a, b) => wtMethods[a].rmse - wtMethods[b].rmse
  );
  const bestMethod = ranking[0];
  const bestLabel = IMPUTATION_LABELS[bestMethod];

  const comparisonText = ranking
    .map((m) => `${IMPUTATION_LABELS[m]} (${wtMethods[m].rmse.toFixed(4)} cm)`)
    .join(' < ');

  const bestReason =
    `Metode terbaik otomatis adalah ${bestLabel} karena menghasilkan RMSE rata-rata terendah ` +
    `pada muka air tanah (variabel inti penentu risiko): ${comparisonText}. ` +
    `Pemilihan ini tidak bergantung pada skala curah hujan.`;

  return {
    rounds,
    hideRatio,
    randomSeed,
    byVariable,
    ranking,
    bestMethod,
    bestLabel,
    bestReason
  };
}
