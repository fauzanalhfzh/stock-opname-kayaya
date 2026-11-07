import { useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { q, useHapusBaris, useSimpanMasuk } from "../api.ts";
import { hariIni, type Masuk } from "../shared/types.ts";
import { num, rupiah, tanggal } from "../format.ts";
import { DataTable, Dialog, EksporLink, FormError, QueryGate } from "../components/ui.tsx";
import { Field, keAngka, ObatSelect, SuggestInput } from "../components/fields.tsx";
import { Periode } from "../components/Periode.tsx";

const col = createColumnHelper<Masuk>();

export function MasukPage() {
  const [dari, setDari] = useState("");
  const [sampai, setSampai] = useState("");
  const [cari, setCari] = useState("");
  const [edit, setEdit] = useState<Masuk | "baru" | null>(null);
  const data = useQuery(q.masuk(dari, sampai));
  const hapus = useHapusBaris("masuk");

  const columns = useMemo(() => [
    col.accessor("tanggal", { header: "Tanggal", cell: (c) => tanggal(c.getValue()) }),
    col.accessor("no_faktur", { header: "No. faktur" }),
    col.accessor("supplier", { header: "Supplier" }),
    col.accessor((r) => `${r.kode} ${r.nama}`, { id: "obat", header: "Obat", cell: (c) => <>{c.row.original.nama}<div className="muted">{c.row.original.kode}</div></> }),
    col.accessor("batch", { header: "Batch" }),
    col.accessor("ed", { header: "Kadaluarsa", cell: (c) => tanggal(c.getValue()) || "–" }),
    col.accessor("jumlah", { header: "Jumlah", cell: (c) => `${num(c.getValue())} ${c.row.original.satuan}`, meta: { num: true } }),
    col.accessor("harga_beli", { header: "Harga beli", cell: (c) => rupiah(c.getValue()), meta: { num: true } }),
    col.accessor("total", { header: "Total", cell: (c) => rupiah(c.getValue()), meta: { num: true } }),
    col.accessor("keterangan", { header: "Keterangan" }),
    col.display({
      id: "aksi", header: () => <span className="visually-hidden">Aksi</span>, meta: { actions: true },
      cell: (c) => {
        const r = c.row.original;
        return (
          <>
            <button type="button" className="small" onClick={() => setEdit(r)} aria-label={`Ubah penerimaan ${r.nama} ${tanggal(r.tanggal)}`}>Ubah</button>
            <button type="button" className="small danger" aria-label={`Hapus penerimaan ${r.nama} ${tanggal(r.tanggal)}`}
              onClick={() => window.confirm(`Hapus penerimaan ${r.nama} (${num(r.jumlah)} ${r.satuan}, ${tanggal(r.tanggal)})? Stok akan berkurang.`) && hapus.mutate(r.id)}>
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
          <h1>Obat Masuk</h1>
          <p>Catat setiap penerimaan dari supplier atau PBF, satu baris per obat per batch. Stok langsung bertambah.</p>
        </div>
        <div className="head-actions">
          <EksporLink jenis="masuk" params={{ dari, sampai }} />
          <button type="button" className="primary" onClick={() => setEdit("baru")}>Catat penerimaan</button>
        </div>
      </div>
      <div className="toolbar">
        <Field label="Cari"><input type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="obat, faktur, supplier, batch" /></Field>
        <Periode dari={dari} sampai={sampai} setDari={setDari} setSampai={setSampai} />
      </div>
      {hapus.error && <div style={{ marginBottom: 12 }}><FormError error={hapus.error} /></div>}
      <div className="panel">
        <QueryGate query={data} isEmpty={(d) => d.length === 0}
          emptyTitle={dari || sampai ? "Tidak ada penerimaan pada periode ini." : "Belum ada penerimaan."}
          emptyText={<>Tekan <b>Catat penerimaan</b> saat barang datang.</>}>
          {(rows) => <DataTable data={rows} columns={columns} filter={cari} />}
        </QueryGate>
      </div>
      {edit && <MasukForm awal={edit === "baru" ? null : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function MasukForm({ awal, onClose }: { awal: Masuk | null; onClose: () => void }) {
  const obat = useQuery(q.obat());
  const ref = useQuery(q.referensi());
  const simpan = useSimpanMasuk();
  const kosong = { tanggal: hariIni(), no_faktur: "", supplier: "", obat_id: "" as number | "", batch: "", ed: "", jumlah: "", harga_beli: "", keterangan: "" };
  const [f, setF] = useState(awal ? {
    tanggal: awal.tanggal, no_faktur: awal.no_faktur, supplier: awal.supplier, obat_id: awal.obat_id as number | "",
    batch: awal.batch, ed: awal.ed ?? "", jumlah: String(awal.jumlah), harga_beli: String(awal.harga_beli), keterangan: awal.keterangan,
  } : kosong);
  const [tersimpan, setTersimpan] = useState(0);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const kirim = (lanjut: boolean) => (e?: FormEvent) => {
    e?.preventDefault();
    const data = { ...f, obat_id: Number(f.obat_id), ed: f.ed || null, jumlah: keAngka(f.jumlah) ?? 0, harga_beli: keAngka(f.harga_beli) ?? 0 };
    simpan.mutate({ id: awal?.id, data }, {
      onSuccess: () => {
        if (!lanjut) return onClose();
        // Faktur yang sama biasanya berisi beberapa obat: tanggal, faktur, dan supplier dipertahankan.
        setF({ ...kosong, tanggal: f.tanggal, no_faktur: f.no_faktur, supplier: f.supplier });
        setTersimpan((n) => n + 1);
      },
    });
  };

  return (
    <Dialog open title={awal ? "Ubah penerimaan" : "Catat penerimaan"} onClose={onClose}
      footer={<>
        <button type="button" onClick={onClose}>{tersimpan ? "Selesai" : "Batal"}</button>
        {!awal && <button type="button" disabled={simpan.isPending} onClick={() => (document.getElementById("form-masuk") as HTMLFormElement).reportValidity() && kirim(true)()}>Simpan & tambah obat lain</button>}
        <button type="submit" form="form-masuk" className="primary" disabled={simpan.isPending}>{simpan.isPending ? "Menyimpan…" : "Simpan"}</button>
      </>}>
      <form id="form-masuk" className="dialog-body" onSubmit={kirim(false)}>
        {tersimpan > 0 && <div className="note" role="status">{tersimpan} obat dari faktur ini sudah tersimpan.</div>}
        <div className="grid-3">
          <Field label="Tanggal terima"><input required type="date" max={hariIni()} value={f.tanggal} onChange={set("tanggal")} /></Field>
          <Field label="No. faktur / surat jalan"><input value={f.no_faktur} onChange={set("no_faktur")} /></Field>
          <Field label="Supplier / PBF">
            <SuggestInput id="supplier" value={f.supplier} onChange={(v) => setF({ ...f, supplier: v })} options={ref.data?.supplier.map((r) => r.nilai) ?? []} />
          </Field>
        </div>
        <Field label="Obat" hint={obat.isError ? "Daftar obat gagal dimuat." : undefined}>
          <ObatSelect obat={obat.data ?? []} value={f.obat_id} idSaatIni={awal?.obat_id} onChange={(id) => setF({ ...f, obat_id: id })} />
        </Field>
        <div className="grid-2">
          <Field label="Nomor batch"><input value={f.batch} onChange={set("batch")} /></Field>
          <Field label="Tanggal kadaluarsa"><input type="date" value={f.ed} onChange={set("ed")} /></Field>
        </div>
        <div className="grid-2">
          <Field label="Jumlah masuk" hint="Dalam satuan yang sama dengan Data Obat (misal Strip, bukan Box).">
            <input required type="number" min={1} step={1} inputMode="numeric" value={f.jumlah} onChange={set("jumlah")} />
          </Field>
          <Field label="Harga beli per satuan (Rp)"><input type="number" min={0} step={1} inputMode="numeric" value={f.harga_beli} onChange={set("harga_beli")} /></Field>
        </div>
        <Field label="Keterangan"><input value={f.keterangan} onChange={set("keterangan")} /></Field>
        <FormError error={simpan.error} />
      </form>
    </Dialog>
  );
}
