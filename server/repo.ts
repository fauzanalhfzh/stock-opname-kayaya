import { db, tx, JENIS_REFERENSI } from "./db.ts";
import {
  hariIni, selisihHari, statusEd, statusStok,
  type Dashboard, type EdItem, type JenisReferensi, type Keluar, type KeluarInput, type Masuk, type MasukInput,
  type Obat, type ObatInput, type Referensi, type ReferensiItem, type RiwayatKode, type SoBatch, type SoGroup,
  type SoInput, type SoSesi,
} from "../src/shared/types.ts";

/** Kesalahan input yang ditampilkan apa adanya ke pengguna (HTTP 400/404/409). */
export class InputError extends Error {
  status: 400 | 404 | 409;
  constructor(message: string, status: 400 | 404 | 409 = 400) {
    super(message);
    this.status = status;
  }
}

type Row = Record<string, unknown>;
const all = <T>(sql: string, ...p: (string | number | null)[]) => db.prepare(sql).all(...p) as T[];
const get = <T>(sql: string, ...p: (string | number | null)[]) => db.prepare(sql).get(...p) as T | undefined;
const run = (sql: string, ...p: (string | number | null)[]) => db.prepare(sql).run(...p);

// ------------------------------------------------------------------ validasi

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function teks(v: unknown, nama: string, { wajib = false, maks = 120 } = {}): string {
  const s = typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
  if (wajib && !s) throw new InputError(`${nama} wajib diisi.`);
  if (s.length > maks) throw new InputError(`${nama} maksimal ${maks} karakter.`);
  return s;
}

function bulat(v: unknown, nama: string, { min = 0, boleh_kosong = false } = {}): number | null {
  if ((v === null || v === undefined || v === "") && boleh_kosong) return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isInteger(n)) throw new InputError(`${nama} harus angka bulat.`);
  if (n < min) throw new InputError(`${nama} minimal ${min}.`);
  return n;
}

function tanggal(v: unknown, nama: string, { wajib = true, bolehNanti = false } = {}): string | null {
  const s = teks(v, nama, { wajib });
  if (!s) return null;
  if (!ISO.test(s) || Number.isNaN(Date.parse(s))) throw new InputError(`${nama} tidak valid.`);
  if (!bolehNanti && s > hariIni()) throw new InputError(`${nama} tidak boleh setelah hari ini.`);
  return s;
}

function obatAda(id: unknown): number {
  const n = bulat(id, "Obat", { min: 1 })!;
  if (!get("SELECT id FROM obat WHERE id = ?", n)) throw new InputError("Obat tidak ditemukan. Pilih dari daftar.");
  return n;
}

function adaBaris(tabel: string, id: number) {
  if (!get(`SELECT id FROM ${tabel} WHERE id = ?`, id)) throw new InputError("Data tidak ditemukan.", 404);
}

// ------------------------------------------------------------------ obat

const OBAT_SQL = `
SELECT o.*,
  COALESCE(m.q, 0) AS total_masuk,
  COALESCE(k.q, 0) AS total_keluar,
  COALESCE(m.n, 0) + COALESCE(k.n, 0) + COALESCE(s.n, 0) AS jumlah_transaksi
FROM obat o
LEFT JOIN (SELECT obat_id, SUM(jumlah) q, COUNT(*) n FROM masuk GROUP BY obat_id) m ON m.obat_id = o.id
LEFT JOIN (SELECT obat_id, SUM(jumlah) q, COUNT(*) n FROM keluar GROUP BY obat_id) k ON k.obat_id = o.id
LEFT JOIN (SELECT obat_id, COUNT(*) n FROM so GROUP BY obat_id) s ON s.obat_id = o.id
`;

function keObat(r: Row): Obat {
  const stokAwal = r.stok_awal as number | null;
  const stok = (stokAwal ?? 0) + (r.total_masuk as number) - (r.total_keluar as number);
  return {
    id: r.id as number,
    kode: r.kode as string,
    nama: r.nama as string,
    kategori: r.kategori as string,
    satuan: r.satuan as string,
    harga: r.harga as number,
    stok_min: r.stok_min as number,
    stok_awal: stokAwal,
    aktif: r.aktif === 1,
    total_masuk: r.total_masuk as number,
    total_keluar: r.total_keluar as number,
    stok,
    nilai: stok * (r.harga as number),
    status: statusStok(stokAwal, stok, r.stok_min as number),
    jumlah_transaksi: r.jumlah_transaksi as number,
  };
}

