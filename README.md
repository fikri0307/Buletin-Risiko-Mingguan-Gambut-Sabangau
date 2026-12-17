# Buletin Risiko Mingguan Gambut Sabangau

Aplikasi web statis untuk mengubah 192 hari data sensor lahan gambut Sabangau (Kalimantan Tengah) menjadi **28 edisi buletin risiko kebakaran mingguan** yang siap cetak/PDF ukuran A4. Dibangun sebagai proyek UAS mata kuliah Sistem Informasi Kehutanan (Politeknik Pertanian Negeri Samarinda).

> **Pernyataan Resmi:** Aplikasi ini **bukan alat peringatan resmi**.

---

## Konsep yang Dipilih
- **Konsep (digit NIM 7):** **Buletin Risiko Mingguan** untuk pimpinan dan instansi.
- **Teknologi:** HTML, CSS, dan JavaScript murni (ES modules) tanpa framework, tanpa bundler, tanpa backend/database, dan hanya menggunakan satu pustaka lokal [Chart.js 4.4.1](vendor/chart.umd.min.js) (MIT).
- **Cakupan Edisi:** 27 edisi penuh (7 hari per edisi) + 1 edisi parsial (Edisi 28: hari 190–192), memakai penanda `"Minggu ke-N (hari X–Y)"` karena dataset tidak memuat tanggal kalender.

---

## Cara Menjalankan Secara Lokal

Karena aplikasi memakai ES modules dan memuat berkas CSV melalui `fetch()`, jalankan lewat server statis lokal dari folder proyek (jangan dibuka langsung via `file://`):

```bash
python -m http.server 8000
```

Kemudian buka `http://localhost:8000` di peramban.

---

## Tangkapan Layar

*(Bagian ini disiapkan untuk tangkapan layar oleh pemilik repositori setelah verifikasi lokal/Vercel.)*

1. **Beranda (ringkasan 192 hari, grafik tren, dan 28 edisi):** *(letakkan berkas gambar di sini)*
2. **Buletin Mingguan (contoh Edisi 17 atau Edisi 28 Parsial):** *(letakkan berkas gambar di sini)*
3. **Pratinjau Cetak / PDF A4 (maksimal 2 halaman):** *(letakkan berkas gambar di sini)*
4. **Lampiran Metode & Grafik Evaluasi RMSE:** *(letakkan berkas gambar di sini)*

---

## Ringkasan Satu Halaman (Hasil Hitung Aplikasi)

Seluruh angka di bawah ini berasal langsung dari hasil perhitungan aplikasi terhadap `data/sabangau_sample.csv`:

### 1. Hasil Pembersihan CSV
- **Baris hari valid:** `192` hari (hari `1` s.d. `192`); **baris kosong dibuang:** `192` baris.
- **Angka diformat ulang:** `595` nilai; **dipulihkan dengan perkiraan skala hujan (`RAIN_SCALE = 1`):** `51` nilai; **nilai gagal:** `0`.
- **Nilai hilang asli:** suhu `1` (hari `145`), muka air `3` (hari `114–116`), kelembapan `3` (hari `114–116`), hujan `3` (hari `114–116`).
- **Peringatan lonjakan muka air (`> 10 cm/hari`):** `5` kejadian (hari `27→28`, `48→49`, `82→83`, `92→93`, dan `170→171`).

### 2. Evaluasi Imputasi & Metode Terbaik
Evaluasi dilakukan dengan menyembunyikan ±10 % titik teramati bagian dalam (`19` titik/putaran, titik pertama & terakhir tidak disembunyikan) sebanyak `50` putaran dengan benih tetap (`seed = 42`):

