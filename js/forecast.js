/**
 * Modul proyeksi muka air jangka pendek (Tahap 3).
 * Fungsi murni: tidak mengakses DOM sama sekali.
 * Menggunakan regresi linier dari 7 titik terakhir sampai akhir edisi untuk h = 4 langkah ke depan.
 */

import { CONFIG } from './config.js';
import { classifyWaterTableBaseOnly } from './risk.js';

/**
 * Menghitung kemiringan (slope) dan intersep regresi linier sederhana y = a + b*x.
 */
export function fitLinearRegression(points) {
  const n = points.length;
  if (n === 0) {
    return { slope: 0, intercept: 0 };
  }

  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i += 1) {
    sumX += points[i].x;
    sumY += points[i].y;
  }

  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = points[i].x - meanX;
    num += dx * (points[i].y - meanY);
    den += dx * dx;
  }

  const slope = den === 0 ? 0 : num / den;
  const intercept = meanY - slope * meanX;
  return { slope, intercept };
}

/**
 * Menghitung proyeksi muka air h langkah dari 7 hari terakhir hingga hari akhir edisi.
 * Boleh melintasi batas edisi sebelumnya (misal edisi 28 hari 190-192 memakai hari 186-192).
 */
export function forecastWaterTableForEndDay(imputedRows, endDay, config = CONFIG) {
  const windowSize = config.forecast.regressionWindowDays;
  const horizon = config.forecast.horizonSteps;

  const endIdx = imputedRows.findIndex((r) => r.day === endDay);
  if (endIdx === -1) {
    throw new Error(`Hari akhir edisi tidak ditemukan: ${endDay}`);
  }

  const startIdx = Math.max(0, endIdx - windowSize + 1);
  const windowRows = imputedRows.slice(startIdx, endIdx + 1);

  const points = windowRows.map((r) => ({ x: r.day, y: r.waterTable }));
  const { slope, intercept } = fitLinearRegression(points);

  const steps = [];
  for (let s = 1; s <= horizon; s += 1) {
    const targetDay = endDay + s;
    const predictedWaterTableCm = intercept + slope * targetDay;
    const baseRisk = classifyWaterTableBaseOnly(predictedWaterTableCm, config.risk);

    steps.push({
      step: s,
      day: targetDay,
      waterTableCm: predictedWaterTableCm,
      waterTableM: predictedWaterTableCm / 100,
      riskLevel: baseRisk.level,
      riskLevelIndex: baseRisk.levelIndex
    });
  }

  return {
    windowStartDay: windowRows[0].day,
    windowEndDay: endDay,
    windowLength: windowRows.length,
    slopeCmPerDay: slope,
    intercept,
    steps,
    riskNote:
      'Kelas risiko hari proyeksi hanya memakai kelas dasar muka air (tahap 1), ' +
      'karena kelembapan dan curah hujan tidak diproyeksikan.'
  };
}