export function daftarObat(): Obat[] {
  return all<Row>(`${OBAT_SQL} ORDER BY o.kode`).map(keObat);
}

function satuObat(id: number): Obat {
  const r = get<Row>(`${OBAT_SQL} WHERE o.id = ?`, id);
  if (!r) throw new InputError("Obat tidak ditemukan.", 404);
  return keObat(r);
}

function bersihkanObat(b: Partial<ObatInput>, idSendiri?: number) {
  const kode = teks(b.kode, "Kode Obat", { wajib: true, maks: 20 }).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(kode))
    throw new InputError("Kode Obat hanya boleh huruf, angka, dan tanda -, contoh OBT-0001.");
  const bentrok = get<{ id: number }>("SELECT id FROM obat WHERE kode = ? AND id IS NOT ?", kode, idSendiri ?? null);
  if (bentrok) throw new InputError(`Kode ${kode} sudah dipakai obat lain.`, 409);
  const lama = get<{ nama: string }>(
    `SELECT o.nama FROM riwayat_kode r JOIN obat o ON o.id = r.obat_id WHERE r.kode_lama = ? AND r.obat_id IS NOT ?`,
    kode, idSendiri ?? null,
  );
  if (lama) throw new InputError(`Kode ${kode} pernah dipakai ${lama.nama}. Pakai kode lain supaya riwayat tidak tercampur.`, 409);
  return {
    kode,
    nama: teks(b.nama, "Nama Obat", { wajib: true }),
    kategori: teks(b.kategori, "Kategori", { wajib: true, maks: 60 }),
    satuan: teks(b.satuan, "Satuan", { wajib: true, maks: 30 }),
    harga: bulat(b.harga, "Harga Satuan")!,
    stok_min: bulat(b.stok_min, "Stok Minimal")!,
    stok_awal: bulat(b.stok_awal, "Stok Awal", { boleh_kosong: true }),
    aktif: b.aktif === false ? 0 : 1,
  };
}

export function tambahObat(b: Partial<ObatInput>): Obat {
  const o = bersihkanObat(b);
  const r = run(
    "INSERT INTO obat (kode, nama, kategori, satuan, harga, stok_min, stok_awal, aktif) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    o.kode, o.nama, o.kategori, o.satuan, o.harga, o.stok_min, o.stok_awal, o.aktif,
  );
  return satuObat(Number(r.lastInsertRowid));
}

export function ubahObat(id: number, b: Partial<ObatInput>): Obat {
  const lama = satuObat(id);
  const o = bersihkanObat(b, id);
  tx(() => {
    run(
      "UPDATE obat SET kode = ?, nama = ?, kategori = ?, satuan = ?, harga = ?, stok_min = ?, stok_awal = ?, aktif = ? WHERE id = ?",
      o.kode, o.nama, o.kategori, o.satuan, o.harga, o.stok_min, o.stok_awal, o.aktif, id,
    );
    // Transaksi menyimpan id obat, jadi ganti kode cukup dicatat di riwayat.
    if (lama.kode !== o.kode) run("INSERT INTO riwayat_kode (obat_id, kode_lama, kode_baru) VALUES (?, ?, ?)", id, lama.kode, o.kode);
  });
  return satuObat(id);
}

export function hapusObat(id: number) {
  const o = satuObat(id);
  if (o.jumlah_transaksi > 0)
    throw new InputError(`${o.nama} sudah punya ${o.jumlah_transaksi} transaksi. Nonaktifkan saja supaya riwayatnya tetap ada.`, 409);
  tx(() => {
    run("DELETE FROM riwayat_kode WHERE obat_id = ?", id);
    run("DELETE FROM obat WHERE id = ?", id);
  });
}

export function riwayatKode(): RiwayatKode[] {
  return all<RiwayatKode>(
    "SELECT r.id, r.obat_id, o.nama, r.kode_lama, r.kode_baru, r.waktu FROM riwayat_kode r JOIN obat o ON o.id = r.obat_id ORDER BY r.id DESC",
  );
}

// ------------------------------------------------------------------ masuk

function filterPeriode(kolom: string, dari?: string, sampai?: string) {
  const w: string[] = [];
  const p: string[] = [];
  if (dari && ISO.test(dari)) { w.push(`${kolom} >= ?`); p.push(dari); }
  if (sampai && ISO.test(sampai)) { w.push(`${kolom} <= ?`); p.push(sampai); }
  return { where: w.length ? `WHERE ${w.join(" AND ")}` : "", params: p };
}

