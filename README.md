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
APP_PASSWORD=<kata-sandi> npm start
```

Buka http://localhost:3001, masuk dengan nama `admin` dan kata sandi tadi. Komputer lain di jaringan yang sama bisa membuka `http://<IP komputer ini>:3001`.

`npm start` menolak jalan tanpa `APP_PASSWORD`. Jika hanya dipakai di jaringan internal dan memang tanpa kata sandi, isi `ALLOW_NO_AUTH=1`.

## Deploy ke hosting

Aplikasi ini butuh server Node yang terus berjalan dan **disk permanen** untuk file database SQLite. Karena itu tidak cocok untuk Vercel atau Netlify (servernya tidak permanen dan filenya hilang).

Variabel yang perlu diisi di hosting:

| Variabel | Isi |
| --- | --- |
| `APP_PASSWORD` | Kata sandi masuk aplikasi (wajib) |
| `APP_USER` | Nama pengguna, bawaan `admin` |
| `DB_PATH` | Lokasi database di disk permanen, misal `/data/stok-obat.db` |
| `PORT` | Biasanya diisi otomatis oleh hosting |
| `HOST` | Isi `127.0.0.1` jika di depannya ada Caddy/Nginx di mesin yang sama |

### Railway

1. New Project → Deploy from GitHub repo → pilih repo ini. Railway memakai `Dockerfile` di repo.
2. Di service: tab **Volumes** → tambah volume, mount path `/data`.
3. Tab **Variables**: isi `APP_PASSWORD` (dan `DB_PATH=/data/stok-obat.db` jika tidak memakai Dockerfile).
4. Tab **Settings** → Networking → Generate Domain. Healthcheck path: `/api/health`.

### Render

Web Service dari repo ini (runtime Docker), tambahkan **Persistent Disk** dengan mount path `/data`, lalu isi `APP_PASSWORD`. Persistent disk di Render hanya ada di paket berbayar.

### VPS (Ubuntu, dsb.)

```bash
git clone <repo> stok-obat && cd stok-obat
npm ci && npm run build
APP_PASSWORD=<kata-sandi> DB_PATH=/var/lib/stok-obat/stok-obat.db PORT=3001 npm start
```

Jalankan sebagai layanan (systemd atau pm2) dan pasang HTTPS di depannya (Caddy atau Nginx). Tanpa HTTPS, kata sandi terkirim tanpa enkripsi.

### Memindahkan data ke server

Database lokal tidak ikut ter-push (folder `data/` ada di `.gitignore`). Untuk memindahkannya:

1. Di aplikasi lokal: **Referensi → Unduh backup data (JSON)**.
2. Di aplikasi yang sudah online: **Referensi → Pulihkan dari file backup**, pilih file tadi.

## Menjalankan saat mengembangkan

```bash
npm run dev
```

Buka http://localhost:5173. Tampilan diperbarui otomatis saat kode diubah; API berjalan di port 3001.

## Data

- Database: `data/stok-obat.db`. Salin file ini (saat server mati) untuk backup, atau unduh backup JSON dari halaman Referensi.
- Ekspor ke Excel: tombol **Ekspor Excel** di Data Obat, Obat Masuk, Obat Keluar, dan Stock Opname mengekspor isi halaman sesuai filter. **Referensi → Ekspor semua data (Excel)** mengekspor semuanya dalam format template, sehingga bisa diimpor ulang dengan perintah di bawah.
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
