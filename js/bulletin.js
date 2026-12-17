/**
 * Modul penyusun data dan tampilan HTML untuk Beranda, Buletin Mingguan, dan Lampiran Metode (Tahap 4).
 * Seluruh angka diformat menggunakan koma desimal (lokal Indonesia).
 */

import { CONFIG } from './config.js';
import { IMPUTATION_METHODS, IMPUTATION_LABELS } from './imputation.js';
import { forecastWaterTableForEndDay } from './forecast.js';

/**
 * Menghindari karakter khusus HTML agar aman saat menyusun markup.
 */
export function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Memformat angka desimal ke format Indonesia (koma desimal).
 */
export function formatId(num, decimals = 2) {
  if (num === null || num === undefined || !Number.isFinite(num)) {
    return '—';
  }
  return num.toFixed(decimals).replace('.', ',');
}

/**
 * Mengembalikan kelas CSS badge sesuai tingkat risiko.
 */
export function getRiskClassSlug(level) {
  const map = {
    Rendah: 'low',
    Sedang: 'moderate',
    Tinggi: 'high',
    Ekstrem: 'extreme'
  };
  return map[level] || 'low';
}

/**
 * Membuat elemen badge risiko (selalu memuat teks nama kelas).
 */
export function renderRiskBadge(level) {
  const slug = getRiskClassSlug(level);
  return `<span class="risk-badge risk-${slug}">${escapeHtml(level)}</span>`;
}

/**
 * Menyusun data lengkap seluruh 28 edisi buletin mingguan.
 */
export function buildAllEditions(classifiedRows, imputedRows, qualityWarnings, methodInfo, config = CONFIG) {
  const totalDays = classifiedRows.length;
  const editionDays = config.dataset.editionDays;
  const totalEditions = Math.ceil(totalDays / editionDays);
  const editions = [];

  for (let n = 1; n <= totalEditions; n += 1) {
    const startDay = editionDays * (n - 1) + 1;
    const endDay = Math.min(editionDays * n, totalDays);
    const isPartial = (endDay - startDay + 1) < editionDays;

    const days = [];
    for (let d = startDay; d <= endDay; d += 1) {
      const riskRow = classifiedRows[d - 1];
      const impRow = imputedRows[d - 1];
      days.push({
        ...riskRow,
        imputed: impRow.imputed
      });
    }

    // Kelas tertinggi pada minggu ini (jika seri, pilih hari dengan muka air paling dalam)
    let highestDay = days[0];
    for (let i = 1; i < days.length; i += 1) {
      const curr = days[i];
      if (
        curr.finalIndex > highestDay.finalIndex ||
        (curr.finalIndex === highestDay.finalIndex && curr.waterTable < highestDay.waterTable)
      ) {
        highestDay = curr;
      }
    }

    const lastDay = days[days.length - 1];

    // Ringkasan statistik minggu ini (muka air dalam meter)
    const wtMeters = days.map((d) => d.waterTable / 100);
    const avgWtM = wtMeters.reduce((a, b) => a + b, 0) / days.length;
    const minWtM = Math.min(...wtMeters);
    const maxWtM = Math.max(...wtMeters);
    const daysBelowMinus40 = days.filter((d) => d.waterTable < config.risk.waterTableThresholdsCm.lowMin).length;
    const totalRain = days.reduce((a, d) => a + d.rainfall, 0);
    const avgMoisture = days.reduce((a, d) => a + d.soilMoisture, 0) / days.length;
    const avgTemp = days.reduce((a, d) => a + d.temperature, 0) / days.length;

    // Hitung jumlah titik imputasi di edisi ini
    let imputedCellCount = 0;
    const imputedDetails = [];
    for (const d of days) {
      const vars = [];
      if (d.imputed.temperature) vars.push('Suhu');
      if (d.imputed.waterTable) vars.push('Muka air');
      if (d.imputed.soilMoisture) vars.push('Kelembapan');
      if (d.imputed.rainfall) vars.push('Hujan');
      if (vars.length > 0) {
        imputedCellCount += vars.length;
        imputedDetails.push(`Hari ${d.day} (${vars.join(', ')})`);
      }
    }

    // Peringatan kualitas pada edisi ini (lonjakan > 10 cm)
    const editionWarnings = qualityWarnings.filter(
      (w) => w.toDay >= startDay && w.toDay <= endDay
    );

    const forecast = forecastWaterTableForEndDay(imputedRows, endDay, config);

    editions.push({
      editionNumber: n,
      totalEditions,
      startDay,
      endDay,
      dayCount: days.length,
      isPartial,
      periodLabel: `Minggu ke-${n} (hari ${startDay}–${endDay})`,
      days,
      highestDay,
      lastDay,
      summary: {
        avgWtM,
        minWtM,
        maxWtM,
        daysBelowMinus40,
        totalRain,
        avgMoisture,
        avgTemp
      },
      forecast,
      quality: {
        imputedCellCount,
        imputedDetails,
        editionWarnings,
        methodLabel: methodInfo.effectiveLabel,
        selectedModeLabel: methodInfo.selectedLabel
      }
    });
  }

  return editions;
}

