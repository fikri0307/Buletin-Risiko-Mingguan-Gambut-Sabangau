# AGENTS.md: Buletin Risiko Mingguan Gambut Sabangau

Berkas aturan proyek untuk agen coding. Baca seluruhnya sebelum mengubah apa pun.

## 1. Konteks

- Proyek UAS mata kuliah Sistem Informasi Kehutanan (Politeknik Pertanian Negeri Samarinda), dikerjakan individu.
- Aplikasi web statis: mengubah 192 hari data sensor lahan gambut Sabangau menjadi **buletin risiko kebakaran mingguan** yang siap cetak/PDF.
- Konsep tampilan (digit NIM 7): **Buletin Risiko Mingguan**. Pengguna sasaran: pimpinan dan instansi.
- Dipublikasikan di Vercel (Hobby) dari repositori GitHub publik. Batas kumpul: 18 Desember 2026, 24.00 WITA.
- Aplikasi ini **bukan alat peringatan resmi**. Pernyataan ini wajib tampil di buletin dan di halaman Metodologi.

## 2. Aturan keras (tidak boleh dilanggar)

1. Hanya HTML, CSS, dan JavaScript murni (ES modules). **Tanpa framework CSS/JS** (tidak ada React, Vue, Svelte, Tailwind, Bootstrap, jQuery), tanpa bundler, tanpa langkah build.
2. Satu-satunya pustaka: **Chart.js 4.4.1** (MIT), disalin lokal ke `vendor/chart.umd.min.js`. Jangan pakai CDN. Leaflet **tidak dipakai**.
3. Tanpa backend, database, login, dan kunci API. Semua perhitungan di peramban.
4. Jangan mengarang data. Jangan mengubah berkas CSV asli di `data/`.
5. Dilarang menyalin atau meniru kode `peatfr-web` atau `pfrsim`, serta tampilan situs contoh mana pun. Algoritma dan antarmuka ditulis sendiri.
6. Jangan menaruh data pribadi atau rahasia di repositori.
7. Jangan menambah fitur di luar dokumen ini tanpa izin. Bila ada yang ambigu, **tanya**, jangan menebak diam-diam.
8. Kode harus sederhana dan mudah dijelaskan oleh mahasiswa (ia harus bisa menjelaskannya saat ujian). Hindari trik rumit. Komentar singkat dalam Bahasa Indonesia.
9. Seluruh teks antarmuka dalam Bahasa Indonesia, angka berformat Indonesia (koma desimal).

## 3. Struktur berkas

```
index.html
AGENTS.md
README.md
css/     style.css, print.css
js/      config.js, cleaner.js, imputation.js, evaluation.js,
         forecast.js, risk.js, bulletin.js, charts.js, app.js
data/    sabangau_sample.csv   (asli, jangan diubah)
vendor/  chart.umd.min.js      (Chart.js 4.4.1)
```

Modul perhitungan (`cleaner`, `imputation`, `evaluation`, `forecast`, `risk`) adalah fungsi murni dan **tidak boleh menyentuh DOM**. Semua ambang dan parameter ada di `config.js`, tidak tersebar di kode.

## 4. Data dan pembersihan (W1)

Berkas CSV: kolom `day-`, `Temperature`, `Water Table`, `Soil Moisture`, `Rainfall`. Berkas ini rusak formatnya (diduga akibat lokal Excel), sehingga **harus dibersihkan di aplikasi**.

Masalah yang diketahui:
- Ada baris kosong di antara baris data (384 baris fisik untuk 192 hari).
- Suhu memakai koma desimal biasa (`30,9`).
- Muka air, kelembapan, dan hujan rusak: contoh `-4,335,104,895` seharusnya −43,35104895; angka lain terpotong (`-747`, `-104,265`, `4,904,375`).

Aturan pembersihan:
1. Buang baris kosong. Hasil harus tepat 192 baris hari.
2. Suhu: koma dibaca sebagai desimal.
3. Muka air, kelembapan, hujan: hapus semua koma sehingga tersisa deretan digit, lalu letakkan titik desimal di posisi yang membuat nilai masuk **rentang wajar** (di `config.js`): muka air magnitudo 40–115 cm (tanda negatif dipertahankan), kelembapan 10–70 %. Nilai `0` tetap 0.
4. **Curah hujan ambigu**: gunakan satu digit bulat (contoh `5,944,055,944` menjadi 5,944055944). Simpan sebagai konstanta `RAIN_SCALE` di `config.js` agar mudah diganti. Satuan tampil "belum dipastikan".
5. Muka air disimpan dalam **cm**, ditampilkan dalam **meter** (÷100) dan diberi satuan.
6. Sel kosong = hilang. Jangan diisi pada tahap pembersihan.
7. Validasi: bila selisih muka air antar hari berurutan > 10 cm, beri peringatan kualitas. Nilai yang gagal dipulihkan ditandai, **bukan dibuang diam-diam**, dan dilaporkan ke saya.
8. Catat statistik pembersihan (baris dibuang, angka diformat ulang, nilai dipulihkan dengan perkiraan, nilai gagal) dan tampilkan di halaman Metodologi.