export function daftarMasuk(dari?: string, sampai?: string): Masuk[] {
  const f = filterPeriode("m.tanggal", dari, sampai);
  return all<Masuk>(
    `SELECT m.*, o.kode, o.nama, o.satuan, m.jumlah * m.harga_beli AS total
     FROM masuk m JOIN obat o ON o.id = m.obat_id ${f.where} ORDER BY m.tanggal DESC, m.id DESC`,
    ...f.params,
  );
}

function bersihkanMasuk(b: Partial<MasukInput>) {
  return {
    tanggal: tanggal(b.tanggal, "Tanggal Terima")!,
    no_faktur: teks(b.no_faktur, "No. Faktur", { maks: 60 }),
    supplier: teks(b.supplier, "Supplier", { maks: 80 }),
    obat_id: obatAda(b.obat_id),
    batch: teks(b.batch, "Nomor Batch", { maks: 40 }),
    ed: tanggal(b.ed, "Tanggal Kadaluarsa", { wajib: false, bolehNanti: true }),
    jumlah: bulat(b.jumlah, "Jumlah Masuk", { min: 1 })!,
    harga_beli: bulat(b.harga_beli ?? 0, "Harga Beli")!,
    keterangan: teks(b.keterangan, "Keterangan", { maks: 200 }),
  };
}

export function simpanMasuk(b: Partial<MasukInput>, id?: number) {
  const m = bersihkanMasuk(b);
  const v = [m.tanggal, m.no_faktur, m.supplier, m.obat_id, m.batch, m.ed, m.jumlah, m.harga_beli, m.keterangan];
  if (id) {
    adaBaris("masuk", id);
    run("UPDATE masuk SET tanggal=?, no_faktur=?, supplier=?, obat_id=?, batch=?, ed=?, jumlah=?, harga_beli=?, keterangan=? WHERE id=?", ...v, id);
    return id;
  }
  return Number(run("INSERT INTO masuk (tanggal, no_faktur, supplier, obat_id, batch, ed, jumlah, harga_beli, keterangan) VALUES (?,?,?,?,?,?,?,?,?)", ...v).lastInsertRowid);
}

// ------------------------------------------------------------------ keluar

export function daftarKeluar(dari?: string, sampai?: string): Keluar[] {
  const f = filterPeriode("k.tanggal", dari, sampai);
  return all<Keluar>(
    `SELECT k.*, o.kode, o.nama, o.satuan, k.jumlah * k.harga AS total
     FROM keluar k JOIN obat o ON o.id = k.obat_id ${f.where} ORDER BY k.tanggal DESC, k.id DESC`,
    ...f.params,
  );
}

export function simpanKeluar(b: Partial<KeluarInput>, id?: number) {
  const obat_id = obatAda(b.obat_id);
  // Harga dicatat saat transaksi, supaya perubahan harga di Master tidak mengubah penjualan lama.
  const hargaMaster = get<{ harga: number }>("SELECT harga FROM obat WHERE id = ?", obat_id)!.harga;
  const k = {
    tanggal: tanggal(b.tanggal, "Tanggal")!,
    no_bukti: teks(b.no_bukti, "No. Bukti", { maks: 60 }),
    pasien: teks(b.pasien, "Nama Pasien", { maks: 80 }),
    obat_id,
    jumlah: bulat(b.jumlah, "Jumlah Keluar", { min: 1 })!,
    harga: b.harga === undefined || b.harga === null ? hargaMaster : bulat(b.harga, "Harga Satuan")!,
    keterangan: teks(b.keterangan, "Keterangan", { maks: 200 }),
  };
  const v = [k.tanggal, k.no_bukti, k.pasien, k.obat_id, k.jumlah, k.harga, k.keterangan];
  if (id) {
    adaBaris("keluar", id);
    run("UPDATE keluar SET tanggal=?, no_bukti=?, pasien=?, obat_id=?, jumlah=?, harga=?, keterangan=? WHERE id=?", ...v, id);
    return id;
  }
  return Number(run("INSERT INTO keluar (tanggal, no_bukti, pasien, obat_id, jumlah, harga, keterangan) VALUES (?,?,?,?,?,?,?)", ...v).lastInsertRowid);
}

export function hapusBaris(tabel: "masuk" | "keluar" | "so", id: number) {
  adaBaris(tabel, id);
  run(`DELETE FROM ${tabel} WHERE id = ?`, id);
}