/**
 * Merender halaman Beranda: ringkasan 192 hari, wadah grafik tren, dan daftar 28 edisi.
 */
export function renderHomeView(state) {
  const { editions, classifiedRows, distribution, evaluation, methodInfo, cleaningStats } = state;

  const wtMeters = classifiedRows.map((r) => r.waterTable / 100);
  const avgWtM = wtMeters.reduce((a, b) => a + b, 0) / wtMeters.length;
  const minWtM = Math.min(...wtMeters);
  const maxWtM = Math.max(...wtMeters);
  const daysBelow40 = classifiedRows.filter((r) => r.waterTable < -40).length;

  const editionCards = editions
    .map((ed) => {
      const partialTag = ed.isPartial ? '<span class="tag-partial">Parsial (3 hari)</span>' : '';
      return `
        <a class="edition-item" href="#/edisi/${ed.editionNumber}">
          <div class="edition-item-top">
            <strong>Edisi ${ed.editionNumber}</strong>
            ${partialTag}
          </div>
          <div class="edition-period">${escapeHtml(ed.periodLabel)}</div>
          <div class="edition-badges">
            <span>Tertinggi: ${renderRiskBadge(ed.highestDay.level)}</span>
            <span>Hari akhir: ${renderRiskBadge(ed.lastDay.level)}</span>
          </div>
          <div class="edition-meta">
            Rata-rata muka air: ${formatId(ed.summary.avgWtM, 3)} m
          </div>
        </a>
      `;
    })
    .join('');

  return `
    <section class="card">
      <div class="section-head">
        <div>
          <h2>Ringkasan Pemantauan 192 Hari</h2>
          <p class="muted">
            Lokasi: ${escapeHtml(CONFIG.dataset.location)} ·
            Metode imputasi aktif: <strong>${escapeHtml(methodInfo.effectiveLabel)}</strong>
            (${escapeHtml(methodInfo.selectedLabel)})
          </p>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-box">
          <div class="kpi-label">Rata-rata Muka Air</div>
          <div class="kpi-value">${formatId(avgWtM, 3)} m</div>
          <div class="kpi-sub">Rentang: ${formatId(minWtM, 3)} s.d. ${formatId(maxWtM, 3)} m</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Hari di Bawah −0,40 m</div>
          <div class="kpi-value">${daysBelow40} / ${classifiedRows.length} hari</div>
          <div class="kpi-sub">Ambang PP No. 57/2016 (−40 cm)</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Sebaran Kelas Risiko</div>
          <div class="kpi-sub dist-inline">
            ${renderRiskBadge('Rendah')} ${distribution.countsFinal.Rendah} ·
            ${renderRiskBadge('Sedang')} ${distribution.countsFinal.Sedang} ·
            ${renderRiskBadge('Tinggi')} ${distribution.countsFinal.Tinggi} ·
            ${renderRiskBadge('Ekstrem')} ${distribution.countsFinal.Ekstrem}
          </div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Kualitas Data Awal</div>
          <div class="kpi-value">${cleaningStats.totalDayRows} hari bersih</div>
          <div class="kpi-sub">
            Hilang asli: suhu ${cleaningStats.missingOriginal.temperature},
            muka air ${cleaningStats.missingOriginal.waterTable},
            kelembapan ${cleaningStats.missingOriginal.soilMoisture},
            hujan ${cleaningStats.missingOriginal.rainfall}
          </div>
        </div>
      </div>

      <p class="info-note">${escapeHtml(evaluation.bestReason)}</p>
    </section>

    <section class="card">
      <h3>Tren Muka Air Tanah 192 Hari</h3>
      <p class="muted">Titik hasil imputasi ditandai dengan segitiga oranye agar berbeda dari pengamatan asli.</p>
      <div class="chart-wrap chart-tall">
        <canvas id="homeTrendChart" aria-label="Grafik tren muka air tanah 192 hari"></canvas>
      </div>
    </section>

    <section class="card">
      <h3>Daftar 28 Edisi Buletin Mingguan</h3>
      <p class="muted">Pilih edisi untuk membuka buletin siap cetak (Edisi 28 adalah edisi parsial hari 190–192).</p>
      <div class="edition-grid">
        ${editionCards}
      </div>
    </section>
  `;
}

