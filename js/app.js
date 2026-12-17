/**
 * Titik masuk aplikasi web statis.
 * Mengorkestrasi pemuatan CSV, pembersihan, evaluasi, imputasi, klasifikasi, proyeksi, dan perutean hash.
 */

import { CONFIG } from './config.js';
import { cleanCsvText } from './cleaner.js';
import { IMPUTATION_LABELS, imputeDataset } from './imputation.js';
import { evaluateImputationMethods } from './evaluation.js';
import { classifyDailyRisks, summarizeRiskDistribution } from './risk.js';
import {
  buildAllEditions,
  renderHomeView,
  renderBulletinView,
  renderMethodsAppendixView,
  renderMethodologyView
} from './bulletin.js';
import {
  destroyAllCharts,
  renderHomeTrendChart,
  renderBulletinWaterChart,
  renderEvaluationRmseChart,
  prepareChartsForPrint,
  restoreChartsAfterPrint
} from './charts.js';

const appState = {
  cleaned: null,
  evaluation: null,
  selectedMode: 'auto', // 'auto' | 'linear' | 'movingAverage' | 'spline'
  imputed: null,
  classifiedRows: null,
  distribution: null,
  editions: null,
  methodInfo: null
};

/**
 * Menghitung ulang data imputasi, klasifikasi risiko, dan 28 edisi saat metode dipilih.
 */
function recomputeForMethod(selectedMode) {
  appState.selectedMode = selectedMode;
  const effectiveMethod =
    selectedMode === 'auto' ? appState.evaluation.bestMethod : selectedMode;

  const selectedLabel =
    selectedMode === 'auto'
      ? `Otomatis (terbaik: ${IMPUTATION_LABELS[effectiveMethod]})`
      : `Manual (${IMPUTATION_LABELS[effectiveMethod]})`;

  appState.methodInfo = {
    selectedMode,
    effectiveMethod,
    effectiveLabel: IMPUTATION_LABELS[effectiveMethod],
    selectedLabel
  };

  appState.imputed = imputeDataset(appState.cleaned.rows, effectiveMethod, CONFIG);
  appState.classifiedRows = classifyDailyRisks(appState.imputed.rows, CONFIG.risk);
  appState.distribution = summarizeRiskDistribution(appState.classifiedRows, CONFIG.risk);
  appState.editions = buildAllEditions(
    appState.classifiedRows,
    appState.imputed.rows,
    appState.cleaned.qualityWarnings,
    appState.methodInfo,
    CONFIG
  );
}

/**
 * Membaca rute hash saat ini (#/beranda, #/edisi/N, #/metode, #/metodologi).
 */
function parseHashRoute() {
  const rawHash = window.location.hash || '#/beranda';
  const cleaned = rawHash.replace(/^#\/?/, '');
  const parts = cleaned.split('/').filter(Boolean);

  if (parts.length === 0 || parts[0] === 'beranda') {
    return { name: 'beranda' };
  }
  if (parts[0] === 'edisi') {
    const num = Number(parts[1]);
    const total = appState.editions ? appState.editions.length : 28;
    const editionNumber = Number.isInteger(num) && num >= 1 && num <= total ? num : 1;
    return { name: 'edisi', editionNumber };
  }
  if (parts[0] === 'metode') {
    return { name: 'metode' };
  }
  if (parts[0] === 'metodologi') {
    return { name: 'metodologi' };
  }
  return { name: 'beranda' };
}

/**
 * Menandai tautan navigasi yang sedang aktif.
 */
function updateActiveNav(routeName) {
  const links = document.querySelectorAll('.main-nav a[data-route]');
  links.forEach((link) => {
    const active = link.dataset.route === routeName;
    link.classList.toggle('active', active);
  });
}

/**
 * Merender halaman sesuai rute aktif dan menggambar grafik Chart.js terkait.
 */
function renderCurrentRoute() {
  const appEl = document.getElementById('app');
  if (!appEl || !appState.editions) return;

  destroyAllCharts();
  const route = parseHashRoute();
  updateActiveNav(route.name);

  if (route.name === 'beranda') {
    appEl.innerHTML = renderHomeView({
      editions: appState.editions,
      classifiedRows: appState.classifiedRows,
      distribution: appState.distribution,
      evaluation: appState.evaluation,
      methodInfo: appState.methodInfo,
      cleaningStats: appState.cleaned.stats
    });
    const canvas = document.getElementById('homeTrendChart');
    renderHomeTrendChart(canvas, appState.imputed.rows);
    return;
  }

  if (route.name === 'edisi') {
    const edition = appState.editions[route.editionNumber - 1];
    appEl.innerHTML = renderBulletinView(edition);

    const canvas = document.getElementById('bulletinWaterChart');
    renderBulletinWaterChart(canvas, edition);

    const jumpSelect = document.getElementById('editionJumpSelect');
    if (jumpSelect) {
      jumpSelect.addEventListener('change', (e) => {
        window.location.hash = `#/edisi/${e.target.value}`;
      });
    }

    const printBtn = document.getElementById('printBulletinBtn');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        prepareChartsForPrint();
        window.print();
      });
    }
    return;
  }

  if (route.name === 'metode') {
    appEl.innerHTML = renderMethodsAppendixView({
      evaluation: appState.evaluation,
      cleanedRows: appState.cleaned.rows,
      imputedRows: appState.imputed.rows,
      methodInfo: appState.methodInfo
    });
    const canvas = document.getElementById('evalRmseChart');
    renderEvaluationRmseChart(canvas, appState.evaluation);
    return;
  }

  if (route.name === 'metodologi') {
    appEl.innerHTML = renderMethodologyView({
      cleaningStats: appState.cleaned.stats,
      qualityWarnings: appState.cleaned.qualityWarnings,
      evaluation: appState.evaluation,
      distribution: appState.distribution,
      methodInfo: appState.methodInfo
    });
  }
}

/**
 * Menginisialisasi aplikasi saat dokumen siap.
 */
async function initApp() {
  const appEl = document.getElementById('app');
  const methodSelect = document.getElementById('imputationMethodSelect');

  try {
    const response = await fetch(CONFIG.dataset.csvPath);
    if (!response.ok) {
      throw new Error(`Gagal memuat berkas CSV (HTTP ${response.status}).`);
    }
    const csvText = await response.text();

    appState.cleaned = cleanCsvText(csvText, CONFIG);
    appState.evaluation = evaluateImputationMethods(appState.cleaned.rows, CONFIG);
    recomputeForMethod(methodSelect ? methodSelect.value : 'auto');

    if (methodSelect) {
      methodSelect.addEventListener('change', (e) => {
        recomputeForMethod(e.target.value);
        renderCurrentRoute();
      });
    }

    window.addEventListener('beforeprint', prepareChartsForPrint);
    window.addEventListener('afterprint', restoreChartsAfterPrint);
    window.addEventListener('hashchange', renderCurrentRoute);
    if (!window.location.hash) {
      window.location.hash = '#/beranda';
    } else {
      renderCurrentRoute();
    }
  } catch (err) {
    if (appEl) {
      appEl.innerHTML = `
        <section class="card error-box">
          <h2>Gagal Memuat Aplikasi</h2>
          <p>${err.message}</p>
          <p>Pastikan aplikasi dijalankan lewat server statis lokal (misalnya <code>python -m http.server</code>).</p>
        </section>
      `;
    }
  }
}

document.addEventListener('DOMContentLoaded', initApp);