Nilai uji yang harus cocok:
- Hari ke-38: muka air ≈ −63,419 cm (−0,634 m), kelembapan ≈ 56,897 %, suhu 32, hujan 0.
- Hari ke-192: muka air ≈ −104,373 cm, kelembapan ≈ 48,253 %, suhu 34,2.
- Hilang asli: suhu 1 (hari 145); muka air, kelembapan, hujan masing-masing 3 (hari 114–116). Suhu pada hari 114–116 **ada**. Bila hasil berbeda, laporkan nilai mentah penyebabnya.

## 5. Imputasi (W2): tiga metode

1. **Interpolasi linier** (wajib).
2. **Rata-rata bergerak**: isi dari rata-rata sampai 3 nilai teramati terdekat di tiap sisi (hanya nilai asli, bukan hasil imputasi). Ukuran jendela di `config.js`.
3. **Spline kubik alami** melalui titik-titik teramati.

Titik imputasi harus selalu bisa dibedakan dari data asli (warna dan bentuk penanda berbeda). Ada pemilih "Metode imputasi" di header: **Otomatis (terbaik)**, Linier, Rata-rata bergerak, Spline. Bawaan: Otomatis. Metode yang dipakai tercetak di setiap buletin.

## 6. Evaluasi (W3)

- Sembunyikan ±10 % nilai teramati **bagian dalam** (titik pertama dan terakhir tidak disembunyikan), acak dengan generator berbenih tetap, **ulang 50 putaran**, rata-ratakan.
- Hitung **RMSE** semua variabel. **MAPE hanya untuk variabel yang tidak bernilai nol** (curah hujan banyak bernilai 0, jadi MAPE-nya tidak dihitung dan itu dicatat sebagai keterbatasan).
- Tampilkan tabel perbandingan tiga metode per variabel dan sebuah grafik batang.
- **Metode terbaik** untuk mode Otomatis = RMSE rata-rata terendah pada **muka air tanah** (variabel inti risiko). Tampilkan alasannya.
- Peringkat metode tidak boleh bergantung pada skala curah hujan.

## 7. Proyeksi (W4)

- Muka air saja, h = 4 langkah, regresi linier dari **7 titik terakhir** (setelah imputasi) sampai akhir edisi.
- Untuk setiap edisi, proyeksi dihitung dari 7 hari terakhir sampai hari terakhir edisi itu (boleh melintasi edisi sebelumnya).
- Jelaskan di Metodologi alasan memilih regresi linier dari 7 titik (selaras satu minggu, sederhana, mudah diaudit) dan keterbatasannya (tren datar menghasilkan proyeksi datar; tidak menangkap hujan mendadak).
- Kelas risiko hari proyeksi hanya memakai kelas dasar muka air (tahap 1), karena kelembapan dan hujan tidak diproyeksikan. Nyatakan ini di layar.

## 8. Klasifikasi risiko (W5)

Semua angka di `config.js`.

| Tahap | Aturan |
|---|---|
| Kelas dasar (muka air, cm) | Rendah ≥ −40 · Sedang −40 sampai −60 · Tinggi −60 sampai −80 · Ekstrem < −80 |
| Naik satu kelas | Kelembapan < 48 % **dan** tanpa hujan ≥ 3 hari berturut-turut |
| Turun satu kelas | Hujan (> 0) terjadi ≥ 2 hari berturut-turut |
| Batas | Hasil dijepit pada Rendah..Ekstrem |

Aturan hujan memakai "ada atau tidak ada hujan" dan jumlah hari berurutan, **bukan angka absolut hujan** (skala belum pasti).

Rekomendasi tindakan, satu kalimat per kelas:
- Rendah: pemantauan rutin.
- Sedang: pantau harian dan periksa kesiapan peralatan pemadam.
- Tinggi: siagakan patroli dan pembasahan lahan, perketat larangan membakar.
- Ekstrem: status siaga penuh, patroli intensif, pembasahan mendesak, koordinasi dengan BPBD/instansi pemadam.

Setiap status menampilkan baris **"Dasar perhitungan"** yang menyebut nilai dan aturan yang dipakai. Aturan lengkap tampil sebagai tabel di Lampiran Metode. Setelah dihitung, laporkan sebaran jumlah hari per kelas. Bila 48 % terbukti kurang cocok dengan sebaran data, usulkan angka lain, jangan ubah diam-diam.

## 9. Buletin mingguan (konsep utama)

- Edisi ke-N mencakup hari 7(N−1)+1 sampai min(7N, 192): 27 edisi penuh dan 1 edisi **parsial** (hari 190–192) berlabel jelas. Total 28 edisi.
- Dataset **tidak memuat tanggal**: gunakan penanda "Minggu ke-N (hari X–Y)". Jangan mengarang tanggal.

