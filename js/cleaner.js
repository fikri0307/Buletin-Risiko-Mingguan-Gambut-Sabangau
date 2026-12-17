/**
 * Modul pembersih CSV (Tahap 1).
 * Fungsi murni: tidak mengakses DOM sama sekali.
 */

import { CONFIG } from './config.js';

/**
 * Memecah satu baris CSV dengan memperhatikan tanda kutip ganda.
 * Koma di dalam tanda kutip tidak dianggap sebagai pemisah kolom.
 */
export function parseCsvLine(line) {
  const cols = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      cols.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cols.push(current.trim());
  return cols;
}

/**
 * Membersihkan nilai suhu (koma dibaca sebagai titik desimal).
 */
export function parseTemperature(raw, cleaningConfig = CONFIG.cleaning) {
  if (!raw) {
    return { value: null, status: 'missing', reformatted: false };
  }

  const hasComma = raw.includes(',');
  const normalized = raw.replace(',', '.');
  const num = Number(normalized);

  if (!Number.isFinite(num)) {
    return { value: null, status: 'failed', reformatted: false, raw };
  }

  if (num < cleaningConfig.temperatureMinC || num > cleaningConfig.temperatureMaxC) {
    return { value: null, status: 'failed', reformatted: false, raw };
  }

  return { value: num, status: 'ok', reformatted: hasComma };
}

/**
 * Memulihkan angka rusak (muka air atau kelembapan) dengan menghapus koma,
 * lalu menempatkan titik desimal agar nilai masuk rentang wajar.
 */
export function recoverNumberInRange(raw, minMag, maxMag, keepSign) {
  if (!raw) {
    return { value: null, status: 'missing', reformatted: false };
  }

  const isNegative = raw.startsWith('-');
  const digits = raw.replace(/[^0-9]/g, '');

  if (!digits) {
    return { value: null, status: 'failed', reformatted: false, raw };
  }

  // Nilai 0 tetap 0
  if (/^0+$/.test(digits)) {
    return { value: 0, status: 'ok', reformatted: false };
  }

  const matches = [];
  for (let k = 1; k <= digits.length; k += 1) {
    const candidateStr = k === digits.length
      ? digits
      : `${digits.slice(0, k)}.${digits.slice(k)}`;
    const candidate = Number(candidateStr);
    if (candidate >= minMag && candidate <= maxMag) {
      matches.push(candidate);
    }
  }

  if (matches.length !== 1) {
    return {
      value: null,
      status: matches.length === 0 ? 'failed' : 'ambiguous',
      reformatted: false,
      raw,
      matches
    };
  }

  const finalValue = keepSign && isNegative ? -matches[0] : matches[0];
  // Anggap diformat ulang bila string asli bukan representasi angka standar dari nilai akhir
  const reformatted = raw !== String(finalValue);

  return { value: finalValue, status: 'ok', reformatted };
}

/**
 * Memulihkan curah hujan menggunakan aturan satu digit bulat dikali RAIN_SCALE.
 * Nilai 0 tetap 0. Sel kosong tetap null (hilang).
 */
export function parseRainfall(raw, rainScale = CONFIG.cleaning.RAIN_SCALE) {
  if (!raw) {
    return { value: null, status: 'missing', reformatted: false, estimated: false };
  }

  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) {
    return { value: null, status: 'failed', reformatted: false, estimated: false, raw };
  }

  if (/^0+$/.test(digits)) {
    return { value: 0, status: 'ok', reformatted: false, estimated: false };
  }

  const baseStr = digits.length === 1 ? digits : `${digits[0]}.${digits.slice(1)}`;
  const value = Number(baseStr) * rainScale;

  if (!Number.isFinite(value)) {
    return { value: null, status: 'failed', reformatted: false, estimated: false, raw };
  }

  // Setiap nilai hujan > 0 memakai aturan perkiraan 1 digit bulat (skala belum dipastikan)
  return {
    value,
    status: 'ok',
    reformatted: raw !== String(value),
    estimated: true
  };
}

/**
 * Membersihkan seluruh isi berkas CSV mentah menjadi 192 baris data harian terstruktur
 * beserta statistik pembersihan dan peringatan kualitas.
 */