| Variabel | Metode | RMSE Rata-rata | MAPE Rata-rata |
|---|---|---:|---:|
| **Muka Air Tanah (cm)** *(inti risiko)* | **Linier (Terbaik)** | **2,7236** | **1,7410 %** |
| Muka Air Tanah (cm) | Spline kubik alami | 3,0166 | 2,1111 % |
| Muka Air Tanah (cm) | Rata-rata bergerak | 3,8167 | 3,2669 % |
| Kelembapan Tanah (%) | Linier | 1,4065 | 1,9061 % |
| Kelembapan Tanah (%) | Spline kubik alami | 1,9030 | 2,6361 % |
| Kelembapan Tanah (%) | Rata-rata bergerak | 2,1312 | 3,1706 % |
| Suhu Udara (°C) | Rata-rata bergerak | 1,1937 | 2,7315 % |
| Suhu Udara (°C) | Linier | 1,2414 | 2,7887 % |
| Suhu Udara (°C) | Spline kubik alami | 1,4817 | 3,3876 % |
| Curah Hujan *(skala belum pasti)* | Rata-rata bergerak | 1,9333 | *Tidak dihitung (banyak nilai 0)* |
| Curah Hujan *(skala belum pasti)* | Linier | 2,0951 | *Tidak dihitung (banyak nilai 0)* |
| Curah Hujan *(skala belum pasti)* | Spline kubik alami | 2,6902 | *Tidak dihitung (banyak nilai 0)* |

- **Pilihan otomatis:** **Linier** karena menghasilkan RMSE rata-rata terendah pada muka air tanah (`2,7236 cm`), sehingga peringkat tidak bergantung pada skala curah hujan (`RAIN_SCALE`).

### 3. Aturan Klasifikasi Risiko & Sebaran 192 Hari
- **Kelas dasar (muka air tanah, cm):** Rendah `≥ −40` · Sedang `−40 s.d. −60` · Tinggi `−60 s.d. −80` · Ekstrem `< −80`.
- **Naik 1 kelas:** kelembapan `< 48 %` dan tanpa hujan `≥ 3` hari berturut-turut.
- **Turun 1 kelas:** hujan (`> 0`) terjadi `≥ 2` hari berturut-turut (memakai status ada/tidak ada hujan, bukan nilai absolut hujan).
- **Batas:** hasil dijepit pada `Rendah..Ekstrem`.
- **Sebaran 192 hari (metode Linier):**
  - Kelas dasar: Rendah `0`, Sedang `30`, Tinggi `62`, Ekstrem `100`.
  - Kelas akhir: Rendah `11`, Sedang `30`, Tinggi `55`, Ekstrem `96`.
- **Proyeksi:** muka air saja, `h = 4` langkah, regresi linier 7 titik terakhir hingga akhir edisi; kelas hari proyeksi hanya memakai kelas dasar muka air.

### 4. Keterbatasan Utama
1. **Skala curah hujan belum dipastikan** (`RAIN_SCALE = 1`, termasuk 3 entri berformat digit pendek pada hari 16, 17, 100); MAPE curah hujan tidak dihitung karena mayoritas bernilai `0`.
2. **Dataset tidak memuat tanggal kalender** sehingga edisi memakai indeks hari (`Hari ke-1..192`).
3. **Proyeksi linier 7 hari** menghasilkan proyeksi datar bila tren datar dan tidak menangkap kenaikan muka air mendadak akibat hujan; kelembapan dan hujan tidak diproyeksikan.
4. **Ambang kelembapan `48 %`** pada dataset ini seluruhnya terjadi saat muka air sudah `< −80 cm` (`Ekstrem`), sehingga `0` hari non-Ekstrem naik kelas (kelembapan minimum hari non-Ekstrem adalah `51,04 %`); tercatat pula penurunan tajam kelembapan hari 184–189 (`12,88 %–24,87 %`).
5. **Mode manual Spline kubik alami** dapat memunculkan osilasi kecil (`> 0`) pada curah hujan hari hilang yang diapit hari kering.

---

## Daftar Sumber dan Lisensi

- Mahdiyasa et al. (2025), *Ecological Informatics*, `doi:10.1016/j.ecoinf.2025.103532` (baseline konseptual `peatfr`).
- Taufik et al. (2022), *Agricultural and Forest Meteorology*.
- Syam'ani (2025), *Pemrosesan Citra Penginderaan Jauh Berbasis Python dan Google Earth Engine, Vol. 1: Fundamentals*, ULM Press.
- Peraturan Pemerintah No. 57 Tahun 2016 (ambang muka air gambut `−0,4 m`).
- Chart.js 4.4.1 (lisensi MIT), salinan lokal di `vendor/chart.umd.min.js`.
- Alat bantu AI digunakan dalam pengerjaan proyek ini (sebagaimana disyaratkan pada ketentuan tugas).
