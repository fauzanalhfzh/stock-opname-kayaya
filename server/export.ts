// Ekspor data ke file Excel. Posisi kolom mengikuti template "Stock Opname & Manajemen Stok Obat"
// supaya file hasil ekspor lengkap bisa diimpor ulang dengan `npm run import:excel`.
import ExcelJS from "exceljs";
import * as repo from "./repo.ts";
import { hariIni, LABEL_ED, LABEL_STOK, type Obat, type StatusStok } from "../src/shared/types.ts";

const RP = '"Rp "#,##0;-"Rp "#,##0;"-"';
const NUM = "#,##0";
const TGL = "dd/mm/yyyy";

/** Tanggal YYYY-MM-DD sebagai tanggal Excel asli (exceljs menulis waktu UTC). */
const tgl = (s: string | null | undefined) => {
  if (!s) return null;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

interface Kolom { col: string; header: string; width: number; fmt?: string }
type Isi = string | number | Date | null;

function sheet(wb: ExcelJS.Workbook, nama: string, kolom: Kolom[], rows: Record<string, Isi>[]) {
  const ws = wb.addWorksheet(nama, { views: [{ state: "frozen", ySplit: 1 }] });
  for (const k of kolom) {
    const c = ws.getColumn(k.col);
    c.width = k.width;
    if (k.fmt) c.numFmt = k.fmt;
    const h = ws.getCell(`${k.col}1`);
    h.value = k.header;
    h.font = { bold: true, color: { argb: "FFFFFFFF" } };
    h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E78" } };
    h.alignment = { vertical: "middle", wrapText: true };
  }
  ws.getRow(1).height = 30;
  rows.forEach((r, i) => {
    for (const k of kolom) {
      const v = r[k.col];
      if (v !== undefined && v !== null && v !== "") ws.getCell(`${k.col}${i + 2}`).value = v;
    }
  });
  const kiri = kolom[0].col;
  const kanan = kolom.at(-1)!.col;
  ws.autoFilter = `${kiri}1:${kanan}1`;
  return ws;
}

// ------------------------------------------------------------------ sheet per jenis data

function sheetObat(wb: ExcelJS.Workbook, obat: Obat[]) {
  sheet(wb, "Master", [
    { col: "A", header: "Kode Obat", width: 12 },
    { col: "B", header: "Nama Obat", width: 30 },
    { col: "C", header: "Kategori", width: 20 },
    { col: "D", header: "Satuan", width: 10 },
    { col: "E", header: "Harga Satuan (Rp)", width: 16, fmt: RP },
    { col: "F", header: "Stok Minimal", width: 12, fmt: NUM },
    { col: "G", header: "Stok Awal", width: 11, fmt: NUM },
    { col: "H", header: "Total Masuk", width: 12, fmt: NUM },
    { col: "I", header: "Total Keluar", width: 12, fmt: NUM },
    { col: "J", header: "Stok Sistem", width: 12, fmt: NUM },
    { col: "K", header: "Nilai Persediaan (Rp)", width: 20, fmt: RP },
    { col: "L", header: "Status Stok", width: 14 },
    { col: "M", header: "Aktif", width: 8 },
  ], obat.map((o) => ({
    A: o.kode, B: o.nama, C: o.kategori, D: o.satuan, E: o.harga, F: o.stok_min, G: o.stok_awal,
    H: o.total_masuk, I: o.total_keluar, J: o.stok, K: o.nilai, L: LABEL_STOK[o.status], M: o.aktif ? "Ya" : "Tidak",
  })));
}

function sheetMasuk(wb: ExcelJS.Workbook, dari?: string, sampai?: string) {
  // Diurutkan dari yang terlama, seperti buku catatan.
  const rows = repo.daftarMasuk(dari, sampai).reverse();
  sheet(wb, "Masuk", [
    { col: "A", header: "Tanggal Terima", width: 14, fmt: TGL },
    { col: "B", header: "No. Faktur / Surat Jalan", width: 22 },
    { col: "C", header: "Supplier / PBF", width: 24 },
    { col: "D", header: "Kode Obat", width: 12 },
    { col: "E", header: "Nama Obat", width: 30 },
    { col: "F", header: "Nomor Batch", width: 13 },
    { col: "G", header: "Tanggal Kadaluarsa", width: 14, fmt: TGL },
    { col: "H", header: "Jumlah Masuk", width: 12, fmt: NUM },
    { col: "I", header: "Harga Beli Satuan (Rp)", width: 18, fmt: RP },
    { col: "J", header: "Total Pembelian (Rp)", width: 18, fmt: RP },
    { col: "K", header: "Keterangan", width: 28 },
  ], rows.map((m) => ({
    A: tgl(m.tanggal), B: m.no_faktur, C: m.supplier, D: m.kode, E: m.nama, F: m.batch, G: tgl(m.ed),
    H: m.jumlah, I: m.harga_beli, J: m.total, K: m.keterangan,
  })));
  return rows.length;
}

function sheetKeluar(wb: ExcelJS.Workbook, dari?: string, sampai?: string) {
  const rows = repo.daftarKeluar(dari, sampai).reverse();
  sheet(wb, "Keluar", [
    { col: "A", header: "Tanggal Pembelian", width: 14, fmt: TGL },
    { col: "B", header: "No. Bukti Transaksi / Struk", width: 22 },
    { col: "C", header: "Nama Pasien", width: 22 },
    { col: "D", header: "Kode Obat", width: 12 },
    { col: "E", header: "Nama Obat", width: 30 },
    { col: "F", header: "Jumlah Keluar", width: 12, fmt: NUM },
    { col: "G", header: "Harga Satuan (Rp)", width: 16, fmt: RP },
    { col: "H", header: "Total Harga (Rp)", width: 16, fmt: RP },
    { col: "I", header: "Keterangan / Catatan", width: 28 },
  ], rows.map((k) => ({
    A: tgl(k.tanggal), B: k.no_bukti, C: k.pasien, D: k.kode, E: k.nama, F: k.jumlah, G: k.harga, H: k.total, I: k.keterangan,
  })));
  return rows.length;
}

function sheetSo(wb: ExcelJS.Workbook, tanggalList: string[]) {
  const rows: Record<string, Isi>[] = [];
  for (const t of [...tanggalList].sort())
    for (const g of repo.grupSo(t))
      g.batches.forEach((b, i) => {
        // Stok sistem dan selisih per obat hanya di baris batch pertama, supaya jumlah kolomnya tidak dobel.
        const utama = i === 0;
        rows.push({
          A: tgl(b.tanggal), B: g.kode, C: g.nama, D: b.rak, E: b.batch, F: tgl(b.ed),
          G: utama ? g.stok_sistem : null, H: b.fisik, I: utama ? g.selisih : null, J: utama ? g.nilai_selisih : null,
          K: b.keterangan, L: b.sisa_hari, M: b.status_ed ? LABEL_ED[b.status_ed] : null,
        });
      });
  sheet(wb, "SO", [
    { col: "A", header: "Tanggal SO", width: 12, fmt: TGL },
    { col: "B", header: "Kode Obat", width: 12 },
    { col: "C", header: "Nama Obat", width: 28 },
    { col: "D", header: "Lokasi Rak", width: 11 },
    { col: "E", header: "Nomor Batch", width: 13 },
    { col: "F", header: "Tanggal Kadaluarsa", width: 14, fmt: TGL },
    { col: "G", header: "Stok Sistem", width: 11, fmt: NUM },
    { col: "H", header: "Stok Fisik", width: 10, fmt: NUM },
    { col: "I", header: "Selisih / Varian", width: 11, fmt: NUM },
    { col: "J", header: "Total Nilai Selisih (Rp)", width: 18, fmt: RP },
    { col: "K", header: "Keterangan", width: 12 },
    { col: "L", header: "Sisa Hari ED", width: 10, fmt: NUM },
    { col: "M", header: "Status ED", width: 12 },
  ], rows);
  return rows.length;
}

function sheetReferensi(wb: ExcelJS.Workbook) {
  const ref = repo.daftarReferensi();
  const riwayat = repo.riwayatKode().reverse();
  const daftar: Record<string, string[]> = {
    A: ref.kategori.map((r) => r.nilai), C: ref.satuan.map((r) => r.nilai), E: ref.keterangan.map((r) => r.nilai),
    G: ref.rak.map((r) => r.nilai), I: ref.supplier.map((r) => r.nilai),
    K: riwayat.map((r) => r.kode_lama), L: riwayat.map((r) => r.kode_baru), M: riwayat.map((r) => r.waktu),
  };
  const n = Math.max(...Object.values(daftar).map((d) => d.length));
  const rows = Array.from({ length: n }, (_, i) => Object.fromEntries(Object.entries(daftar).map(([c, d]) => [c, d[i] ?? null])));
  // Kolom B, D, F, H, J sengaja kosong agar posisinya sama dengan template.
  sheet(wb, "Referensi", [
    { col: "A", header: "Kategori", width: 22 },
    { col: "B", header: "", width: 2 },
    { col: "C", header: "Satuan", width: 14 },
    { col: "D", header: "", width: 2 },
    { col: "E", header: "Keterangan SO", width: 16 },
    { col: "F", header: "", width: 2 },
    { col: "G", header: "Lokasi Rak", width: 14 },
    { col: "H", header: "", width: 2 },
    { col: "I", header: "Supplier / PBF", width: 24 },
    { col: "J", header: "", width: 2 },
    { col: "K", header: "Kode Lama", width: 14 },
    { col: "L", header: "Kode Baru", width: 14 },
    { col: "M", header: "Waktu Ganti Kode", width: 20 },
  ], rows);
}

function sheetInfo(wb: ExcelJS.Workbook, baris: [string, string | number][]) {
  const ws = wb.addWorksheet("Info");
  ws.getColumn("A").width = 26;
  ws.getColumn("B").width = 80;
  ws.getCell("A1").value = "Ekspor data Stok Obat";
  ws.getCell("A1").font = { bold: true, size: 14 };
  baris.forEach(([k, v], i) => {
    ws.getCell(`A${i + 3}`).value = k;
    ws.getCell(`A${i + 3}`).font = { bold: true };
    ws.getCell(`B${i + 3}`).value = v;
    ws.getCell(`B${i + 3}`).alignment = { wrapText: true, vertical: "top" };
  });
}

// ------------------------------------------------------------------ ekspor yang dipanggil rute

export interface HasilEkspor { nama: string; isi: Buffer }

/** `jenis` yang sudah memuat tanggal (sesi SO, periode) tidak ditambah tanggal ekspor lagi. */
async function selesai(wb: ExcelJS.Workbook, jenis: string, tanggalEkspor = true): Promise<HasilEkspor> {
  const nama = `stok-obat-${jenis}${tanggalEkspor ? `-${hariIni()}` : ""}.xlsx`;
  return { nama, isi: Buffer.from(await wb.xlsx.writeBuffer()) };
}

function bukuBaru() {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Stok Obat";
  wb.created = new Date();
  return wb;
}

export async function eksporLengkap() {
  const wb = bukuBaru();
  const obat = repo.daftarObat();
  const sesi = repo.sesiSo();
  const nSo = sesi.reduce((s, x) => s + x.jumlah_baris, 0);
  // Sheet Info dibuat pertama supaya menjadi sheet paling depan.
  sheetInfo(wb, [
    ["Tanggal ekspor", hariIni()],
    ["Isi", `${obat.length} obat, ${repo.daftarMasuk().length} obat masuk, ${repo.daftarKeluar().length} obat keluar, ${nSo} baris stock opname (${sesi.length} sesi)`],
    ["Nilai angka", "Semua angka adalah nilai saat ekspor, bukan rumus."],
    ["Impor ulang", 'File ini berformat template Stock Opname Obat dan bisa diimpor ulang: npm run import:excel -- "<file>.xlsx"'],
  ]);
  sheetObat(wb, obat);
  sheetMasuk(wb);
  sheetKeluar(wb);
  sheetSo(wb, sesi.map((s) => s.tanggal));
  sheetReferensi(wb);
  return selesai(wb, "lengkap");
}

export async function eksporObat(f: { cari?: string; status?: string; nonaktif?: boolean }) {
  const cari = f.cari?.trim().toLowerCase() ?? "";
  const obat = repo.daftarObat().filter((o) =>
    (f.nonaktif || o.aktif) &&
    (!f.status || o.status === (f.status as StatusStok)) &&
    (!cari || `${o.kode} ${o.nama} ${o.kategori}`.toLowerCase().includes(cari)),
  );
  const wb = bukuBaru();
  sheetObat(wb, obat);
  return selesai(wb, "data-obat");
}

export async function eksporMasuk(dari?: string, sampai?: string) {
  const wb = bukuBaru();
  sheetMasuk(wb, dari, sampai);
  const periode = dari || sampai;
  return selesai(wb, periode ? `obat-masuk-${dari || "awal"}-sd-${sampai || hariIni()}` : "obat-masuk", !periode);
}

export async function eksporKeluar(dari?: string, sampai?: string) {
  const wb = bukuBaru();
  sheetKeluar(wb, dari, sampai);
  const periode = dari || sampai;
  return selesai(wb, periode ? `obat-keluar-${dari || "awal"}-sd-${sampai || hariIni()}` : "obat-keluar", !periode);
}

export async function eksporSo(tanggal: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) throw new repo.InputError("Tanggal SO tidak valid.");
  const wb = bukuBaru();
  sheetSo(wb, [tanggal]);
  return selesai(wb, `stock-opname-${tanggal}`, false);
}
