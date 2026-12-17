/**
 * Modul klasifikasi risiko kebakaran gambut (Tahap 3).
 * Fungsi murni: tidak mengakses DOM sama sekali.
 * Seluruh ambang dan teks rekomendasi diambil dari config.js.
 */

import { CONFIG } from './config.js';

/**
 * Memformat angka memakai koma desimal (gaya Indonesia) untuk teks dasar perhitungan.
 */
function formatIdNumber(num, decimals = 2) {
  return num.toFixed(decimals).replace('.', ',');
}

/**
 * Tahap 1 klasifikasi: menentukan indeks kelas dasar (0..3) dari muka air tanah (cm).
 */
export function getBaseRiskIndex(waterTableCm, riskConfig = CONFIG.risk) {
  const { lowMin, moderateMin, highMin } = riskConfig.waterTableThresholdsCm;
  if (waterTableCm >= lowMin) return 0;      // Rendah: >= -40
  if (waterTableCm >= moderateMin) return 1; // Sedang: -60 s.d. < -40
  if (waterTableCm >= highMin) return 2;     // Tinggi: -80 s.d. < -60
  return 3;                                  // Ekstrem: < -80
}

/**
 * Mengembalikan nama kelas dasar muka air saja (dipakai untuk hari proyeksi).
 */
export function classifyWaterTableBaseOnly(waterTableCm, riskConfig = CONFIG.risk) {
  const idx = getBaseRiskIndex(waterTableCm, riskConfig);
  const level = riskConfig.levels[idx];
  return {
    levelIndex: idx,
    level,
    recommendation: riskConfig.recommendations[level]
  };
}

/**
 * Menghitung klasifikasi risiko harian untuk seluruh 192 hari (setelah imputasi).
 */
export function classifyDailyRisks(imputedRows, riskConfig = CONFIG.risk) {
  const levels = riskConfig.levels;
  const maxIndex = levels.length - 1;

  let noRainStreak = 0;
  let rainStreak = 0;

  return imputedRows.map((row) => {
    const hasRain = row.rainfall > 0;
    if (hasRain) {
      rainStreak += 1;
      noRainStreak = 0;
    } else {
      noRainStreak += 1;
      rainStreak = 0;
    }

    const baseIndex = getBaseRiskIndex(row.waterTable, riskConfig);
    const baseLevel = levels[baseIndex];

    const dryTrigger =
      row.soilMoisture < riskConfig.dryMoistureThresholdPct &&
      noRainStreak >= riskConfig.dryNoRainConsecutiveDays;
    const wetTrigger = rainStreak >= riskConfig.wetRainConsecutiveDays;

    let adjustment = 0;
    let adjustmentReason = 'tidak ada penyesuaian kelas';

    if (dryTrigger) {
      adjustment = 1;
      adjustmentReason =
        `naik 1 kelas karena kelembapan ${formatIdNumber(row.soilMoisture)} % ` +
        `(< ${riskConfig.dryMoistureThresholdPct} %) dan tanpa hujan ` +
        `${noRainStreak} hari berturut-turut (≥ ${riskConfig.dryNoRainConsecutiveDays} hari)`;
    } else if (wetTrigger) {
      adjustment = -1;
      adjustmentReason =
        `turun 1 kelas karena hujan (> 0) terjadi ${rainStreak} hari berturut-turut ` +
        `(≥ ${riskConfig.wetRainConsecutiveDays} hari)`;
    }

    const unclampedIndex = baseIndex + adjustment;
    const finalIndex = Math.max(0, Math.min(maxIndex, unclampedIndex));
    const finalLevel = levels[finalIndex];

    const clampedNote =
      unclampedIndex !== finalIndex
        ? ` (dijepit pada batas ${finalLevel})`
        : '';

    const basis =
      `Muka air ${formatIdNumber(row.waterTable)} cm (${formatIdNumber(row.waterTable / 100)} m) ` +
      `→ kelas dasar ${baseLevel}; ` +
      `kelembapan ${formatIdNumber(row.soilMoisture)} %, ` +
      `hujan ${hasRain ? 'ada (> 0)' : 'tidak ada (0)'}; ` +
      `${adjustmentReason}${clampedNote} → status akhir ${finalLevel}.`;

    return {
      day: row.day,
      waterTable: row.waterTable,
      soilMoisture: row.soilMoisture,
      rainfall: row.rainfall,
      temperature: row.temperature,
      hasRain,
      noRainStreak,
      rainStreak,
      baseIndex,
      baseLevel,
      adjustment,
      dryTrigger,
      wetTrigger,
      finalIndex,
      level: finalLevel,
      recommendation: riskConfig.recommendations[finalLevel],
      basis
    };
  });
}

/**
 * Menghitung sebaran jumlah hari per kelas risiko (kelas dasar vs kelas akhir).
 */
export function summarizeRiskDistribution(classifiedRows, riskConfig = CONFIG.risk) {
  const countsFinal = {};
  const countsBase = {};

  for (const level of riskConfig.levels) {
    countsFinal[level] = 0;
    countsBase[level] = 0;
  }

  let dryTriggerCount = 0;
  let wetTriggerCount = 0;
  let moistureBelowThresholdCount = 0;

  for (const row of classifiedRows) {
    countsFinal[row.level] += 1;
    countsBase[row.baseLevel] += 1;
    if (row.dryTrigger) dryTriggerCount += 1;
    if (row.wetTrigger) wetTriggerCount += 1;
    if (row.soilMoisture < riskConfig.dryMoistureThresholdPct) {
      moistureBelowThresholdCount += 1;
    }
  }

  return {
    totalDays: classifiedRows.length,
    countsFinal,
    countsBase,
    dryTriggerCount,
    wetTriggerCount,
    moistureBelowThresholdCount
  };
}