Isi satu edisi:
1. Kop: judul, nomor edisi, periode, lokasi (Sabangau, Kalimantan Tengah), pernyataan "bukan alat peringatan resmi".
2. Status minggu ini: kelas tertinggi dan kelas hari terakhir (teks dan warna), tindakan, dasar perhitungan.
3. Ringkasan angka: rata-rata/minimum/maksimum muka air, jumlah hari di bawah −40 cm, total hujan, rata-rata kelembapan dan suhu.
4. Grafik muka air minggu itu dengan garis ambang −40 cm dan penanda titik imputasi.
5. Tabel 7 hari: nilai, penanda imputasi, kelas.
6. Proyeksi 4 langkah beserta kelas.
7. Catatan kualitas data (jumlah nilai imputasi, metode yang dipakai).
8. Kaki: sumber data, metode, nomor edisi.

## 10. Halaman dan navigasi

Navigasi berbasis hash (misal `#/beranda`, `#/edisi/5`, `#/metode`, `#/metodologi`), tanpa server:
- **Beranda**: ringkasan 192 hari, grafik tren, daftar 28 edisi.
- **Buletin**: satu edisi, tombol Cetak/Simpan PDF, navigasi edisi sebelum/sesudah.
- **Lampiran Metode**: perbandingan imputasi (data asli vs imputasi), tabel RMSE/MAPE, tabel aturan klasifikasi.
- **Metodologi dan Keterbatasan** (W6, minimal 150 kata): sumber data, pembersihan CSV beserta statistiknya, metode, asumsi (satuan, skala hujan), keterbatasan, dan pernyataan bukan alat peringatan resmi.

## 11. Cetak (penting untuk konsep ini)

- `print.css` dengan `@media print`, ukuran A4 potret, margin ±15 mm. Sembunyikan navigasi, tombol, dan pemilih metode.
- Cegah grafik dan tabel terpotong (`break-inside: avoid`). Satu edisi paling banyak 2 halaman.
- Warna latar badge risiko harus tercetak (`print-color-adjust: exact`), dan **kelas selalu ditulis dengan teks**, supaya terbaca di cetak hitam-putih.
- Chart.js: matikan animasi, atur ukuran tetap untuk cetak, dan pastikan grafik tampil benar sebelum dialog cetak (ukur ulang atau ubah sementara menjadi gambar). Uji nyata lewat pratinjau cetak.
- Font sistem saja, tanpa font eksternal.

## 12. Tampilan

Mobile-first, responsif dengan CSS Grid/Flexbox dan media query, variabel CSS untuk warna. Nyaman di ponsel dan desktop. Warna kelas: Rendah (hijau), Sedang (kuning), Tinggi (oranye), Ekstrem (merah), dengan kontras teks yang cukup. Semua grafik punya judul, sumbu berlabel dan bersatuan, serta legenda.

## 13. Sumber dan lisensi (untuk README dan Metodologi)

Cantumkan hanya yang benar-benar dipakai:
- Mahdiyasa et al. (2025), Ecological Informatics, doi:10.1016/j.ecoinf.2025.103532 (baseline `peatfr`).
- Taufik et al. (2022), Agricultural and Forest Meteorology.
- Syam'ani (2025), Pemrosesan Citra Penginderaan Jauh Berbasis Python dan Google Earth Engine, Vol. 1: Fundamentals, ULM Press.
- Peraturan Pemerintah No. 57 Tahun 2016 (ambang −0,4 m).
- Chart.js 4.4.1 (MIT).
- Alat bantu AI dipakai dalam pengerjaan (sebutkan, sesuai soal).

## 14. README.md wajib

Konsep yang dipilih, cara menjalankan (server statis lokal, misalnya `python -m http.server`), tangkapan layar (tempat disiapkan pemilik repositori), daftar sumber/pustaka, dan **ringkasan satu halaman**: metode imputasi terbaik beserta nilai RMSE/MAPE **yang benar-benar dihitung aplikasi** (jangan ditulis dari perkiraan), aturan klasifikasi, dan keterbatasan.

## 15. Cara bekerja

Kerjakan bertahap dan lapor setelah tiap tahap (apa yang selesai, bagaimana diuji, apa yang meragukan):
0. Kerangka berkas dan halaman kosong.
1. Pembersih CSV + uji nilai (bagian 4).
2. Imputasi + evaluasi.
3. Klasifikasi + proyeksi.
4. Beranda dan Buletin di layar.
5. Cetak A4.
6. Metodologi, README.
7. Uji akhir.

Jangan lanjut ke tahap berikutnya sebelum tahap sekarang lolos uji. Jalankan secara lokal dengan server statis sederhana.

## 16. Daftar uji sebelum selesai

- 192 baris hari; nilai hilang sesuai bagian 4; nilai uji hari 38 dan 192 cocok.
- Edisi 28 (parsial) tampil tanpa error; semua 28 edisi bisa dibuka lewat tautan hash.
- Cetak A4: grafik dan tabel tidak terpotong; kelas terbaca hitam-putih.
- Nyaman di lebar ponsel (±375 px) dan desktop.
- Tidak ada kunci API atau data pribadi; tidak ada permintaan jaringan ke luar kecuali tidak ada (semua pustaka lokal).
- Semua angka di README berasal dari hasil hitung aplikasi. q