// Impor data dari workbook Excel "Stock Opname & Manajemen Stok Obat" ke database web.
//
// Pemakaian:
//   npm run import:excel -- "<file.xlsx>" [opsi]
//
// Opsi:
//   --paksa                 kosongkan obat dan semua transaksi di database sebelum impor
//                           (salinan database lama disimpan dulu di folder data/)
//   --lewati=Keluar!2       lewati baris tertentu (nama sheet!nomor baris), boleh diulang
//   --jumlah=Keluar!4=1     isi jumlah untuk baris yang kolom jumlahnya kosong, boleh diulang
//   --uji                   jalankan semua validasi lalu batalkan (database tidak berubah)
import ExcelJS from "exceljs";
import { db, dbPath, tx } from "./db.ts";
import * as repo from "./repo.ts";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
if (!file) {
  console.error('Pakai: npm run import:excel -- "<file.xlsx>" [--paksa] [--uji] [--lewati=Keluar!2] [--jumlah=Keluar!4=1]');
  process.exit(1);
}
const paksa = args.includes("--paksa");
const uji = args.includes("--uji");
const lewati = new Set(args.filter((a) => a.startsWith("--lewati=")).map((a) => a.slice(9)));
const jumlahManual = new Map(
  args.filter((a) => a.startsWith("--jumlah=")).map((a) => {
    const [kunci, n] = a.slice(9).split("=");
    return [kunci, Number(n)] as const;
  }),
);

type Nilai = string | number | Date | null;

/** Nilai sel apa adanya; untuk sel rumus diambil hasilnya. */
function nilai(c: ExcelJS.Cell): Nilai {
  let v = c.value as unknown;
  if (v && typeof v === "object" && !(v instanceof Date)) {
    const o = v as { result?: unknown; text?: unknown; richText?: { text: string }[] };
    v = o.result ?? o.text ?? o.richText?.map((r) => r.text).join("") ?? null;
  }
  if (v === undefined || v === "") return null;
  return v as Nilai;
}

const teks = (v: Nilai): string => (v === null ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim());
// Nomor faktur/bukti yang diisi angka 0 dianggap kosong.
const teksNomor = (v: Nilai) => (v === 0 ? "" : teks(v));
const angka = (v: Nilai) => (v === null ? null : typeof v === "number" ? v : Number(String(v).replace(/[^\d.-]/g, "")));

// exceljs membaca tanggal Excel sebagai waktu UTC.
function isoTanggal(v: Nilai): string | null {
  if (v === null) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return s; // format lain diteruskan apa adanya; validasi server yang menolak bila tidak valid
}

interface Laporan { sheet: string; baris: number; pesan: string }
const gagal: Laporan[] = [];
const dilewati: Laporan[] = [];
const hitung: Record<string, number> = { obat: 0, masuk: 0, keluar: 0, so: 0, referensi: 0 };

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(file);
const sheet = (nama: string) => {
  const ws = wb.getWorksheet(nama);
  if (!ws) throw new Error(`Sheet "${nama}" tidak ada di file. Pastikan file memakai template Stock Opname Obat.`);
  return ws;
};

/** Baris data (mulai baris 2) yang punya isi di salah satu kolom input. */
function barisData(ws: ExcelJS.Worksheet, kolom: string[]) {
  const out: { no: number; v: Record<string, Nilai> }[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const v = Object.fromEntries(kolom.map((k) => [k, nilai(row.getCell(k))]));
    if (Object.values(v).some((x) => x !== null)) out.push({ no: r, v });
  }
  return out;
}

const { n: obatAda } = db.prepare("SELECT COUNT(*) n FROM obat").get() as { n: number };
if (obatAda > 0 && !paksa) {
  console.error(`Database sudah berisi ${obatAda} obat. Tambahkan --paksa untuk mengosongkannya dulu (salinan lama disimpan otomatis).`);
  process.exit(1);
}
if (paksa && obatAda > 0 && !uji) {
  const cadangan = dbPath.replace(/\.db$/, `-sebelum-impor-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "")}.db`);
  db.exec(`VACUUM INTO '${cadangan.replace(/'/g, "''")}'`);
  console.log(`Salinan database lama: ${cadangan}`);
}

// Tabel Ganti Kode di Referensi (K = kode lama, L = kode baru).
const gantiKode = new Map<string, string>();
for (const { v } of barisData(sheet("Referensi"), ["K", "L"]))
  if (v.K && v.L) gantiKode.set(teks(v.K).toUpperCase(), teks(v.L).toUpperCase());
const kodeAktif = (v: Nilai) => {
  const k = teks(v).toUpperCase();
  return gantiKode.get(k) ?? k;
};

class Batal extends Error {}

