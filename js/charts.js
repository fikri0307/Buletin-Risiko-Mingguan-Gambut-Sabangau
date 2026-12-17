/**
 * Modul penggambaran grafik menggunakan Chart.js 4.4.1 lokal (vendor/chart.umd.min.js).
 * Semua grafik memiliki judul, label sumbu bersatuan, legenda, dan membedakan titik imputasi
 * (warna dan bentuk penanda berbeda) dari data asli.
 */

const activeCharts = new Map();

/**
 * Menghancurkan instance Chart lama pada kanvas tertentu sebelum menggambar ulang.
 */
function destroyChartIfExists(canvasId) {
  const existing = activeCharts.get(canvasId);
  if (existing) {
    existing.destroy();
    activeCharts.delete(canvasId);
  }
}

/**
 * Menghancurkan seluruh grafik aktif saat berpindah halaman.
 */
export function destroyAllCharts() {
  for (const chart of activeCharts.values()) {
    chart.destroy();
  }
  activeCharts.clear();
}

/**
 * Grafik tren muka air tanah 192 hari untuk halaman Beranda.
 */
export function renderHomeTrendChart(canvas, imputedRows) {
  if (!canvas || !window.Chart) return null;
  destroyChartIfExists(canvas.id);

  const labels = imputedRows.map((r) => `H${r.day}`);
  const lineData = imputedRows.map((r) => Number((r.waterTable / 100).toFixed(3)));
  const observedPoints = imputedRows.map((r) =>
    r.imputed.waterTable ? null : Number((r.waterTable / 100).toFixed(3))
  );
  const imputedPoints = imputedRows.map((r) =>
    r.imputed.waterTable ? Number((r.waterTable / 100).toFixed(3)) : null
  );
  const thresholdLine = imputedRows.map(() => -0.4);

  const chart = new window.Chart(canvas.getContext('2d'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Muka air tanah (m)',
          data: lineData,
          borderColor: '#1d4ed8',
          backgroundColor: 'rgba(29, 78, 216, 0.08)',
          borderWidth: 2,
          pointRadius: 0,
          tension: 0.15,
          fill: false
        },
        {
          label: 'Pengamatan asli',
          data: observedPoints,
          borderColor: '#1d4ed8',
          backgroundColor: '#1d4ed8',
          showLine: false,
          pointStyle: 'circle',
          pointRadius: 2.5,
          pointHoverRadius: 5
        },
        {
          label: 'Titik imputasi',
          data: imputedPoints,
          borderColor: '#c2410c',
          backgroundColor: '#f97316',
          showLine: false,
          pointStyle: 'triangle',
          pointRadius: 7,
          pointHoverRadius: 9
        },
        {
          label: 'Ambang −0,40 m (PP 57/2016)',
          data: thresholdLine,
          borderColor: '#dc2626',
          borderWidth: 1.5,
          borderDash: [6, 4],
          pointRadius: 0,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        title: {
          display: true,
          text: 'Tren Muka Air Tanah Gambut Sabangau (192 Hari)',
          font: { size: 14 }
        },
        legend: {
          display: true,
          position: 'bottom'
        }
      },
      scales: {
        x: {
          title: {
            display: true,
            text: 'Hari Pengamatan (Hari ke-1 s.d. Hari ke-192)'
          },
          ticks: {
            maxTicksLimit: 16
          }
        },
        y: {
          title: {
            display: true,
            text: 'Muka Air Tanah (m)'
          },
          suggestedMax: -0.35
        }
      }
    }
  });

  activeCharts.set(canvas.id, chart);
  return chart;
}

/**
 * Grafik muka air minggu edisi + ambang -0,40 m + proyeksi 4 langkah.
 */
