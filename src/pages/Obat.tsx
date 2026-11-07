import { useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { q, useHapusObat, useSimpanObat } from "../api.ts";
import type { Obat, ObatInput, StatusStok } from "../shared/types.ts";
import { num, rupiah, STATUS_STOK } from "../format.ts";
import { DataTable, Dialog, EksporLink, FormError, QueryGate, Status } from "../components/ui.tsx";
import { Field, keAngka } from "../components/fields.tsx";

const col = createColumnHelper<Obat>();

export function ObatPage() {
  const obat = useQuery(q.obat());
  const [cari, setCari] = useState("");
  const [status, setStatus] = useState<StatusStok | "">("");
  const [nonaktif, setNonaktif] = useState(false);
  const [edit, setEdit] = useState<Obat | "baru" | null>(null);
  const hapus = useHapusObat();

  const columns = useMemo(() => [
    col.accessor("kode", { header: "Kode" }),
    col.accessor("nama", {
      header: "Nama obat",
      cell: (c) => <>{c.getValue()}{!c.row.original.aktif && <span className="muted"> (nonaktif)</span>}</>,
    }),
    col.accessor("kategori", { header: "Kategori" }),
    col.accessor("satuan", { header: "Satuan" }),
    col.accessor("harga", { header: "Harga jual", cell: (c) => rupiah(c.getValue()), meta: { num: true } }),
    col.accessor("stok_awal", { header: "Stok awal", cell: (c) => (c.getValue() === null ? "–" : num(c.getValue()!)), meta: { num: true } }),
    col.accessor("total_masuk", { header: "Masuk", cell: (c) => num(c.getValue()), meta: { num: true } }),
    col.accessor("total_keluar", { header: "Keluar", cell: (c) => num(c.getValue()), meta: { num: true } }),
    col.accessor("stok", { header: "Stok", cell: (c) => <b>{num(c.getValue())}</b>, meta: { num: true } }),
    col.accessor("stok_min", { header: "Minimal", cell: (c) => num(c.getValue()), meta: { num: true } }),
    col.accessor("nilai", { header: "Nilai", cell: (c) => rupiah(c.getValue()), meta: { num: true } }),
    col.accessor("status", { header: "Status", cell: (c) => <Status {...STATUS_STOK[c.getValue()]} /> }),
    col.display({
      id: "aksi",
      header: () => <span className="visually-hidden">Aksi</span>,
      meta: { actions: true },
      cell: (c) => {
        const o = c.row.original;
        return (
          <>
            <button type="button" className="small" onClick={() => setEdit(o)} aria-label={`Ubah ${o.nama}`}>Ubah</button>
            {o.jumlah_transaksi === 0 && (
              <button type="button" className="small danger" aria-label={`Hapus ${o.nama}`}
                onClick={() => window.confirm(`Hapus ${o.nama} (${o.kode})?`) && hapus.mutate(o.id)}>
                Hapus
              </button>
            )}
          </>
        );
      },
    }),
  ], [hapus]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Data Obat</h1>
          <p>Stok = stok awal + obat masuk − obat keluar. Kode obat boleh diubah kapan saja; semua transaksi lama tetap terhubung.</p>
        </div>
        <div className="head-actions">
          <EksporLink jenis="obat" params={{ cari, status, nonaktif: nonaktif ? "1" : undefined }} />
          <button type="button" className="primary" onClick={() => setEdit("baru")}>Tambah obat</button>
        </div>
      </div>

      <div className="toolbar">
        <Field label="Cari kode, nama, atau kategori">
          <input type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="contoh: paracetamol" />
        </Field>
        <Field label="Status stok">
          <select value={status} onChange={(e) => setStatus(e.target.value as StatusStok | "")}>
            <option value="">Semua</option>
            {(Object.keys(STATUS_STOK) as StatusStok[]).map((s) => <option key={s} value={s}>{STATUS_STOK[s].label}</option>)}
          </select>
        </Field>
        <label className="check"><input type="checkbox" checked={nonaktif} onChange={(e) => setNonaktif(e.target.checked)} /> Tampilkan obat nonaktif</label>
      </div>
      {hapus.error && <div style={{ marginBottom: 12 }}><FormError error={hapus.error} /></div>}

      <div className="panel">
        <QueryGate query={obat} isEmpty={(d) => d.length === 0} emptyTitle="Belum ada obat."
          emptyText={<>Tambahkan obat pertama dengan tombol <b>Tambah obat</b>.</>}>
          {(data) => (
            <DataTable
              data={data.filter((o) => (nonaktif || o.aktif) && (!status || o.status === status))}
              columns={columns}
              filter={cari}
              tone={(o) => STATUS_STOK[o.status].tone}
              emptyText="Tidak ada obat yang cocok dengan pencarian atau filter."
            />
          )}
        </QueryGate>
      </div>

      {edit && <ObatForm awal={edit === "baru" ? null : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function ObatForm({ awal, onClose }: { awal: Obat | null; onClose: () => void }) {
  const ref = useQuery(q.referensi());
  const simpan = useSimpanObat();
  const [f, setF] = useState({
    kode: awal?.kode ?? "",
    nama: awal?.nama ?? "",
    kategori: awal?.kategori ?? "",
    satuan: awal?.satuan ?? "",
    harga: awal ? String(awal.harga) : "",
    stok_min: awal ? String(awal.stok_min) : "",
    stok_awal: awal?.stok_awal == null ? "" : String(awal.stok_awal),
    aktif: awal?.aktif ?? true,
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const kodeBerubah = awal && f.kode.trim().toUpperCase() !== awal.kode;

  // Nilai lama yang sudah tidak ada di Referensi tetap ditampilkan supaya tidak hilang saat disimpan.
  const opsi = (jenis: "kategori" | "satuan", saatIni: string) => {
    const daftar = ref.data?.[jenis].map((r) => r.nilai) ?? [];
    return saatIni && !daftar.includes(saatIni) ? [saatIni, ...daftar] : daftar;
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const data: ObatInput = {
      kode: f.kode, nama: f.nama, kategori: f.kategori, satuan: f.satuan,
      harga: keAngka(f.harga) ?? 0, stok_min: keAngka(f.stok_min) ?? 0, stok_awal: keAngka(f.stok_awal), aktif: f.aktif,
    };
    simpan.mutate({ id: awal?.id, data }, { onSuccess: onClose });
  };

  return (
    <Dialog open title={awal ? `Ubah ${awal.nama}` : "Tambah obat"} onClose={onClose}
      footer={<>
        <button type="button" onClick={onClose}>Batal</button>
        <button type="submit" form="form-obat" className="primary" disabled={simpan.isPending}>
          {simpan.isPending ? "Menyimpan…" : awal ? "Simpan perubahan" : "Simpan obat"}
        </button>
      </>}>
      <form id="form-obat" className="dialog-body" onSubmit={submit}>
        <div className="grid-2">
          <Field label="Kode obat" hint="Huruf, angka, dan tanda -. Contoh OBT-0001.">
            <input required maxLength={20} value={f.kode} onChange={set("kode")} style={{ textTransform: "uppercase" }} autoFocus />
          </Field>
          <Field label="Nama obat"><input required value={f.nama} onChange={set("nama")} /></Field>
        </div>
        {kodeBerubah && (
          <div className="note">Kode akan diganti dari {awal.kode} ke {f.kode.trim().toUpperCase()}. Transaksi lama ikut kode baru, dan perubahan ini dicatat di Referensi.</div>
        )}
        <div className="grid-2">
          <Field label="Kategori">
            <select required value={f.kategori} onChange={set("kategori")}>
              <option value="">Pilih kategori…</option>
              {opsi("kategori", f.kategori).map((v) => <option key={v}>{v}</option>)}
            </select>
          </Field>
          <Field label="Satuan" hint="Satuan terkecil yang dijual, misal Strip.">
            <select required value={f.satuan} onChange={set("satuan")}>
              <option value="">Pilih satuan…</option>
              {opsi("satuan", f.satuan).map((v) => <option key={v}>{v}</option>)}
            </select>
          </Field>
        </div>
        <div className="grid-3">
          <Field label="Harga jual (Rp)"><input required type="number" min={0} step={1} inputMode="numeric" value={f.harga} onChange={set("harga")} /></Field>
          <Field label="Stok minimal"><input required type="number" min={0} step={1} inputMode="numeric" value={f.stok_min} onChange={set("stok_min")} /></Field>
          <Field label="Stok awal" hint="Kosongkan jika belum dihitung.">
            <input type="number" min={0} step={1} inputMode="numeric" value={f.stok_awal} onChange={set("stok_awal")} />
          </Field>
        </div>
        <label className="check">
          <input type="checkbox" checked={f.aktif} onChange={(e) => setF({ ...f, aktif: e.target.checked })} />
          Obat aktif (muncul di pilihan transaksi dan ringkasan)
        </label>
        <FormError error={simpan.error} />
      </form>
    </Dialog>
  );
}
