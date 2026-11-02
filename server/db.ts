import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const DB_PATH = resolve(process.env.DB_PATH ?? "data/stok-obat.db");
mkdirSync(dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);
export const dbPath = DB_PATH;

db.exec(`
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS obat (
  id         INTEGER PRIMARY KEY,
  kode       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nama       TEXT NOT NULL,
  kategori   TEXT NOT NULL,
  satuan     TEXT NOT NULL,
  harga      INTEGER NOT NULL CHECK (harga >= 0),
  stok_min   INTEGER NOT NULL DEFAULT 0 CHECK (stok_min >= 0),
  stok_awal  INTEGER CHECK (stok_awal >= 0),
  aktif      INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS masuk (
  id          INTEGER PRIMARY KEY,
  tanggal     TEXT NOT NULL,
  no_faktur   TEXT NOT NULL DEFAULT '',
  supplier    TEXT NOT NULL DEFAULT '',
  obat_id     INTEGER NOT NULL REFERENCES obat(id),
  batch       TEXT NOT NULL DEFAULT '',
  ed          TEXT,
  jumlah      INTEGER NOT NULL CHECK (jumlah > 0),
  harga_beli  INTEGER NOT NULL DEFAULT 0 CHECK (harga_beli >= 0),
  keterangan  TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS keluar (
  id          INTEGER PRIMARY KEY,
  tanggal     TEXT NOT NULL,
  no_bukti    TEXT NOT NULL DEFAULT '',
  pasien      TEXT NOT NULL DEFAULT '',
  obat_id     INTEGER NOT NULL REFERENCES obat(id),
  jumlah      INTEGER NOT NULL CHECK (jumlah > 0),
  harga       INTEGER NOT NULL CHECK (harga >= 0),
  keterangan  TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS so (
  id          INTEGER PRIMARY KEY,
  tanggal     TEXT NOT NULL,
  obat_id     INTEGER NOT NULL REFERENCES obat(id),
  rak         TEXT NOT NULL DEFAULT '',
  batch       TEXT NOT NULL DEFAULT '',
  ed          TEXT,
  fisik       INTEGER NOT NULL CHECK (fisik >= 0),
  keterangan  TEXT NOT NULL DEFAULT 'Sesuai'
);

CREATE TABLE IF NOT EXISTS referensi (
  id     INTEGER PRIMARY KEY,
  jenis  TEXT NOT NULL,
  nilai  TEXT NOT NULL,
  UNIQUE (jenis, nilai)
);

CREATE TABLE IF NOT EXISTS riwayat_kode (
  id         INTEGER PRIMARY KEY,
  obat_id    INTEGER NOT NULL REFERENCES obat(id),
  kode_lama  TEXT NOT NULL,
  kode_baru  TEXT NOT NULL,
  waktu      TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_masuk_obat ON masuk (obat_id, tanggal);
CREATE INDEX IF NOT EXISTS idx_keluar_obat ON keluar (obat_id, tanggal);
CREATE INDEX IF NOT EXISTS idx_so_tanggal ON so (tanggal, obat_id);
`);

export const JENIS_REFERENSI = ["kategori", "satuan", "keterangan", "rak", "supplier"] as const;
export type JenisReferensi = (typeof JENIS_REFERENSI)[number];

const DEFAULT_REFERENSI: Record<JenisReferensi, string[]> = {
  kategori: ["Obat Bebas", "Obat Bebas Terbatas", "Obat Keras", "Psikotropika", "Narkotika", "Alkes", "BMHP", "Vitamin & Suplemen"],
  satuan: ["Tablet", "Kapsul", "Strip", "Botol", "Box", "Tube", "Ampul", "Vial", "Pcs", "Sachet"],
  keterangan: ["Sesuai", "Rusak", "Expired", "Hilang", "Lebih"],
  rak: ["R-A01", "R-A02", "R-A03", "R-B01", "R-B02", "R-C01", "Kulkas-01", "Lemari-NP"],
  supplier: [],
};

const { n } = db.prepare("SELECT COUNT(*) AS n FROM referensi").get() as { n: number };
if (n === 0) {
  const ins = db.prepare("INSERT INTO referensi (jenis, nilai) VALUES (?, ?)");
  for (const jenis of JENIS_REFERENSI) for (const v of DEFAULT_REFERENSI[jenis]) ins.run(jenis, v);
}

export function tx<T>(fn: () => T): T {
  db.exec("BEGIN");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