/**
 * Merender halaman Buletin Mingguan untuk 1 edisi tertentu.
 */
export function renderBulletinView(edition) {
  const prevDisabled = edition.editionNumber <= 1 ? 'disabled' : '';
  const nextDisabled = edition.editionNumber >= edition.totalEditions ? 'disabled' : '';
  const prevHref = `#/edisi/${Math.max(1, edition.editionNumber - 1)}`;
  const nextHref = `#/edisi/${Math.min(edition.totalEditions, edition.editionNumber + 1)}`;

  const partialBadge = edition.isPartial
    ? '<span class="tag-partial">EDISI PARSIAL (3 HARI)</span>'
    : '';

  const dailyRowsHtml = edition.days
    .map((d) => {
      const impMarks = [];
      if (d.imputed.temperature) impMarks.push('Suhu');
      if (d.imputed.waterTable) impMarks.push('Muka air');
      if (d.imputed.soilMoisture) impMarks.push('Kelembapan');
      if (d.imputed.rainfall) impMarks.push('Hujan');
      const impText = impMarks.length > 0
        ? `<span class="imp-tag">Imputasi: ${escapeHtml(impMarks.join(', '))}</span>`
        : '<span class="obs-tag">Asli</span>';

      return `
        <tr>
          <td>Hari ${d.day}</td>
          <td class="${d.imputed.temperature ? 'cell-imputed' : ''}">${formatId(d.temperature, 1)} °C</td>
          <td class="${d.imputed.waterTable ? 'cell-imputed' : ''}">${formatId(d.waterTable / 100, 3)} m</td>
          <td class="${d.imputed.soilMoisture ? 'cell-imputed' : ''}">${formatId(d.soilMoisture, 1)} %</td>
          <td class="${d.imputed.rainfall ? 'cell-imputed' : ''}">${formatId(d.rainfall, 2)}</td>
          <td>${impText}</td>
          <td>${renderRiskBadge(d.level)}</td>
        </tr>
      `;
    })
    .join('');

  const forecastRowsHtml = edition.forecast.steps
    .map(
      (s) => `
      <tr>
        <td>+${s.step} (Hari ${s.day})</td>
        <td>${formatId(s.waterTableM, 3)} m (${formatId(s.waterTableCm, 1)} cm)</td>
        <td>${renderRiskBadge(s.riskLevel)}</td>
      </tr>
    `
    )
    .join('');

  const warningsHtml = edition.quality.editionWarnings.length > 0
    ? `<ul class="warning-list">${edition.quality.editionWarnings
        .map((w) => `<li>${escapeHtml(w.message)}</li>`)
        .join('')}</ul>`
    : '<p>Tidak ada lonjakan muka air &gt; 10 cm antar hari berurutan pada edisi ini.</p>';

  return `
    <div class="bulletin-toolbar no-print">
      <div class="toolbar-nav">
        <a class="btn ${prevDisabled}" href="${prevHref}" ${prevDisabled ? 'aria-disabled="true" tabindex="-1"' : ''}>← Edisi Sebelumnya</a>
        <label class="inline-select">
          <span>Lompat ke edisi:</span>
          <select id="editionJumpSelect" aria-label="Pilih nomor edisi">
            ${Array.from({ length: edition.totalEditions }, (_, i) => {
              const num = i + 1;
              const selected = num === edition.editionNumber ? 'selected' : '';
              const suffix = num === edition.totalEditions ? ' (Parsial)' : '';
              return `<option value="${num}" ${selected}>Edisi ${num}${suffix}</option>`;
            }).join('')}
          </select>
        </label>
        <a class="btn ${nextDisabled}" href="${nextHref}" ${nextDisabled ? 'aria-disabled="true" tabindex="-1"' : ''}>Edisi Berikutnya →</a>
      </div>
      <button type="button" id="printBulletinBtn" class="btn btn-primary">Cetak / Simpan PDF</button>
    </div>

    <article class="bulletin-sheet card">
      <!-- 1. Kop Buletin -->
      <header class="bulletin-kop">
        <div class="kop-top">
          <div>
            <p class="kop-kicker">BULETIN RISIKO KEBAKARAN GAMBUT MINGGUAN</p>
            <h2>Edisi ke-${edition.editionNumber} · ${escapeHtml(edition.periodLabel)} ${partialBadge}</h2>
            <p class="kop-loc">Lokasi: ${escapeHtml(CONFIG.dataset.location)} · Dataset tidak memuat tanggal kalender</p>
          </div>
          <div class="kop-disclaimer">
            <strong>Pernyataan:</strong> ${escapeHtml(CONFIG.dataset.disclaimer)}
          </div>
        </div>
      </header>

      <!-- 2. Status Minggu Ini -->
      <section class="bulletin-block status-block">
        <h3>Status Risiko Minggu Ini</h3>
        <div class="status-grid">
          <div class="status-card">
            <div class="status-label">Kelas Tertinggi Minggu Ini (Hari ${edition.highestDay.day})</div>
            <div class="status-badge-row">${renderRiskBadge(edition.highestDay.level)}</div>
            <p class="status-action"><strong>Tindakan:</strong> ${escapeHtml(edition.highestDay.recommendation)}</p>
            <p class="status-basis"><strong>Dasar perhitungan:</strong> ${escapeHtml(edition.highestDay.basis)}</p>
          </div>
          <div class="status-card">
            <div class="status-label">Kelas Hari Terakhir Edisi (Hari ${edition.lastDay.day})</div>
            <div class="status-badge-row">${renderRiskBadge(edition.lastDay.level)}</div>
            <p class="status-action"><strong>Tindakan:</strong> ${escapeHtml(edition.lastDay.recommendation)}</p>
            <p class="status-basis"><strong>Dasar perhitungan:</strong> ${escapeHtml(edition.lastDay.basis)}</p>
          </div>
        </div>
      </section>

      <!-- 3. Ringkasan Angka -->
      <section class="bulletin-block">
        <h3>Ringkasan Angka (${edition.dayCount} hari pengamatan)</h3>
        <div class="summary-grid">
          <div class="sum-item"><span>Rata-rata muka air</span><strong>${formatId(edition.summary.avgWtM, 3)} m</strong></div>
          <div class="sum-item"><span>Minimum muka air</span><strong>${formatId(edition.summary.minWtM, 3)} m</strong></div>
          <div class="sum-item"><span>Maksimum muka air</span><strong>${formatId(edition.summary.maxWtM, 3)} m</strong></div>
          <div class="sum-item"><span>Hari di bawah −0,40 m</span><strong>${edition.summary.daysBelowMinus40} hari</strong></div>
          <div class="sum-item"><span>Total hujan (satuan belum dipastikan)</span><strong>${formatId(edition.summary.totalRain, 2)}</strong></div>
          <div class="sum-item"><span>Rata-rata kelembapan</span><strong>${formatId(edition.summary.avgMoisture, 1)} %</strong></div>
          <div class="sum-item"><span>Rata-rata suhu</span><strong>${formatId(edition.summary.avgTemp, 1)} °C</strong></div>
        </div>
      </section>

      <!-- 4. Grafik Muka Air Minggu Ini -->
      <section class="bulletin-block avoid-break">
        <h3>Grafik Muka Air Tanah Minggu Ini &amp; Ambang −0,40 m</h3>
        <div class="chart-wrap chart-bulletin">
          <canvas id="bulletinWaterChart" aria-label="Grafik muka air tanah minggu ini"></canvas>
        </div>
      </section>

      <!-- 5. Tabel Harian -->
      <section class="bulletin-block avoid-break">
        <h3>Tabel Data Harian (${edition.dayCount} hari)</h3>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Hari</th>
                <th>Suhu</th>
                <th>Muka Air</th>
                <th>Kelembapan</th>
                <th>Hujan (skala belum pasti)</th>
                <th>Sumber Nilai</th>
                <th>Kelas Risiko</th>
              </tr>
            </thead>
            <tbody>
              ${dailyRowsHtml}
            </tbody>
          </table>
        </div>
      </section>

      <!-- 6. Proyeksi 4 Langkah -->
      <section class="bulletin-block avoid-break">
        <h3>Proyeksi Muka Air 4 Langkah (Regresi Linier 7 Hari Terakhir: Hari ${edition.forecast.windowStartDay}–${edition.forecast.windowEndDay})</h3>
        <p class="muted">
          Kemiringan tren: ${formatId(edition.forecast.slopeCmPerDay, 3)} cm/hari.
          <strong>Catatan:</strong> ${escapeHtml(edition.forecast.riskNote)}
        </p>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Langkah</th>
                <th>Proyeksi Muka Air</th>
                <th>Kelas Dasar Risiko</th>
              </tr>
            </thead>
            <tbody>
              ${forecastRowsHtml}
            </tbody>
          </table>
        </div>
      </section>

      <!-- 7. Catatan Kualitas Data -->
      <section class="bulletin-block avoid-break">
        <h3>Catatan Kualitas Data</h3>
        <p>
          Metode imputasi yang dipakai: <strong>${escapeHtml(edition.quality.methodLabel)}</strong>
          (pilihan: ${escapeHtml(edition.quality.selectedModeLabel)}).
          Jumlah sel hasil imputasi pada edisi ini: <strong>${edition.quality.imputedCellCount}</strong>
          ${edition.quality.imputedDetails.length > 0 ? `(${escapeHtml(edition.quality.imputedDetails.join('; '))})` : '(seluruh nilai asli lengkap)'}.
        </p>
        ${warningsHtml}
      </section>

      <!-- 8. Kaki Buletin -->
      <footer class="bulletin-foot">
        <span>Sumber: data/sabangau_sample.csv (192 hari)</span>
        <span>Metode imputasi: ${escapeHtml(edition.quality.methodLabel)}</span>
        <span>Edisi ${edition.editionNumber} dari ${edition.totalEditions}</span>
        <span>${escapeHtml(CONFIG.dataset.disclaimer)}</span>
      </footer>
    </article>
  `;
}

