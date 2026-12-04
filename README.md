# Celengan

Aplikasi keuangan pribadi (PWA): kartu & e-wallet, catat transaksi, statistik pengeluaran, anggaran per siklus gajian, tagihan & cicilan, kekayaan bersih, dan target tabungan. Semua data disimpan di HP (localStorage), tanpa server.

## Menjalankan di PC

```powershell
npm install
npm run dev        # mode pengembangan, http://localhost:5173
npm run build      # hasil siap pakai di folder dist/
npm run preview    # menyajikan dist/ di http://localhost:4173
```

## Memasang di HP Android

**Lewat kabel USB (tanpa internet, tanpa hosting):**

1. Aktifkan *USB debugging* di HP, sambungkan ke PC.
2. Di PC: `npm run build`, lalu `npm run preview`.
3. Di terminal lain: `adb reverse tcp:4173 tcp:4173`
4. Di Chrome HP buka `http://localhost:4173` → menu ⋮ → **Instal aplikasi**.
5. Setelah terpasang, aplikasi jalan offline tanpa PC. Untuk update, ulangi langkah 2–4 lalu buka aplikasinya sekali.

**Lewat hosting statis (GitHub Pages / Netlify / Cloudflare Pages):** unggah isi folder `dist/`, buka alamatnya di Chrome HP, lalu **Instal aplikasi**. Hanya kode yang diunggah; datamu tetap di HP.

## Fitur khas

- Tempel SMS/notifikasi bank → nominal, merchant, kategori, dan kartu terisi otomatis. Setelah terpasang, Celengan juga muncul di menu **Bagikan** Android.
- Siklus anggaran mengikuti tanggal gajian (mis. tgl 25), lengkap dengan "aman dibelanjakan per hari".
- Desain kartu orisinal (Kawung, Mega Mendung, Senja, dll.) atau foto kartu sendiri.
- Kalender tagihan, cicilan dengan hitungan ke-n dari total, peta pengeluaran harian.
- Multi mata uang dengan kurs manual atau diperbarui dari internet, harga emas per gram.
- Cadangkan/pulihkan data (.json) dan ekspor CSV.

`npm run icons` membuat ulang ikon PNG dari bentuk yang sama dengan `public/icon.svg`.
