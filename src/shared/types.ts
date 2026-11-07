// Tipe dan aturan bisnis yang dipakai bersama oleh server dan tampilan.

export type StatusStok = "BELUM_DIISI" | "HABIS" | "KRITIS" | "MENIPIS" | "AMAN";
export type StatusEd = "EXPIRED" | "ED30" | "ED60" | "ED90" | "AMAN";

export interface Obat {
  id: number;
  kode: string;
  nama: string;
  kategori: string;
  satuan: string;
  harga: number;
  stok_min: number;
  stok_awal: number | null;
  aktif: boolean;
  total_masuk: number;
  total_keluar: number;
  stok: number;
  nilai: number;
  status: StatusStok;
  jumlah_transaksi: number;
}

export type ObatInput = Pick<Obat, "kode" | "nama" | "kategori" | "satuan" | "harga" | "stok_min" | "stok_awal" | "aktif">;

export interface Masuk {
  id: number;
  tanggal: string;
  no_faktur: string;
  supplier: string;
  obat_id: number;
  kode: string;
  nama: string;
  satuan: string;
  batch: string;
  ed: string | null;
  jumlah: number;
  harga_beli: number;
  total: number;
  keterangan: string;
}
export type MasukInput = Pick<Masuk, "tanggal" | "no_faktur" | "supplier" | "obat_id" | "batch" | "ed" | "jumlah" | "harga_beli" | "keterangan">;

export interface Keluar {
  id: number;
  tanggal: string;
  no_bukti: string;
  pasien: string;
  obat_id: number;
  kode: string;
  nama: string;
  satuan: string;
  jumlah: number;
  harga: number;
  total: number;
  keterangan: string;
}
export type KeluarInput = Pick<Keluar, "tanggal" | "no_bukti" | "pasien" | "obat_id" | "jumlah" | "keterangan"> & {
  harga?: number;
};

export interface SoBatch {
  id: number;
  tanggal: string;
  obat_id: number;
  rak: string;
  batch: string;
  ed: string | null;
  fisik: number;
  keterangan: string;
  sisa_hari: number | null;
  status_ed: StatusEd | null;
}
export type SoInput = Pick<SoBatch, "tanggal" | "obat_id" | "rak" | "batch" | "ed" | "fisik" | "keterangan">;

export interface SoGroup {
  obat_id: number;
  kode: string;
  nama: string;
  satuan: string;
  harga: number;
  stok_sistem: number;
  total_fisik: number;
  selisih: number;
  nilai_selisih: number;
  batches: SoBatch[];
}

export interface SoSesi {
  tanggal: string;
  jumlah_baris: number;
  jumlah_obat: number;
  jumlah_selisih: number;
}

export interface ReferensiItem {
  id: number;
  jenis: JenisReferensi;
  nilai: string;
}
export type JenisReferensi = "kategori" | "satuan" | "keterangan" | "rak" | "supplier";
export type Referensi = Record<JenisReferensi, ReferensiItem[]>;

export interface RiwayatKode {
  id: number;
  obat_id: number;
  nama: string;
  kode_lama: string;
  kode_baru: string;
  waktu: string;
}

export interface EdItem {
  sumber: "SO" | "Masuk";
  tanggal: string;
  kode: string;
  nama: string;
  rak: string;
  batch: string;
  ed: string;
  jumlah: number;
  sisa_hari: number;
  status_ed: StatusEd;
}

export interface Dashboard {
  periode: { dari: string; sampai: string };
  persediaan: {
    total_nilai: number;
    jumlah_item: number;
    total_unit: number;
    kritis: number;
    habis: number;
    belum_diisi: number;
    per_kategori: { kategori: string; nilai: number; item: number }[];
  };
  keluar: { unit: number; nilai: number; transaksi: number };
  masuk: { unit: number; nilai: number };
  bulanan: { bulan: string; keluar: number; masuk: number }[];
  so: {
    tanggal: string | null;
    obat_selisih: number;
    nilai_kurang: number;
    nilai_lebih: number;
    per_keterangan: { keterangan: string; baris: number }[];
  };
  ed: EdItem[];
  stok_rendah: Pick<Obat, "id" | "kode" | "nama" | "satuan" | "stok" | "stok_min" | "status">[];
}

export const LABEL_STOK: Record<StatusStok, string> = {
  HABIS: "Habis", KRITIS: "Kritis", MENIPIS: "Menipis", AMAN: "Aman", BELUM_DIISI: "Isi stok awal",
};

export const LABEL_ED: Record<StatusEd, string> = {
  EXPIRED: "Expired", ED30: "≤ 30 hari", ED60: "≤ 60 hari", ED90: "≤ 90 hari", AMAN: "Aman",
};

export function statusStok(stokAwal: number | null, stok: number, stokMin: number): StatusStok {
  if (stokAwal === null) return "BELUM_DIISI";
  if (stok <= 0) return "HABIS";
  if (stok < stokMin) return "KRITIS";
  if (stok <= stokMin * 1.2) return "MENIPIS";
  return "AMAN";
}

export function statusEd(sisaHari: number): StatusEd {
  if (sisaHari < 0) return "EXPIRED";
  if (sisaHari <= 30) return "ED30";
  if (sisaHari <= 60) return "ED60";
  if (sisaHari <= 90) return "ED90";
  return "AMAN";
}

/** Tanggal lokal hari ini, format YYYY-MM-DD. */
export function hariIni(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Selisih hari antara dua tanggal YYYY-MM-DD (b − a). */
export function selisihHari(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);
}