/**
 * Merender halaman Lampiran Metode: perbandingan imputasi, tabel RMSE/MAPE, grafik batang, dan aturan klasifikasi.
 */
export function renderMethodsAppendixView(state) {
  const { evaluation, cleanedRows, imputedRows, methodInfo } = state;

  // Titik hilang asli untuk tabel perbandingan asli vs imputasi (hari 114-116 dan 145)
  const targetDays = [114, 115, 116, 145];
  const compareRowsHtml = targetDays
    .map((day) => {
      const raw = cleanedRows[day - 1];
      const imp = imputedRows[day - 1];
      return `
        <tr>
          <td>Hari ${day}</td>
          <td>${raw.temperature === null ? '<span class="obs-missing">Hilang</span>' : `${formatId(raw.temperature, 1)} °C`}</td>
          <td class="${imp.imputed.temperature ? 'cell-imputed' : ''}">${formatId(imp.temperature, 2)} °C</td>
          <td>${raw.waterTable === null ? '<span class="obs-missing">Hilang</span>' : `${formatId(raw.waterTable / 100, 3)} m`}</td>
          <td class="${imp.imputed.waterTable ? 'cell-imputed' : ''}">${formatId(imp.waterTable / 100, 3)} m</td>
          <td>${raw.soilMoisture === null ? '<span class="obs-missing">Hilang</span>' : `${formatId(raw.soilMoisture, 2)} %`}</td>
          <td class="${imp.imputed.soilMoisture ? 'cell-imputed' : ''}">${formatId(imp.soilMoisture, 2)} %</td>
          <td>${raw.rainfall === null ? '<span class="obs-missing">Hilang</span>' : formatId(raw.rainfall, 2)}</td>
          <td class="${imp.imputed.rainfall ? 'cell-imputed' : ''}">${formatId(imp.rainfall, 3)}</td>
        </tr>
      `;
    })
    .join('');

  const evalRowsHtml = Object.values(evaluation.byVariable)
    .map((v) => {
      return IMPUTATION_METHODS.map((m, idx) => {
        const res = v.methods[m];
        const mapeText = res.mape === null ? 'Tidak dihitung (banyak nilai 0)' : `${formatId(res.mape, 4)} %`;
        const isBestRow = v.key === 'waterTable' && m === evaluation.bestMethod;
        return `
          <tr class="${isBestRow ? 'row-best' : ''}">
            ${idx === 0 ? `<td rowspan="${IMPUTATION_METHODS.length}"><strong>${escapeHtml(v.label)}</strong></td>` : ''}
            <td>${escapeHtml(res.label)}${isBestRow ? ' <strong>(Terbaik)</strong>' : ''}</td>
            <td>${formatId(res.rmse, 4)}</td>
            <td>${escapeHtml(mapeText)}</td>
          </tr>
        `;
      }).join('');
    })
    .join('');

  const ruleRowsHtml = CONFIG.risk.levels
    .map(
      (lvl) => `
      <tr>
        <td>${renderRiskBadge(lvl)}</td>
        <td>${escapeHtml(CONFIG.risk.recommendations[lvl])}</td>
      </tr>
    `
    )
    .join('');

  return `
    <section class="card">
      <h2>Lampiran Metode: Imputasi, Evaluasi, dan Aturan Klasifikasi</h2>
      <p class="muted">
        Evaluasi dijalankan selama ${evaluation.rounds} putaran (menyembunyikan ±${Math.round(evaluation.hideRatio * 100)} % titik teramati bagian dalam, benih acak ${evaluation.randomSeed}).
        Metode aktif saat ini: <strong>${escapeHtml(methodInfo.effectiveLabel)}</strong>.
      </p>
      <p class="info-note">${escapeHtml(evaluation.bestReason)}</p>
    </section>

    <section class="card">
      <h3>Perbandingan Data Asli vs Hasil Imputasi (${escapeHtml(methodInfo.effectiveLabel)})</h3>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>Hari</th>
              <th>Suhu Asli</th>
              <th>Suhu Imputasi</th>
              <th>Muka Air Asli</th>
              <th>Muka Air Imputasi</th>
              <th>Kelembapan Asli</th>
              <th>Kelembapan Imputasi</th>
              <th>Hujan Asli</th>
              <th>Hujan Imputasi</th>
            </tr>
          </thead>
          <tbody>${compareRowsHtml}</tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <h3>Tabel Evaluasi RMSE &amp; MAPE (Rata-rata 50 Putaran)</h3>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>Variabel</th>
              <th>Metode</th>
              <th>RMSE</th>
              <th>MAPE</th>
            </tr>
          </thead>
          <tbody>${evalRowsHtml}</tbody>
        </table>
      </div>
      <div class="chart-wrap chart-eval">
        <canvas id="evalRmseChart" aria-label="Grafik batang perbandingan RMSE tiga metode imputasi"></canvas>
      </div>
    </section>

    <section class="card">
      <h3>Aturan Lengkap Klasifikasi Risiko</h3>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>Tahap</th>
              <th>Aturan</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Kelas dasar (muka air tanah)</td>
              <td>Rendah ≥ −40 cm (−0,40 m) · Sedang −40 s.d. −60 cm · Tinggi −60 s.d. −80 cm · Ekstrem &lt; −80 cm</td>
            </tr>
            <tr>
              <td>Naik satu kelas</td>
              <td>Kelembapan &lt; ${CONFIG.risk.dryMoistureThresholdPct} % dan tanpa hujan ≥ ${CONFIG.risk.dryNoRainConsecutiveDays} hari berturut-turut</td>
            </tr>
            <tr>
              <td>Turun satu kelas</td>
              <td>Hujan (&gt; 0) terjadi ≥ ${CONFIG.risk.wetRainConsecutiveDays} hari berturut-turut (memakai status ada/tidak hujan, bukan besaran angka)</td>
            </tr>
            <tr>
              <td>Batas kelas</td>
              <td>Hasil akhir dijepit pada rentang Rendah..Ekstrem</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h4>Rekomendasi Tindakan per Kelas</h4>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>Kelas</th>
              <th>Rekomendasi Tindakan</th>
            </tr>
          </thead>
          <tbody>${ruleRowsHtml}</tbody>
        </table>
      </div>
    </section>
  `;
}