export function cleanCsvText(csvText, config = CONFIG) {
  const cleaning = config.cleaning;
  const lines = csvText.split(/\r?\n/);

  const rows = [];
  let blankRowsRemoved = 0;
  let reformattedCount = 0;
  let estimatedCount = 0;

  const missingOriginal = {
    temperature: 0,
    waterTable: 0,
    soilMoisture: 0,
    rainfall: 0
  };
  const failedValues = [];
  const qualityWarnings = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) {
      blankRowsRemoved += 1;
      continue;
    }

    const cols = parseCsvLine(line);

    // Lewati baris header
    if (i === 0 && cols[0].toLowerCase() === 'day-') {
      continue;
    }

    // Lewati baris kosong seperti ",,,,"
    if (cols.every((c) => c === '')) {
      blankRowsRemoved += 1;
      continue;
    }

    const day = Number(cols[0]);
    if (!Number.isInteger(day) || day <= 0) {
      failedValues.push({ lineNumber: i + 1, day: cols[0], column: 'day-', raw: cols[0], reason: 'Nomor hari tidak valid' });
      continue;
    }

    const tempRes = parseTemperature(cols[1] || '', cleaning);
    const wtRes = recoverNumberInRange(cols[2] || '', cleaning.waterTableMinCm, cleaning.waterTableMaxCm, true);
    const smRes = recoverNumberInRange(cols[3] || '', cleaning.soilMoistureMinPct, cleaning.soilMoistureMaxPct, false);
    const rainRes = parseRainfall(cols[4] || '', cleaning.RAIN_SCALE);

    // Catat statistik nilai hilang asli
    if (tempRes.status === 'missing') missingOriginal.temperature += 1;
    if (wtRes.status === 'missing') missingOriginal.waterTable += 1;
    if (smRes.status === 'missing') missingOriginal.soilMoisture += 1;
    if (rainRes.status === 'missing') missingOriginal.rainfall += 1;

    // Catat angka yang diformat ulang dan yang dipulihkan dengan perkiraan
    for (const res of [tempRes, wtRes, smRes, rainRes]) {
      if (res.reformatted) reformattedCount += 1;
      if (res.estimated) estimatedCount += 1;
    }

    // Catat nilai gagal/ambigu tanpa membuangnya diam-diam
    const checks = [
      { col: 'Temperature', raw: cols[1] || '', res: tempRes },
      { col: 'Water Table', raw: cols[2] || '', res: wtRes },
      { col: 'Soil Moisture', raw: cols[3] || '', res: smRes },
      { col: 'Rainfall', raw: cols[4] || '', res: rainRes }
    ];
    for (const item of checks) {
      if (item.res.status === 'failed' || item.res.status === 'ambiguous') {
        failedValues.push({
          lineNumber: i + 1,
          day,
          column: item.col,
          raw: item.raw,
          reason: item.res.status
        });
      }
    }

    rows.push({
      day,
      temperature: tempRes.value,
      waterTable: wtRes.value,
      soilMoisture: smRes.value,
      rainfall: rainRes.value
    });
  }

  // Validasi selisih muka air antar hari berurutan > 10 cm
  for (let i = 1; i < rows.length; i += 1) {
    const prev = rows[i - 1];
    const curr = rows[i];
    if (prev.waterTable !== null && curr.waterTable !== null) {
      const diff = curr.waterTable - prev.waterTable;
      if (Math.abs(diff) > cleaning.waterTableDailyJumpWarnCm) {
        qualityWarnings.push({
          type: 'water_table_jump',
          fromDay: prev.day,
          toDay: curr.day,
          fromValueCm: prev.waterTable,
          toValueCm: curr.waterTable,
          diffCm: diff,
          message: `Lonjakan muka air dari hari ${prev.day} (${prev.waterTable.toFixed(2)} cm) ke hari ${curr.day} (${curr.waterTable.toFixed(2)} cm) sebesar ${diff.toFixed(2)} cm (> ${cleaning.waterTableDailyJumpWarnCm} cm).`
        });
      }
    }
  }

  return {
    rows,
    stats: {
      totalDayRows: rows.length,
      blankRowsRemoved,
      reformattedCount,
      estimatedCount,
      failedCount: failedValues.length,
      missingOriginal
    },
    failedValues,
    qualityWarnings
  };
}
