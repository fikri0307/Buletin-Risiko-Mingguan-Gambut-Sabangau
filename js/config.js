/**
 * Konfigurasi terpusat untuk seluruh parameter, rentang pembersihan,
 * imputasi, evaluasi, proyeksi, dan aturan klasifikasi risiko.
 */

export const CONFIG = {
  // Informasi umum dataset dan buletin
  dataset: {
    csvPath: 'data/sabangau_sample.csv',
    expectedDays: 192,
    editionDays: 7,
    location: 'Sabangau, Kalimantan Tengah',
    disclaimer: 'Aplikasi ini bukan alat peringatan resmi.'
  },

  // Parameter pembersihan data CSV (W1)
  cleaning: {
    // Skala curah hujan: 1 berarti satu digit bulat (contoh: 5,944055944)
    RAIN_SCALE: 1,
    // Rentang wajar magnitudo muka air (cm), nilai akhir bertanda negatif (-115 s.d. -40 cm)
    waterTableMinCm: 40,
    waterTableMaxCm: 115,
    // Rentang wajar kelembapan tanah (%)
    soilMoistureMinPct: 10,
    soilMoistureMaxPct: 70,
    // Rentang wajar suhu udara (derajat C) untuk pemeriksaan kewajaran
    temperatureMinC: 15,
    temperatureMaxC: 45,
    // Ambang selisih muka air antar hari berurutan untuk peringatan kualitas (cm)
    waterTableDailyJumpWarnCm: 10
  },

  // Parameter imputasi (W2)
  imputation: {
    // Jumlah titik teramati terdekat di tiap sisi untuk rata-rata bergerak
    movingAverageWindowEachSide: 3
  },

  // Parameter evaluasi metode imputasi (W3)
  evaluation: {
    hideRatio: 0.10,
    rounds: 50,
    randomSeed: 42
  },

  // Parameter proyeksi muka air (W4)
  forecast: {
    horizonSteps: 4,
    regressionWindowDays: 7
  },

  // Aturan klasifikasi risiko (W5)
  risk: {
    // Ambang kelas dasar berdasarkan muka air (cm)
    waterTableThresholdsCm: {
      lowMin: -40,      // Rendah: >= -40
      moderateMin: -60, // Sedang: -60 <= wt < -40
      highMin: -80      // Tinggi: -80 <= wt < -60; Ekstrem: < -80
    },
    // Faktor pemodifikasi kelas
    dryMoistureThresholdPct: 48,
    dryNoRainConsecutiveDays: 3,
    wetRainConsecutiveDays: 2,
    // Daftar kelas berurutan dari terendah ke tertinggi
    levels: ['Rendah', 'Sedang', 'Tinggi', 'Ekstrem'],
    // Rekomendasi tindakan per kelas (satu kalimat per kelas)
    recommendations: {
      Rendah: 'Pemantauan rutin.',
      Sedang: 'Pantau harian dan periksa kesiapan peralatan pemadam.',
      Tinggi: 'Siagakan patroli dan pembasahan lahan, perketat larangan membakar.',
      Ekstrem: 'Status siaga penuh, patroli intensif, pembasahan mendesak, koordinasi dengan BPBD/instansi pemadam.'
    }
  }
};