// ------------------------------------------------------------------ stock opname

export function sesiSo(): SoSesi[] {
  const sesi = all<{ tanggal: string; jumlah_baris: number; jumlah_obat: number }>(
    "SELECT tanggal, COUNT(*) jumlah_baris, COUNT(DISTINCT obat_id) jumlah_obat FROM so GROUP BY tanggal ORDER BY tanggal DESC",
  );
  return sesi.map((s) => ({ ...s, jumlah_selisih: grupSo(s.tanggal).filter((g) => g.selisih !== 0).length }));
}

/** Stok sistem per obat pada akhir tanggal tertentu. */
function stokPadaTanggal(tgl: string): Map<number, number> {
  const rows = all<{ id: number; stok: number }>(
    `SELECT o.id,
       COALESCE(o.stok_awal, 0)
       + COALESCE((SELECT SUM(jumlah) FROM masuk WHERE obat_id = o.id AND tanggal <= ?), 0)
       - COALESCE((SELECT SUM(jumlah) FROM keluar WHERE obat_id = o.id AND tanggal <= ?), 0) AS stok
     FROM obat o`,
    tgl, tgl,
  );
  return new Map(rows.map((r) => [r.id, r.stok]));
}

function keBatch(r: Row, today: string): SoBatch {
  const ed = (r.ed as string | null) || null;
  const sisa = ed ? selisihHari(today, ed) : null;
  return {
    id: r.id as number, tanggal: r.tanggal as string, obat_id: r.obat_id as number, rak: r.rak as string,
    batch: r.batch as string, ed, fisik: r.fisik as number, keterangan: r.keterangan as string,
    sisa_hari: sisa, status_ed: sisa === null ? null : statusEd(sisa),
  };
}

export function grupSo(tgl: string): SoGroup[] {
  const rows = all<Row>(
    `SELECT s.*, o.kode, o.nama, o.satuan, o.harga FROM so s JOIN obat o ON o.id = s.obat_id
     WHERE s.tanggal = ? ORDER BY o.kode, s.id`,
    tgl,
  );
  const stok = stokPadaTanggal(tgl);
  const today = hariIni();
  const map = new Map<number, SoGroup>();
  for (const r of rows) {
    const id = r.obat_id as number;
    let g = map.get(id);
    if (!g) {
      g = {
        obat_id: id, kode: r.kode as string, nama: r.nama as string, satuan: r.satuan as string, harga: r.harga as number,
        stok_sistem: stok.get(id) ?? 0, total_fisik: 0, selisih: 0, nilai_selisih: 0, batches: [],
      };
      map.set(id, g);
    }
    g.batches.push(keBatch(r, today));
    g.total_fisik += r.fisik as number;
  }
  for (const g of map.values()) {
    g.selisih = g.total_fisik - g.stok_sistem;
    g.nilai_selisih = g.selisih * g.harga;
  }
  return [...map.values()];
}

export function simpanSo(b: Partial<SoInput>, id?: number) {
  const s = {
    tanggal: tanggal(b.tanggal, "Tanggal SO")!,
    obat_id: obatAda(b.obat_id),
    rak: teks(b.rak, "Lokasi Rak", { maks: 30 }),
    batch: teks(b.batch, "Nomor Batch", { maks: 40 }),
    ed: tanggal(b.ed, "Tanggal Kadaluarsa", { wajib: false, bolehNanti: true }),
    fisik: bulat(b.fisik, "Stok Fisik")!,
    keterangan: teks(b.keterangan, "Keterangan", { maks: 40 }) || "Sesuai",
  };
  const v = [s.tanggal, s.obat_id, s.rak, s.batch, s.ed, s.fisik, s.keterangan];
  if (id) {
    adaBaris("so", id);
    run("UPDATE so SET tanggal=?, obat_id=?, rak=?, batch=?, ed=?, fisik=?, keterangan=? WHERE id=?", ...v, id);
    return id;
  }
  return Number(run("INSERT INTO so (tanggal, obat_id, rak, batch, ed, fisik, keterangan) VALUES (?,?,?,?,?,?,?)", ...v).lastInsertRowid);
}

// ------------------------------------------------------------------ referensi

export function daftarReferensi(): Referensi {
  const out = Object.fromEntries(JENIS_REFERENSI.map((j) => [j, [] as ReferensiItem[]])) as Referensi;
  for (const r of all<ReferensiItem>("SELECT id, jenis, nilai FROM referensi ORDER BY id")) out[r.jenis]?.push(r);
  return out;
}