export function renderBulletinWaterChart(canvas, edition) {
  if (!canvas || !window.Chart) return null;
  destroyChartIfExists(canvas.id);

  const obsCount = edition.days.length;
  const labels = [
    ...edition.days.map((d) => `Hari ${d.day}`),
    ...edition.forecast.steps.map((s) => `Proy. H${s.day}`)
  ];

  const observedSeries = edition.days.map((d) =>
    d.imputed.waterTable ? null : Number((d.waterTable / 100).toFixed(3))
  );
  const imputedSeries = edition.days.map((d) =>
    d.imputed.waterTable ? Number((d.waterTable / 100).toFixed(3)) : null
  );

  // Garis penghubung nilai aktual minggu ini
  const weeklyLine = [
    ...edition.days.map((d) => Number((d.waterTable / 100).toFixed(3))),
    ...edition.forecast.steps.map(() => null)
  ];

  // Garis proyeksi dimulai dari titik hari terakhir edisi agar tersambung
  const lastActualM = Number((edition.lastDay.waterTable / 100).toFixed(3));
  const forecastLine = [
    ...edition.days.map((_, idx) => (idx === obsCount - 1 ? lastActualM : null)),
    ...edition.forecast.steps.map((s) => Number(s.waterTableM.toFixed(3)))
  ];

  const thresholdLine = labels.map(() => -0.4);

  const chart = new window.Chart(canvas.getContext('2d'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Muka air edisi (m)',
          data: weeklyLine,
          borderColor: '#1d4ed8',
          borderWidth: 2,
          pointRadius: 0,
          tension: 0.1,
          fill: false
        },
        {
          label: 'Data asli',
          data: [...observedSeries, ...edition.forecast.steps.map(() => null)],
          borderColor: '#1d4ed8',
          backgroundColor: '#1d4ed8',
          showLine: false,
          pointStyle: 'circle',
          pointRadius: 5,
          pointHoverRadius: 7
        },
        {
          label: 'Titik imputasi',
          data: [...imputedSeries, ...edition.forecast.steps.map(() => null)],
          borderColor: '#c2410c',
          backgroundColor: '#f97316',
          showLine: false,
          pointStyle: 'triangle',
          pointRadius: 8,
          pointHoverRadius: 10
        },
        {
          label: 'Proyeksi 4 langkah (regresi 7 hari)',
          data: forecastLine,
          borderColor: '#7c3aed',
          backgroundColor: '#7c3aed',
          borderWidth: 2,
          borderDash: [4, 4],
          pointStyle: 'rectRot',
          pointRadius: 5,
          fill: false
        },
        {
          label: 'Ambang −0,40 m',
          data: thresholdLine,
          borderColor: '#dc2626',
          borderWidth: 1.5,
          borderDash: [6, 4],
          pointRadius: 0,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        title: {
          display: true,
          text: `Muka Air Tanah Edisi ke-${edition.editionNumber} (${edition.periodLabel}) & Proyeksi 4 Hari`,
          font: { size: 13 }
        },
        legend: {
          display: true,
          position: 'bottom'
        }
      },
      scales: {
        x: {
          title: {
            display: true,
            text: 'Hari Pengamatan dan Proyeksi'
          }
        },
        y: {
          title: {
            display: true,
            text: 'Muka Air Tanah (m)'
          },
          suggestedMax: -0.35
        }
      }
    }
  });

  activeCharts.set(canvas.id, chart);
  return chart;
}

/**
 * Grafik batang perbandingan RMSE tiga metode imputasi per variabel (Lampiran Metode).
 */
export function renderEvaluationRmseChart(canvas, evaluation) {
  if (!canvas || !window.Chart) return null;
  destroyChartIfExists(canvas.id);

  const vars = Object.values(evaluation.byVariable);
  const labels = vars.map((v) => v.label);

  const chart = new window.Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Linier',
          data: vars.map((v) => Number(v.methods.linear.rmse.toFixed(4))),
          backgroundColor: '#2563eb'
        },
        {
          label: 'Rata-rata bergerak',
          data: vars.map((v) => Number(v.methods.movingAverage.rmse.toFixed(4))),
          backgroundColor: '#d97706'
        },
        {
          label: 'Spline kubik alami',
          data: vars.map((v) => Number(v.methods.spline.rmse.toFixed(4))),
          backgroundColor: '#059669'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        title: {
          display: true,
          text: 'Perbandingan RMSE Rata-rata (50 Putaran Evaluasi)',
          font: { size: 14 }
        },
        legend: {
          display: true,
          position: 'bottom'
        }
      },
      scales: {
        x: {
          title: {
            display: true,
            text: 'Variabel (satuan masing-masing)'
          }
        },
        y: {
          beginAtZero: true,
          title: {
            display: true,
            text: 'RMSE (lebih kecil lebih baik, satuan variabel)'
          }
        }
      }
    }
  });

  activeCharts.set(canvas.id, chart);
  return chart;
}

/**
 * Mengubah sementara grafik Chart.js aktif menjadi gambar statis berukuran tetap
 * sebelum dialog cetak dibuka agar tidak terpotong atau kosong di pratinjau cetak.
 */
export function prepareChartsForPrint() {
  for (const [canvasId, chart] of activeCharts.entries()) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !canvas.parentElement) continue;

    // Hindari duplikasi jika snapshot sudah dibuat
    if (canvas.parentElement.querySelector('.print-chart-snapshot')) continue;

    // Atur ukuran tetap untuk cetak A4 (rasio lebar halaman A4 dikurangi margin)
    chart.resize(680, 220);
    chart.update('none');

    const img = document.createElement('img');
    img.className = 'print-chart-snapshot';
    img.src = chart.toBase64Image('image/png', 1.0);
    img.alt = 'Grafik siap cetak';

    canvas.style.display = 'none';
    canvas.parentElement.appendChild(img);
  }
}

/**
 * Mengembalikan kanvas Chart.js interaktif setelah proses cetak selesai.
 */
export function restoreChartsAfterPrint() {
  for (const [canvasId, chart] of activeCharts.entries()) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !canvas.parentElement) continue;

    const snapshot = canvas.parentElement.querySelector('.print-chart-snapshot');
    if (snapshot) {
      snapshot.remove();
    }

    canvas.style.display = '';
    chart.resize();
    chart.update('none');
  }
}