/**
 * Merender halaman Metodologi dan Keterbatasan (W6, minimal 150 kata).
 * Seluruh statistik pembersihan, evaluasi, dan sebaran kelas diambil langsung dari hasil hitung aplikasi.
 */
export function renderMethodologyView(state) {
  const { cleaningStats, qualityWarnings, evaluation, distribution, methodInfo } = state;

  const warningsHtml = qualityWarnings.length > 0
    ? `<ul class="warning-list">${qualityWarnings
        .map((w) => `<li>${escapeHtml(w.message)}</li>`)
        .join('')}</ul>`
    : '<p>Tidak ditemukan lonjakan muka air &gt; 10 cm antar hari berurutan.</p>';

  return `
    <section class="card">
      <h2>Metodologi dan Keterbatasan</h2>
      <p class="info-note">
        <strong>Pernyataan Resmi:</strong> ${escapeHtml(CONFIG.dataset.disclaimer)}
        Aplikasi ini merupakan prototipe akademik untuk mata kuliah Sistem Informasi Kehutanan dan bukan pengganti sistem peringatan dini instansi berwenang.
      </p>
    </section>

    <section class="card">
      <h3>1. Sumber Data dan Pembersihan CSV</h3>
      <p>
        Data masukan berasal dari berkas statis <code>${escapeHtml(CONFIG.dataset.csvPath)}</code> yang merekam
        <strong>${cleaningStats.totalDayRows} hari</strong> pengamatan sensor gambut di ${escapeHtml(CONFIG.dataset.location)}.
        Dataset ini tidak memuat tanggal kalender sehingga seluruh periode dinyatakan sebagai indeks hari (Hari ke-1 sampai Hari ke-192) dan dibagi menjadi 28 edisi mingguan (27 edisi penuh 7 hari dan Edisi 28 parsial hari 190–192).
      </p>
      <p>
        Berkas CSV mentah mengalami kerusakan format akibat lokal Excel (baris kosong di antara baris data, pemisah desimal koma pada suhu, serta ribuan/desimal terpecah koma atau terpotong pada muka air, kelembapan, dan curah hujan). Pembersihan dijalankan sepenuhnya di peramban tanpa mengubah berkas CSV asli, menghasilkan statistik terukur berikut:
      </p>
      <ul>
        <li>Baris data hari valid: <strong>${cleaningStats.totalDayRows}</strong> baris</li>
        <li>Baris kosong dibuang: <strong>${cleaningStats.blankRowsRemoved}</strong> baris</li>
        <li>Angka diformat ulang ke rentang wajar: <strong>${cleaningStats.reformattedCount}</strong> nilai</li>
        <li>Nilai dipulihkan dengan perkiraan skala (curah hujan &gt; 0 memakai 1 digit bulat × <code>RAIN_SCALE = ${CONFIG.cleaning.RAIN_SCALE}</code>): <strong>${cleaningStats.estimatedCount}</strong> nilai</li>
        <li>Nilai gagal dipulihkan: <strong>${cleaningStats.failedCount}</strong> nilai</li>
        <li>Nilai hilang asli: suhu <strong>${cleaningStats.missingOriginal.temperature}</strong> (hari 145), muka air <strong>${cleaningStats.missingOriginal.waterTable}</strong> (hari 114–116), kelembapan <strong>${cleaningStats.missingOriginal.soilMoisture}</strong> (hari 114–116), curah hujan <strong>${cleaningStats.missingOriginal.rainfall}</strong> (hari 114–116).</li>
      </ul>
      <h4>Peringatan Kualitas Data (Lonjakan Muka Air &gt; ${CONFIG.cleaning.waterTableDailyJumpWarnCm} cm/hari)</h4>
      ${warningsHtml}
    </section>

    <section class="card">
      <h3>2. Metode Imputasi, Evaluasi, Proyeksi, dan Klasifikasi Risiko</h3>
      <p>
        <strong>Imputasi dan Evaluasi:</strong> Tiga metode diterapkan pada nilai hilang asli: (1) Interpolasi linier, (2) Rata-rata bergerak dari maksimal ${CONFIG.imputation.movingAverageWindowEachSide} nilai asli teramati terdekat di tiap sisi (tanpa memakai nilai hasil imputasi), dan (3) Spline kubik alami. Evaluasi dilakukan dengan menyembunyikan ±${Math.round(CONFIG.evaluation.hideRatio * 100)} % titik teramati bagian dalam (titik pertama dan terakhir tidak disembunyikan) secara acak berbenih tetap (<code>seed = ${CONFIG.evaluation.randomSeed}</code>) selama <strong>${evaluation.rounds} putaran</strong>. Mode bawaan <strong>Otomatis</strong> memilih <strong>${escapeHtml(evaluation.bestLabel)}</strong> karena menghasilkan RMSE rata-rata terendah pada muka air tanah (${formatId(evaluation.byVariable.waterTable.methods[evaluation.bestMethod].rmse, 4)} cm), sehingga peringkat metode tidak bergantung pada skala curah hujan.
      </p>
      <p>
        <strong>Proyeksi Jangka Pendek (${CONFIG.forecast.horizonSteps} langkah):</strong> Proyeksi hanya dihitung untuk muka air tanah memakai regresi linier sederhana dari <strong>${CONFIG.forecast.regressionWindowDays} titik terakhir</strong> (setelah imputasi) sampai hari akhir tiap edisi (boleh melintasi batas edisi sebelumnya). Pemilihan 7 titik selaras dengan satu minggu pengamatan, sederhana, dan mudah diaudit. Keterbatasannya, tren datar menghasilkan proyeksi datar dan regresi linier tidak dapat menangkap kenaikan muka air mendadak akibat hujan lebat. Selain itu, kelas risiko hari proyeksi hanya memakai kelas dasar muka air (tahap 1) karena kelembapan dan curah hujan tidak diproyeksikan.
      </p>
      <p>
        <strong>Klasifikasi Risiko (${escapeHtml(methodInfo.effectiveLabel)}):</strong> Kelas dasar mengikuti ambang muka air tanah (Rendah ≥ −40 cm mengacu PP No. 57 Tahun 2016; Sedang −40 s.d. −60 cm; Tinggi −60 s.d. −80 cm; Ekstrem &lt; −80 cm), lalu naik 1 kelas bila kelembapan &lt; ${CONFIG.risk.dryMoistureThresholdPct} % dan tanpa hujan ≥ ${CONFIG.risk.dryNoRainConsecutiveDays} hari berturut-turut, atau turun 1 kelas bila hujan (&gt; 0) terjadi ≥ ${CONFIG.risk.wetRainConsecutiveDays} hari berturut-turut, dijepit pada Rendah..Ekstrem. Sebaran hasil klasifikasi 192 hari saat ini: Rendah <strong>${distribution.countsFinal.Rendah}</strong> hari, Sedang <strong>${distribution.countsFinal.Sedang}</strong> hari, Tinggi <strong>${distribution.countsFinal.Tinggi}</strong> hari, dan Ekstrem <strong>${distribution.countsFinal.Ekstrem}</strong> hari.
      </p>
    </section>

    <section class="card">
      <h3>3. Asumsi dan Keterbatasan</h3>
      <ul>
        <li><strong>Satuan muka air tanah:</strong> nilai disimpan dan dihitung dalam sentimeter (cm) untuk menjaga ketelitian pemulihan data, lalu ditampilkan dalam meter (÷ 100) pada buletin.</li>
        <li><strong>Skala curah hujan belum dipastikan:</strong> nilai curah hujan &gt; 0 dipulihkan dengan aturan satu digit bulat (<code>RAIN_SCALE = ${CONFIG.cleaning.RAIN_SCALE}</code>) dan diberi keterangan satuan belum dipastikan (termasuk 3 nilai berformat digit lebih pendek pada hari 16, 17, dan 100). Oleh karena itu, aturan risiko hanya memakai status ada/tidak ada hujan (&gt; 0), bukan angka absolut curah hujan.</li>
        <li><strong>MAPE curah hujan tidak dihitung:</strong> variabel curah hujan didominasi nilai 0 sehingga MAPE tidak terdefinisi dan dicatat sebagai keterbatasan evaluasi.</li>
        <li><strong>Sensitivitas ambang kelembapan ${CONFIG.risk.dryMoistureThresholdPct} % dan anomali sensor:</strong> seluruh hari dengan kelembapan &lt; 48 % (${distribution.moistureBelowThresholdCount} hari) terjadi ketika muka air sudah berada di kelas dasar Ekstrem (&lt; −80 cm), sehingga aturan kenaikan kelas tidak menggeser hari non-Ekstrem pada dataset ini; terdapat pula penurunan tajam kelembapan pada hari 184–189 (12,88 %–24,87 %) yang perlu dicermati sebagai kemungkinan anomali sensor.</li>
        <li><strong>Osilasi metode spline:</strong> jika pengguna memilih mode manual Spline kubik alami, lengkungan polinomial di antara hari kering (114–116) dapat menghasilkan angka hujan sangat kecil (&gt; 0) di antara dua periode nol.</li>
      </ul>
    </section>

    <section class="card">
      <h3>4. Daftar Sumber dan Pustaka</h3>
      <ul>
        <li>Mahdiyasa et al. (2025), <em>Ecological Informatics</em>, doi:10.1016/j.ecoinf.2025.103532 (baseline konseptual <code>peatfr</code>).</li>
        <li>Taufik et al. (2022), <em>Agricultural and Forest Meteorology</em>.</li>
        <li>Syam'ani (2025), <em>Pemrosesan Citra Penginderaan Jauh Berbasis Python dan Google Earth Engine, Vol. 1: Fundamentals</em>, ULM Press.</li>
        <li>Peraturan Pemerintah Republik Indonesia No. 57 Tahun 2016 tentang Perlindungan dan Pengelolaan Ekosistem Gambut (ambang muka air −0,4 m).</li>
        <li>Chart.js 4.4.1 (lisensi MIT), dimuat secara lokal dari <code>vendor/chart.umd.min.js</code>.</li>
        <li>Pengembangan kode dan dokumentasi aplikasi dibantu oleh alat bantu AI (sesuai ketentuan pelaporan proyek).</li>
      </ul>
    </section>
  `;
}
