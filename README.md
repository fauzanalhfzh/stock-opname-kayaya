# Stok Obat (versi web)

Aplikasi stok dan stock opname obat untuk apotek/klinik. Versi web dari `Stock_Opname_Obat.xlsx`.

- Frontend: React, TanStack Router, TanStack Query, TanStack Table (Vite)
- Backend: Node.js + Hono, database SQLite bawaan Node (`data/stok-obat.db`)

## Kebutuhan

Node.js 24 atau lebih baru.

## Menjalankan untuk dipakai sehari-hari

```bash
npm install
npm run build
npm start
```

Buka http://localhost:3001. Komputer lain di jaringan yang sama bisa membuka `http://<IP komputer ini>:3001`.

## Menjalankan saat mengembangkan

```bash
npm run dev
```

Buka http://localhost:5173. Tampilan diperbarui otomatis saat kode diubah; API berjalan di port 3001.

## Data

- Database: `data/stok-obat.db`. Salin file ini (saat server mati) untuk backup, atau unduh backup JSON dari halaman Referensi.
- Impor dari file Excel template Stock Opname Obat: `npm run import:excel -- "<file.xlsx>"`
  - `--uji` cek dulu tanpa menyimpan; `--paksa` kosongkan obat dan transaksi lama (salinan lama disimpan di `data/`)
  - `--lewati=Keluar!2` lewati baris tertentu; `--jumlah=Keluar!4=1` isi jumlah yang kosong
  - Kode lama di transaksi diterjemahkan lewat tabel Ganti Kode di sheet Referensi.
- Isi data contoh ke database kosong: `npm run seed:contoh`
- Hapus semua obat dan transaksi lalu isi ulang data contoh: `npm run seed:contoh -- --paksa`
- Mulai dari nol: matikan server, hapus folder `data`, lalu jalankan lagi.

Pengaturan lewat variabel lingkungan: `API_PORT` (bawaan 3001) dan `DB_PATH` (bawaan `data/stok-obat.db`).

## Aturan perhitungan

- Stok = stok awal + total obat masuk − total obat keluar.
- Status stok: Habis (≤ 0), Kritis (< minimal), Menipis (≤ 120% minimal), Aman. Obat tanpa stok awal berstatus "Isi stok awal" dan tidak ikut peringatan.
- Stock opname: stok sistem dihitung per obat sampai tanggal SO (stok awal + masuk − keluar s/d tanggal itu). Selisih = total fisik semua batch − stok sistem.
- Peringatan kadaluarsa diambil dari batch di SO terakhir dan obat masuk setelah SO itu.
- Harga obat keluar dicatat saat transaksi, jadi mengubah harga di Data Obat tidak mengubah penjualan lama.
- Transaksi menyimpan ID obat, jadi kode obat bisa diganti kapan saja. Setiap penggantian dicatat di Referensi, dan kode lama tidak bisa dipakai obat lain.

## Belum ada

- Login dan hak akses per petugas. Siapa pun yang bisa membuka alamatnya bisa mengubah data, jadi jalankan hanya di jaringan internal.