try {
  tx(() => {
    if (paksa) for (const t of ["so", "keluar", "masuk", "riwayat_kode", "obat"]) db.exec(`DELETE FROM ${t}`);

    const coba = (s: string, no: number, fn: () => void) => {
      if (lewati.has(`${s}!${no}`)) return dilewati.push({ sheet: s, baris: no, pesan: "dilewati sesuai opsi --lewati" });
      try {
        fn();
      } catch (e) {
        if (!(e instanceof repo.InputError)) throw e;
        gagal.push({ sheet: s, baris: no, pesan: e.message });
      }
    };

    // Referensi: tambahkan pilihan yang belum ada. Nama supplier contoh dari template tidak ikut.
    const kolomRef = { A: "kategori", C: "satuan", E: "keterangan", G: "rak", I: "supplier" } as const;
    const adaRef = repo.daftarReferensi();
    for (const { no, v } of barisData(sheet("Referensi"), Object.keys(kolomRef)))
      for (const [kol, jenis] of Object.entries(kolomRef)) {
        const isi = teks(v[kol]);
        if (!isi || adaRef[jenis].some((r) => r.nilai === isi) || (jenis === "supplier" && /contoh/i.test(isi))) continue;
        coba("Referensi", no, () => { repo.tambahReferensi(jenis, isi); hitung.referensi++; });
      }

    const idObat = new Map<string, number>();
    for (const { no, v } of barisData(sheet("Master"), ["A", "B", "C", "D", "E", "F", "G"])) {
      // Kolom M "Aktif" hanya ada di file hasil ekspor web; di template Excel kolom itu kolom bantu.
      const aktif = teks(nilai(sheet("Master").getRow(no).getCell("M"))).toLowerCase() !== "tidak";
      coba("Master", no, () => {
        const o = repo.tambahObat({
          kode: teks(v.A), nama: teks(v.B), kategori: teks(v.C), satuan: teks(v.D),
          harga: angka(v.E) ?? 0, stok_min: angka(v.F) ?? 0, stok_awal: angka(v.G), aktif,
        });
        idObat.set(o.kode, o.id);
        hitung.obat++;
      });
    }
    const obatDari = (v: Nilai) => {
      const k = kodeAktif(v);
      const id = idObat.get(k);
      if (!id) throw new repo.InputError(k ? `Kode ${k} tidak ada di Master.` : "Kode Obat kosong.");
      return id;
    };
    const jumlahDari = (s: string, no: number, v: Nilai, nama: string) => {
      const n = angka(v) ?? jumlahManual.get(`${s}!${no}`);
      if (n == null) throw new repo.InputError(`${nama} kosong. Isi di Excel, atau pakai --jumlah=${s}!${no}=<angka>.`);
      return n;
    };

    for (const { no, v } of barisData(sheet("Masuk"), ["A", "B", "C", "D", "F", "G", "H", "I", "K"]))
      coba("Masuk", no, () => {
        repo.simpanMasuk({
          tanggal: isoTanggal(v.A) ?? "", no_faktur: teksNomor(v.B), supplier: teks(v.C), obat_id: obatDari(v.D),
          batch: teks(v.F), ed: isoTanggal(v.G), jumlah: jumlahDari("Masuk", no, v.H, "Jumlah Masuk"),
          harga_beli: angka(v.I) ?? 0, keterangan: teks(v.K),
        });
        hitung.masuk++;
      });

    for (const { no, v } of barisData(sheet("Keluar"), ["A", "B", "C", "D", "F", "I"]))
      coba("Keluar", no, () => {
        // Kolom G berisi harga saat transaksi (angka di ekspor web, hasil rumus di template); kosong = harga Master.
        const harga = angka(nilai(sheet("Keluar").getRow(no).getCell("G")));
        repo.simpanKeluar({
          tanggal: isoTanggal(v.A) ?? "", no_bukti: teksNomor(v.B), pasien: teks(v.C), obat_id: obatDari(v.D),
          jumlah: jumlahDari("Keluar", no, v.F, "Jumlah Keluar"), keterangan: teks(v.I),
          ...(harga !== null && Number.isFinite(harga) ? { harga } : {}),
        });
        hitung.keluar++;
      });

    for (const { no, v } of barisData(sheet("SO"), ["A", "B", "D", "E", "F", "H", "K"]))
      coba("SO", no, () => {
        repo.simpanSo({
          tanggal: isoTanggal(v.A) ?? "", obat_id: obatDari(v.B), rak: teks(v.D), batch: teks(v.E),
          ed: isoTanggal(v.F), fisik: jumlahDari("SO", no, v.H, "Stok Fisik"), keterangan: teks(v.K) || "Sesuai",
        });
        hitung.so++;
      });

    if (uji) throw new Batal();
  });
} catch (e) {
  if (!(e instanceof Batal)) throw e;
}

console.log(`${uji ? "UJI (tidak disimpan)" : "Impor selesai"}: ${hitung.obat} obat, ${hitung.masuk} masuk, ${hitung.keluar} keluar, ${hitung.so} baris SO, ${hitung.referensi} pilihan referensi baru.`);
for (const d of dilewati) console.log(`  dilewati  ${d.sheet} baris ${d.baris}: ${d.pesan}`);
for (const g of gagal) console.log(`  GAGAL     ${g.sheet} baris ${g.baris}: ${g.pesan}`);
if (gagal.length) process.exitCode = 2;
