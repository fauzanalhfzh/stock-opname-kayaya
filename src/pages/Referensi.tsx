import { useState, type ChangeEvent, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { q, useHapusReferensi, useRestore, useTambahReferensi } from "../api.ts";
import type { JenisReferensi, ReferensiItem } from "../shared/types.ts";
import { EksporLink, FormError, QueryGate } from "../components/ui.tsx";

const JUDUL: Record<JenisReferensi, { judul: string; info: string }> = {
  kategori: { judul: "Kategori obat", info: "Pilihan wajib di Data Obat." },
  satuan: { judul: "Satuan", info: "Pilihan wajib di Data Obat." },
  keterangan: { judul: "Keterangan SO", info: "Alasan selisih saat stock opname." },
  rak: { judul: "Lokasi rak", info: "Saran saat mengisi stock opname." },
  supplier: { judul: "Supplier / PBF", info: "Saran saat mencatat obat masuk." },
};

export function ReferensiPage() {
  const ref = useQuery(q.referensi());
  const riwayat = useQuery(q.riwayatKode());

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Referensi</h1>
          <p>Daftar pilihan yang dipakai di formulir. Menghapus pilihan tidak mengubah data yang sudah tersimpan.</p>
        </div>
        <div className="head-actions">
          <a className="btn" href="/api/backup" download>Unduh backup data (JSON)</a>
          <EksporLink jenis="lengkap" label="Ekspor semua data (Excel)" />
        </div>
      </div>

      <Pulihkan />

      <QueryGate query={ref}>
        {(data) => (
          <div className="ref-grid">
            {(Object.keys(JUDUL) as JenisReferensi[]).map((j) => <Daftar key={j} jenis={j} items={data[j]} />)}
          </div>
        )}
      </QueryGate>

      <section className="panel" aria-labelledby="riwayat">
        <div className="panel-head">
          <h2 id="riwayat">Riwayat ganti kode obat</h2>
          <span className="muted">Kode diganti lewat tombol Ubah di Data Obat. Kode lama tidak bisa dipakai obat lain.</span>
        </div>
        <QueryGate query={riwayat} isEmpty={(d) => d.length === 0} emptyTitle="Belum ada kode yang diganti.">
          {(rows) => (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Waktu</th><th>Obat</th><th>Kode lama</th><th>Kode baru</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}><td>{r.waktu}</td><td>{r.nama}</td><td>{r.kode_lama}</td><td>{r.kode_baru}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </QueryGate>
      </section>
    </>
  );
}

function Pulihkan() {
  const restore = useRestore();
  const [pesan, setPesan] = useState<string | null>(null);
  const [errBaca, setErrBaca] = useState<string | null>(null);

  const pilih = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    setPesan(null);
    setErrBaca(null);
    if (!file) return;
    let isi: unknown;
    try {
      isi = JSON.parse(await file.text());
    } catch {
      return setErrBaca(`${file.name} bukan file backup JSON yang valid.`);
    }
    const ok = window.confirm(
      `Pulihkan dari ${file.name}?\n\nSemua data di aplikasi ini (obat, transaksi, SO, referensi) akan DIGANTI dengan isi file. Unduh backup data sekarang dulu jika ragu.`,
    );
    if (!ok) return;
    restore.mutate(isi, {
      onSuccess: (r) => {
        const d = r.dipulihkan;
        setPesan(`Data dipulihkan: ${d.obat} obat, ${d.masuk} masuk, ${d.keluar} keluar, ${d.so} baris SO.`);
      },
    });
  };

  return (
    <section className="panel" style={{ marginBottom: 16 }} aria-labelledby="pulihkan">
      <div className="panel-head">
        <h2 id="pulihkan">Pindahkan data antar komputer atau server</h2>
      </div>
      <div className="panel-body" style={{ display: "grid", gap: 10 }}>
        <p style={{ margin: 0 }}>
          Unduh backup di tempat asal, lalu pulihkan di tempat tujuan. Pemulihan <b>mengganti seluruh data</b> di sini dengan isi file.
          File <b>Ekspor semua data (Excel)</b> berformat sama dengan template Excel stock opname dan bisa diimpor ulang lewat perintah <code>npm run import:excel</code>.
        </p>
        <label className="field" style={{ maxWidth: 420 }}>
          Pulihkan dari file backup (.json)
          <input type="file" accept="application/json,.json" onChange={pilih} disabled={restore.isPending} />
        </label>
        {restore.isPending && <p className="muted" role="status" style={{ margin: 0 }}>Memulihkan data…</p>}
        {pesan && <div className="note" role="status">{pesan}</div>}
        {errBaca && <div className="alert" role="alert">{errBaca}</div>}
        <FormError error={restore.error} />
      </div>
    </section>
  );
}

function Daftar({ jenis, items }: { jenis: JenisReferensi; items: ReferensiItem[] }) {
  const [nilai, setNilai] = useState("");
  const tambah = useTambahReferensi();
  const hapus = useHapusReferensi();
  const { judul, info } = JUDUL[jenis];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    tambah.mutate({ jenis, nilai }, { onSuccess: () => setNilai("") });
  };

  return (
    <section className="panel" aria-labelledby={`ref-${jenis}`}>
      <div className="panel-head">
        <h2 id={`ref-${jenis}`}>{judul}</h2>
        <span className="muted">{info}</span>
      </div>
      <div className="panel-body">
        {items.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>Belum ada pilihan.</p>
        ) : (
          <ul className="chips">
            {items.map((i) => (
              <li key={i.id}>
                {i.nilai}
                <button type="button" className="small danger" aria-label={`Hapus ${i.nilai} dari ${judul}`}
                  onClick={() => window.confirm(`Hapus "${i.nilai}" dari ${judul}?`) && hapus.mutate(i.id)}>Hapus</button>
              </li>
            ))}
          </ul>
        )}
        <form className="add-row" onSubmit={submit}>
          <label className="visually-hidden" htmlFor={`baru-${jenis}`}>Tambah {judul}</label>
          <input id={`baru-${jenis}`} required value={nilai} onChange={(e) => setNilai(e.target.value)} placeholder={`Tambah ${judul.toLowerCase()}`} />
          <button type="submit" disabled={tambah.isPending}>Tambah</button>
        </form>
        <div style={{ marginTop: 8 }}>
          <FormError error={tambah.error ?? hapus.error} />
        </div>
      </div>
    </section>
  );
}