export function tambahReferensi(jenis: unknown, nilai: unknown) {
  if (!JENIS_REFERENSI.includes(jenis as JenisReferensi)) throw new InputError("Jenis referensi tidak dikenal.");
  const v = teks(nilai, "Nilai", { wajib: true, maks: 80 });
  if (get("SELECT id FROM referensi WHERE jenis = ? AND nilai = ?", jenis as string, v)) throw new InputError(`"${v}" sudah ada.`, 409);
  run("INSERT INTO referensi (jenis, nilai) VALUES (?, ?)", jenis as string, v);
}

export function hapusReferensi(id: number) {
  adaBaris("referensi", id);
  run("DELETE FROM referensi WHERE id = ?", id);
}

// ------------------------------------------------------------------ dashboard

function bulanMundur(sampai: string, n: number): string[] {
  const [y, m] = sampai.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

export function dashboard(dari: string, sampai: string, batasEd: number): Dashboard {
  if (!ISO.test(dari) || !ISO.test(sampai)) throw new InputError("Periode tidak valid.");
  const obat = daftarObat().filter((o) => o.aktif);
  const kategori = new Map<string, { nilai: number; item: number }>();
  for (const o of obat) {
    const k = kategori.get(o.kategori) ?? { nilai: 0, item: 0 };
    k.nilai += o.nilai;
    k.item += 1;
    kategori.set(o.kategori, k);
  }

  const kel = get<{ unit: number; nilai: number; transaksi: number }>(
    `SELECT COALESCE(SUM(jumlah),0) unit, COALESCE(SUM(jumlah*harga),0) nilai,
       COUNT(DISTINCT CASE WHEN no_bukti <> '' THEN no_bukti ELSE 'id:' || id END) transaksi
     FROM keluar WHERE tanggal BETWEEN ? AND ?`, dari, sampai)!;
  const mas = get<{ unit: number; nilai: number }>(
    "SELECT COALESCE(SUM(jumlah),0) unit, COALESCE(SUM(jumlah*harga_beli),0) nilai FROM masuk WHERE tanggal BETWEEN ? AND ?", dari, sampai)!;

  const bulan = bulanMundur(sampai, 12);
  const perBulan = (tabel: string) =>
    new Map(all<{ b: string; q: number }>(
      `SELECT substr(tanggal,1,7) b, SUM(jumlah) q FROM ${tabel} WHERE substr(tanggal,1,7) BETWEEN ? AND ? GROUP BY b`,
      bulan[0], bulan[11]).map((r) => [r.b, r.q]));
  const bk = perBulan("keluar");
  const bm = perBulan("masuk");

  const soTerakhir = get<{ t: string | null }>("SELECT MAX(tanggal) t FROM so")!.t;
  const grup = soTerakhir ? grupSo(soTerakhir) : [];
  const today = hariIni();

  const ed: EdItem[] = [];
  for (const g of grup)
    for (const b of g.batches)
      if (b.fisik > 0 && b.ed && b.sisa_hari !== null && b.sisa_hari <= batasEd)
        ed.push({ sumber: "SO", tanggal: b.tanggal, kode: g.kode, nama: g.nama, rak: b.rak, batch: b.batch, ed: b.ed,
          jumlah: b.fisik, sisa_hari: b.sisa_hari, status_ed: statusEd(b.sisa_hari) });
  // Batch yang diterima setelah SO terakhir belum pernah dihitung fisik, jadi ikut dipantau dari data Masuk.
  for (const r of all<Row>(
    `SELECT m.*, o.kode, o.nama FROM masuk m JOIN obat o ON o.id = m.obat_id
     WHERE m.ed IS NOT NULL AND m.ed <> '' AND m.tanggal > ?`, soTerakhir ?? "0000-00-00")) {
    const sisa = selisihHari(today, r.ed as string);
    if (sisa <= batasEd)
      ed.push({ sumber: "Masuk", tanggal: r.tanggal as string, kode: r.kode as string, nama: r.nama as string, rak: "",
        batch: r.batch as string, ed: r.ed as string, jumlah: r.jumlah as number, sisa_hari: sisa, status_ed: statusEd(sisa) });
  }
  ed.sort((a, b) => a.sisa_hari - b.sisa_hari);

  const perKet = new Map<string, number>();
  for (const g of grup) for (const b of g.batches) perKet.set(b.keterangan, (perKet.get(b.keterangan) ?? 0) + 1);

  return {
    periode: { dari, sampai },
    persediaan: {
      total_nilai: obat.reduce((s, o) => s + o.nilai, 0),
      jumlah_item: obat.length,
      total_unit: obat.reduce((s, o) => s + o.stok, 0),
      kritis: obat.filter((o) => o.status === "KRITIS").length,
      habis: obat.filter((o) => o.status === "HABIS").length,
      belum_diisi: obat.filter((o) => o.status === "BELUM_DIISI").length,
      per_kategori: [...kategori].map(([k, v]) => ({ kategori: k, ...v })).sort((a, b) => b.nilai - a.nilai),
    },
    keluar: kel,
    masuk: mas,
    bulanan: bulan.map((b) => ({ bulan: b, keluar: bk.get(b) ?? 0, masuk: bm.get(b) ?? 0 })),
    so: {
      tanggal: soTerakhir,
      obat_selisih: grup.filter((g) => g.selisih !== 0).length,
      nilai_kurang: grup.filter((g) => g.nilai_selisih < 0).reduce((s, g) => s + g.nilai_selisih, 0),
      nilai_lebih: grup.filter((g) => g.nilai_selisih > 0).reduce((s, g) => s + g.nilai_selisih, 0),
      per_keterangan: [...perKet].map(([keterangan, baris]) => ({ keterangan, baris })),
    },
    ed,
    stok_rendah: obat
      .filter((o) => o.status === "HABIS" || o.status === "KRITIS")
      .sort((a, b) => a.stok - b.stok)
      .map(({ id, kode, nama, satuan, stok, stok_min, status }) => ({ id, kode, nama, satuan, stok, stok_min, status })),
  };
}

// Kolom per tabel, urut sesuai ketergantungan (obat dulu, transaksi sesudahnya).
const KOLOM_BACKUP = {
  obat: ["id", "kode", "nama", "kategori", "satuan", "harga", "stok_min", "stok_awal", "aktif"],
  referensi: ["id", "jenis", "nilai"],
  masuk: ["id", "tanggal", "no_faktur", "supplier", "obat_id", "batch", "ed", "jumlah", "harga_beli", "keterangan"],
  keluar: ["id", "tanggal", "no_bukti", "pasien", "obat_id", "jumlah", "harga", "keterangan"],
  so: ["id", "tanggal", "obat_id", "rak", "batch", "ed", "fisik", "keterangan"],
  riwayat_kode: ["id", "obat_id", "kode_lama", "kode_baru", "waktu"],
} as const;

/** Ganti seluruh isi database dengan isi file backup JSON. Gagal = tidak ada yang berubah. */
export function restore(data: unknown) {
  if (!data || typeof data !== "object") throw new InputError("File backup tidak terbaca.");
  const d = data as Record<string, unknown>;
  for (const t of Object.keys(KOLOM_BACKUP))
    if (!Array.isArray(d[t])) throw new InputError(`File backup tidak lengkap: bagian "${t}" tidak ada. Pakai file dari tombol Unduh backup.`);
  const hasil: Record<string, number> = {};
  tx(() => {
    for (const t of ["so", "keluar", "masuk", "riwayat_kode", "obat", "referensi"]) db.exec(`DELETE FROM ${t}`);
    for (const [t, kolom] of Object.entries(KOLOM_BACKUP)) {
      const ins = db.prepare(`INSERT INTO ${t} (${kolom.join(", ")}) VALUES (${kolom.map(() => "?").join(", ")})`);
      const rows = d[t] as Record<string, unknown>[];
      rows.forEach((r, i) => {
        try {
          ins.run(...kolom.map((k) => (r[k] ?? null) as string | number | null));
        } catch (e) {
          throw new InputError(`Data "${t}" baris ${i + 1} tidak valid: ${(e as Error).message}`);
        }
      });
      hasil[t] = rows.length;
    }
  });
  return hasil;
}

export function backup() {
  return {
    dibuat: new Date().toISOString(),
    obat: all<Row>("SELECT * FROM obat"),
    masuk: all<Row>("SELECT * FROM masuk"),
    keluar: all<Row>("SELECT * FROM keluar"),
    so: all<Row>("SELECT * FROM so"),
    referensi: all<Row>("SELECT * FROM referensi"),
    riwayat_kode: all<Row>("SELECT * FROM riwayat_kode"),
  };
}
