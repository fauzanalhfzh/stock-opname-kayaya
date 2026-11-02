// Mengisi database kosong dengan data contoh yang sama seperti contoh di file Excel.
// Pemakaian: npm run seed:contoh        (hanya jika belum ada obat)
//            npm run seed:contoh -- --paksa   (hapus semua data lalu isi ulang)
import { db, tx } from "./db.ts";

const paksa = process.argv.includes("--paksa");
const { n } = db.prepare("SELECT COUNT(*) n FROM obat").get() as { n: number };
if (n > 0 && !paksa) {
  console.log(`Database sudah berisi ${n} obat. Tidak ada yang diubah. Pakai --paksa untuk menghapus dan mengisi ulang.`);
  process.exit(0);
}

const today = new Date();
const hari = (mundur: number) => {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - mundur);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const maju = (h: number) => hari(-h);

const obat = [
  ["OBT-0001", "Paracetamol 500 mg", "Obat Bebas", "Strip", 4500, 20, 150],
  ["OBT-0002", "Amoxicillin 500 mg", "Obat Keras", "Strip", 8000, 15, 60],
  ["OBT-0003", "OBH Sirup 100 ml", "Obat Bebas Terbatas", "Botol", 18000, 10, 25],
  ["OBT-0004", "Amlodipine 10 mg", "Obat Keras", "Strip", 6500, 20, 40],
  ["OBT-0005", "Vitamin C 500 mg", "Vitamin & Suplemen", "Botol", 35000, 5, 12],
  ["OBT-0006", "Antasida Doen", "Obat Bebas", "Strip", 3000, 15, 18],
  ["OBT-0007", "Salep Gentamicin 0,1%", "Obat Keras", "Tube", 12000, 5, 8],
  ["OBT-0008", "Cetirizine 10 mg", "Obat Bebas Terbatas", "Strip", 5000, 10, 30],
  ["ALK-0001", "Spuit 3 cc", "Alkes", "Pcs", 2500, 50, 200],
  ["ALK-0002", "Kasa Steril 16x16", "BMHP", "Box", 15000, 5, 6],
] as const;

// [hari mundur, no bukti, pasien, kode, jumlah, keterangan]
const keluar = [
  [17, "TRX-001", "Budi Santoso", "OBT-0001", 3, "Umum"],
  [17, "TRX-001", "Budi Santoso", "OBT-0008", 1, "Umum"],
  [16, "TRX-002", "Siti Aminah", "OBT-0002", 2, "Resep dr. Rina"],
  [15, "TRX-003", "Andi Wijaya", "OBT-0003", 2, "Umum"],
  [13, "TRX-004", "Dewi Lestari", "OBT-0004", 3, "Resep dr. Hadi"],
  [12, "TRX-005", "Rudi Hartono", "OBT-0006", 4, "Umum"],
  [11, "TRX-006", "Klinik - Tindakan", "ALK-0001", 20, "Pemakaian tindakan"],
  [10, "TRX-007", "Maya Putri", "OBT-0005", 8, "Umum"],
  [9, "TRX-008", "Agus Salim", "OBT-0002", 10, "Resep dr. Rina"],
  [8, "TRX-009", "Lina Marlina", "OBT-0007", 4, "Resep dr. Hadi"],
  [6, "TRX-010", "Hendra Gunawan", "OBT-0001", 5, "Umum"],
  [5, "TRX-011", "Klinik - Tindakan", "ALK-0002", 2, "Pemakaian tindakan"],
  [4, "TRX-012", "Rina Kartika", "OBT-0004", 22, "Resep bulanan"],
  [3, "TRX-013", "Yusuf Hamdani", "OBT-0003", 5, "Umum"],
  [0, "TRX-014", "Fajar Nugroho", "OBT-0001", 2, "Umum (setelah SO)"],
] as const;

// SO dua hari lalu: [kode, rak, batch, ED (hari dari sekarang), fisik, keterangan]
const so = [
  ["OBT-0001", "R-A01", "PCT2405", 300, 140, "Sesuai"],
  ["OBT-0002", "R-A02", "AMX2301", 23, 30, "Hilang"],
  ["OBT-0002", "R-A02", "AMX2405", 225, 16, "Hilang"],
  ["OBT-0003", "R-B01", "OBH2402", 48, 18, "Sesuai"],
  ["OBT-0004", "R-A03", "AML2311", 160, 13, "Sesuai"],
  ["OBT-0005", "R-B02", "VTC2307", -8, 3, "Expired"],
  ["OBT-0006", "R-A01", "ANT2309", 89, 14, "Sesuai"],
  ["OBT-0007", "Kulkas-01", "GEN2312", 43, 3, "Rusak"],
  ["OBT-0008", "R-A03", "CTZ2404", 340, 29, "Sesuai"],
  ["ALK-0001", "Lemari-NP", "SPT2401", 820, 180, "Sesuai"],
  ["ALK-0002", "Lemari-NP", "KSA2402", 600, 4, "Sesuai"],
] as const;

tx(() => {
  if (paksa) for (const t of ["so", "keluar", "masuk", "riwayat_kode", "obat"]) db.exec(`DELETE FROM ${t}`);
  const id = new Map<string, number>();
  const insObat = db.prepare("INSERT INTO obat (kode, nama, kategori, satuan, harga, stok_min, stok_awal) VALUES (?,?,?,?,?,?,?)");
  for (const o of obat) id.set(o[0], Number(insObat.run(...o).lastInsertRowid));

  const insKeluar = db.prepare("INSERT INTO keluar (tanggal, no_bukti, pasien, obat_id, jumlah, harga, keterangan) VALUES (?,?,?,?,?,?,?)");
  for (const [h, no, ps, kd, q, ket] of keluar) {
    const harga = obat.find((o) => o[0] === kd)![4];
    insKeluar.run(hari(h), no, ps, id.get(kd)!, q, harga, ket);
  }

  const insSo = db.prepare("INSERT INTO so (tanggal, obat_id, rak, batch, ed, fisik, keterangan) VALUES (?,?,?,?,?,?,?)");
  for (const [kd, rak, b, ed, f, ket] of so) insSo.run(hari(2), id.get(kd)!, rak, b, maju(ed), f, ket);

  db.prepare("INSERT OR IGNORE INTO referensi (jenis, nilai) VALUES ('supplier', ?)").run("PBF Contoh A");
  const insMasuk = db.prepare("INSERT INTO masuk (tanggal, no_faktur, supplier, obat_id, batch, ed, jumlah, harga_beli, keterangan) VALUES (?,?,?,?,?,?,?,?,?)");
  insMasuk.run(hari(1), "FKT-0123", "PBF Contoh A", id.get("OBT-0001")!, "PCT2409", maju(480), 50, 3200, "Contoh");
  insMasuk.run(hari(1), "FKT-0123", "PBF Contoh A", id.get("OBT-0004")!, "AML2408", maju(40), 30, 4800, "Contoh, ED dekat");
});

console.log("Data contoh terisi: 10 obat, 15 transaksi keluar, 2 penerimaan, 11 baris SO.");
