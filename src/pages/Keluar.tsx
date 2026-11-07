import { useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { q, useHapusBaris, useSimpanKeluar } from "../api.ts";
import { hariIni, type Keluar } from "../shared/types.ts";
import { num, rupiah, tanggal } from "../format.ts";
import { DataTable, Dialog, EksporLink, FormError, QueryGate } from "../components/ui.tsx";
import { Field, keAngka, ObatSelect } from "../components/fields.tsx";
import { Periode } from "../components/Periode.tsx";

const col = createColumnHelper<Keluar>();

export function KeluarPage() {
  const [dari, setDari] = useState("");
  const [sampai, setSampai] = useState("");
  const [cari, setCari] = useState("");
  const [edit, setEdit] = useState<Keluar | "baru" | null>(null);
  const data = useQuery(q.keluar(dari, sampai));
  const hapus = useHapusBaris("keluar");

  const columns = useMemo(() => [
    col.accessor("tanggal", { header: "Tanggal", cell: (c) => tanggal(c.getValue()) }),
    col.accessor("no_bukti", { header: "No. bukti" }),
    col.accessor("pasien", { header: "Pasien" }),
    col.accessor((r) => `${r.kode} ${r.nama}`, { id: "obat", header: "Obat", cell: (c) => <>{c.row.original.nama}<div className="muted">{c.row.original.kode}</div></> }),
    col.accessor("jumlah", { header: "Jumlah", cell: (c) => `${num(c.getValue())} ${c.row.original.satuan}`, meta: { num: true } }),
    col.accessor("harga", { header: "Harga", cell: (c) => rupiah(c.getValue()), meta: { num: true } }),
    col.accessor("total", { header: "Total", cell: (c) => rupiah(c.getValue()), meta: { num: true } }),
    col.accessor("keterangan", { header: "Keterangan" }),
    col.display({
      id: "aksi", header: () => <span className="visually-hidden">Aksi</span>, meta: { actions: true },
      cell: (c) => {
        const r = c.row.original;
        return (
          <>
            <button type="button" className="small" onClick={() => setEdit(r)} aria-label={`Ubah transaksi ${r.nama} ${tanggal(r.tanggal)}`}>Ubah</button>
            <button type="button" className="small danger" aria-label={`Hapus transaksi ${r.nama} ${tanggal(r.tanggal)}`}
              onClick={() => window.confirm(`Hapus transaksi ${r.nama} (${num(r.jumlah)} ${r.satuan}, ${tanggal(r.tanggal)})? Stok akan bertambah kembali.`) && hapus.mutate(r.id)}>
              Hapus
            </button>
          </>
        );
      },
    }),
  ], [hapus]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Obat Keluar</h1>
          <p>Penjualan atau penyerahan obat. Harga dicatat saat transaksi, jadi perubahan harga di Data Obat tidak mengubah penjualan lama.</p>
        </div>
        <div className="head-actions">
          <EksporLink jenis="keluar" params={{ dari, sampai }} />
          <button type="button" className="primary" onClick={() => setEdit("baru")}>Catat obat keluar</button>
        </div>
      </div>
      <div className="toolbar">
        <Field label="Cari"><input type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="obat, pasien, no. bukti" /></Field>
        <Periode dari={dari} sampai={sampai} setDari={setDari} setSampai={setSampai} />
      </div>
      {hapus.error && <div style={{ marginBottom: 12 }}><FormError error={hapus.error} /></div>}
      <div className="panel">
        <QueryGate query={data} isEmpty={(d) => d.length === 0}
          emptyTitle={dari || sampai ? "Tidak ada transaksi pada periode ini." : "Belum ada obat keluar."}
          emptyText={<>Tekan <b>Catat obat keluar</b> untuk transaksi pertama.</>}>
          {(rows) => <DataTable data={rows} columns={columns} filter={cari} />}
        </QueryGate>
      </div>
      {edit && <KeluarForm awal={edit === "baru" ? null : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function KeluarForm({ awal, onClose }: { awal: Keluar | null; onClose: () => void }) {
  const obat = useQuery(q.obat());
  const simpan = useSimpanKeluar();
  const kosong = { tanggal: hariIni(), no_bukti: "", pasien: "", obat_id: "" as number | "", jumlah: "", keterangan: "" };
  const [f, setF] = useState(awal ? {
    tanggal: awal.tanggal, no_bukti: awal.no_bukti, pasien: awal.pasien, obat_id: awal.obat_id as number | "",
    jumlah: String(awal.jumlah), keterangan: awal.keterangan,
  } : kosong);
  const [tersimpan, setTersimpan] = useState(0);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const dipilih = obat.data?.find((o) => o.id === f.obat_id);
  const jumlah = keAngka(f.jumlah) ?? 0;
  // Saat mengubah transaksi lama, jumlah lamanya sudah mengurangi stok.
  const stokTersedia = dipilih ? dipilih.stok + (awal && awal.obat_id === dipilih.id ? awal.jumlah : 0) : 0;
  const harga = awal && awal.obat_id === f.obat_id ? awal.harga : dipilih?.harga ?? 0;
  const melebihi = !!dipilih && jumlah > stokTersedia;

  const kirim = (lanjut: boolean) => (e?: FormEvent) => {
    e?.preventDefault();
    if (melebihi && !window.confirm(`Stok sistem ${dipilih!.nama} hanya ${num(stokTersedia)}. Tetap simpan? Stok akan menjadi minus.`)) return;
    const data = { ...f, obat_id: Number(f.obat_id), jumlah, ...(awal && awal.obat_id === f.obat_id ? { harga: awal.harga } : {}) };
    simpan.mutate({ id: awal?.id, data }, {
      onSuccess: () => {
        if (!lanjut) return onClose();
        // Satu struk biasanya berisi beberapa obat: tanggal, no. bukti, dan pasien dipertahankan.
        setF({ ...kosong, tanggal: f.tanggal, no_bukti: f.no_bukti, pasien: f.pasien });
        setTersimpan((n) => n + 1);
      },
    });
  };

  return (
    <Dialog open title={awal ? "Ubah obat keluar" : "Catat obat keluar"} onClose={onClose}
      footer={<>
        <button type="button" onClick={onClose}>{tersimpan ? "Selesai" : "Batal"}</button>
        {!awal && <button type="button" disabled={simpan.isPending} onClick={() => (document.getElementById("form-keluar") as HTMLFormElement).reportValidity() && kirim(true)()}>Simpan & tambah obat lain</button>}
        <button type="submit" form="form-keluar" className="primary" disabled={simpan.isPending}>{simpan.isPending ? "Menyimpan…" : "Simpan"}</button>
      </>}>
      <form id="form-keluar" className="dialog-body" onSubmit={kirim(false)}>
        {tersimpan > 0 && <div className="note" role="status">{tersimpan} obat dari struk ini sudah tersimpan.</div>}
        <div className="grid-3">
          <Field label="Tanggal"><input required type="date" max={hariIni()} value={f.tanggal} onChange={set("tanggal")} /></Field>
          <Field label="No. bukti / struk"><input value={f.no_bukti} onChange={set("no_bukti")} /></Field>
          <Field label="Nama pasien"><input value={f.pasien} onChange={set("pasien")} /></Field>
        </div>
        <Field label="Obat" hint={obat.isError ? "Daftar obat gagal dimuat." : undefined}>
          <ObatSelect obat={obat.data ?? []} value={f.obat_id} idSaatIni={awal?.obat_id} onChange={(id) => setF({ ...f, obat_id: id })} />
        </Field>
        <div className="grid-2">
          <Field label="Jumlah keluar" hint={dipilih ? `Stok tersedia ${num(stokTersedia)} ${dipilih.satuan}` : undefined}>
            <input required type="number" min={1} step={1} inputMode="numeric" value={f.jumlah} onChange={set("jumlah")} />
          </Field>
          <Field label="Total">
            <output className="num" style={{ textAlign: "left", minHeight: 44, display: "flex", alignItems: "center", fontWeight: 600 }}>
              {dipilih ? `${rupiah(harga * jumlah)} (${rupiah(harga)} × ${num(jumlah)})` : "–"}
            </output>
          </Field>
        </div>
        {melebihi && <div className="note">Jumlah melebihi stok sistem ({num(stokTersedia)}). Periksa lagi, atau catat dulu penerimaan barangnya di Obat Masuk.</div>}
        <Field label="Keterangan"><input value={f.keterangan} onChange={set("keterangan")} placeholder="contoh: Resep dr. Rina" /></Field>
        <FormError error={simpan.error} />
      </form>
    </Dialog>
  );
}
