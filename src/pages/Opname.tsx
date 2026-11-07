import { Fragment, useEffect, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { q, useHapusBaris, useSimpanSo } from "../api.ts";
import { hariIni, type Obat, type SoBatch, type SoGroup } from "../shared/types.ts";
import { num, rupiah, sisaHariTeks, STATUS_ED, tanggal } from "../format.ts";
import { Dialog, EksporLink, FormError, QueryGate, Status } from "../components/ui.tsx";
import { Field, keAngka, ObatSelect, SuggestInput } from "../components/fields.tsx";

type Edit = { batch: SoBatch | null; obat_id?: number };

export function OpnamePage() {
  const sesi = useQuery(q.soSesi());
  const obat = useQuery(q.obat());
  const [tgl, setTgl] = useState("");
  const [edit, setEdit] = useState<Edit | null>(null);
  const hapus = useHapusBaris("so");

  // Buka sesi terbaru secara otomatis; jika belum ada sesi, mulai dari hari ini.
  useEffect(() => {
    if (!tgl && sesi.data) setTgl(sesi.data[0]?.tanggal ?? hariIni());
  }, [sesi.data, tgl]);

  const grup = useQuery(q.so(tgl));
  const sudah = new Set(grup.data?.map((g) => g.obat_id));
  const belum = (obat.data ?? []).filter((o) => o.aktif && !sudah.has(o.id));
  const sesiAda = sesi.data?.some((s) => s.tanggal === tgl);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Stock Opname</h1>
          <p>Hitung fisik per batch. Selisih dihitung per obat: total fisik semua batch − stok sistem pada tanggal SO.</p>
        </div>
        <div className="head-actions">
          {sesiAda && <EksporLink jenis="so" params={{ tanggal: tgl }} />}
          <button type="button" className="primary" disabled={!tgl} onClick={() => setEdit({ batch: null })}>Tambah hasil hitung</button>
        </div>
      </div>

      <div className="toolbar">
        <Field label="Sesi stock opname">
          <select value={sesiAda ? tgl : ""} onChange={(e) => e.target.value && setTgl(e.target.value)}>
            {!sesiAda && <option value="">Sesi baru ({tanggal(tgl)})</option>}
            {sesi.data?.map((s) => (
              <option key={s.tanggal} value={s.tanggal}>
                {tanggal(s.tanggal)} · {s.jumlah_obat} obat · {s.jumlah_selisih} selisih
              </option>
            ))}
          </select>
        </Field>
        <Field label="Mulai sesi baru pada tanggal">
          <input type="date" max={hariIni()} value={sesiAda ? "" : tgl} onChange={(e) => e.target.value && setTgl(e.target.value)} />
        </Field>
      </div>
      {sesi.isError && <div className="alert" role="alert" style={{ marginBottom: 12 }}>{sesi.error.message}</div>}
      {hapus.error && <div style={{ marginBottom: 12 }}><FormError error={hapus.error} /></div>}

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head">
          <h2>Hasil hitung {tgl && tanggal(tgl)}</h2>
          {grup.data && grup.data.length > 0 && <Ringkas grup={grup.data} />}
        </div>
        {!tgl ? (
          <div className="state">Memuat sesi…</div>
        ) : (
          <QueryGate query={grup} isEmpty={(d) => d.length === 0} emptyTitle="Belum ada hasil hitung di sesi ini."
            emptyText={<>Pilih obat dari daftar <b>Belum dihitung</b> di bawah, atau tekan <b>Tambah hasil hitung</b>.</>}>
            {(data) => (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Obat / batch</th><th>Rak</th><th>Kadaluarsa</th>
                      <th className="num">Stok sistem</th><th className="num">Fisik</th><th className="num">Selisih</th>
                      <th className="num">Nilai selisih</th><th>Keterangan</th><th><span className="visually-hidden">Aksi</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((g) => (
                      <Fragment key={g.obat_id}>
                        <tr className="so-group" data-tone={g.selisih < 0 ? "danger" : g.selisih > 0 ? "warn" : undefined}>
                          <td>{g.nama} <span className="muted">{g.kode}</span></td>
                          <td colSpan={2} className="muted">{g.batches.length} batch</td>
                          <td className="num">{num(g.stok_sistem)}</td>
                          <td className="num">{num(g.total_fisik)}</td>
                          <td className={`num ${g.selisih < 0 ? "minus" : g.selisih > 0 ? "plus" : ""}`}>{g.selisih > 0 ? "+" : ""}{num(g.selisih)}</td>
                          <td className={`num ${g.nilai_selisih < 0 ? "minus" : ""}`}>{rupiah(g.nilai_selisih)}</td>
                          <td />
                          <td className="actions">
                            <button type="button" className="small" onClick={() => setEdit({ batch: null, obat_id: g.obat_id })} aria-label={`Tambah batch ${g.nama}`}>+ Batch</button>
                          </td>
                        </tr>
                        {g.batches.map((b) => (
                          <tr key={b.id} className="so-batch" data-tone={b.status_ed ? STATUS_ED[b.status_ed].tone : undefined}>
                            <td>{b.batch || <span className="muted">tanpa no. batch</span>}</td>
                            <td>{b.rak || "–"}</td>
                            <td>
                              {b.ed ? <>{tanggal(b.ed)} {b.status_ed && b.status_ed !== "AMAN" && <Status {...STATUS_ED[b.status_ed]} />}<div className="muted">{sisaHariTeks(b.sisa_hari!)}</div></> : "–"}
                            </td>
                            <td />
                            <td className="num">{num(b.fisik)}</td>
                            <td colSpan={2} />
                            <td>
                              {b.keterangan}
                              {b.keterangan === "Sesuai" && g.selisih !== 0 && <div className="status warn">Ada selisih, periksa keterangan</div>}
                            </td>
                            <td className="actions">
                              <button type="button" className="small" onClick={() => setEdit({ batch: b })} aria-label={`Ubah batch ${b.batch} ${g.nama}`}>Ubah</button>
                              <button type="button" className="small danger" aria-label={`Hapus batch ${b.batch} ${g.nama}`}
                                onClick={() => window.confirm(`Hapus hasil hitung ${g.nama} batch ${b.batch || "tanpa nomor"}?`) && hapus.mutate(b.id)}>Hapus</button>
                            </td>
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </QueryGate>
        )}
      </div>

      {tgl && obat.data && (
        <section className="panel" aria-labelledby="belum">
          <div className="panel-head">
            <h2 id="belum">Belum dihitung di sesi ini ({belum.length})</h2>
          </div>
          {belum.length === 0 ? (
            <div className="state">Semua obat aktif sudah dihitung.</div>
          ) : (
            <ul className="chips panel-body">
              {belum.map((o) => (
                <li key={o.id}>
                  <span>{o.nama} <span className="muted">{o.kode} · stok sistem sekarang {num(o.stok)} {o.satuan}</span></span>
                  <button type="button" className="small" onClick={() => setEdit({ batch: null, obat_id: o.id })} aria-label={`Hitung ${o.nama}`}>Hitung</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {edit && tgl && <SoForm tgl={tgl} edit={edit} obat={obat.data ?? []} onClose={() => setEdit(null)} />}
    </>
  );
}

function Ringkas({ grup }: { grup: SoGroup[] }) {
  const selisih = grup.filter((g) => g.selisih !== 0).length;
  const kurang = grup.filter((g) => g.nilai_selisih < 0).reduce((s, g) => s + g.nilai_selisih, 0);
  return (
    <span className="muted">
      {grup.length} obat · {selisih} selisih · nilai kurang <span className={kurang < 0 ? "minus" : ""}>{rupiah(kurang)}</span>
    </span>
  );
}

function SoForm({ tgl, edit, obat, onClose }: { tgl: string; edit: Edit; obat: Obat[]; onClose: () => void }) {
  const ref = useQuery(q.referensi());
  const simpan = useSimpanSo();
  const b = edit.batch;
  const [f, setF] = useState({
    obat_id: (b?.obat_id ?? edit.obat_id ?? "") as number | "",
    rak: b?.rak ?? "", batch: b?.batch ?? "", ed: b?.ed ?? "",
    fisik: b ? String(b.fisik) : "", keterangan: b?.keterangan ?? "Sesuai",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const ket = ref.data?.keterangan.map((r) => r.nilai) ?? ["Sesuai"];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const data = { tanggal: b?.tanggal ?? tgl, obat_id: Number(f.obat_id), rak: f.rak, batch: f.batch, ed: f.ed || null, fisik: keAngka(f.fisik) ?? 0, keterangan: f.keterangan };
    simpan.mutate({ id: b?.id, data }, { onSuccess: onClose });
  };

  return (
    <Dialog open title={b ? "Ubah hasil hitung" : `Hasil hitung ${tanggal(tgl)}`} onClose={onClose}
      footer={<>
        <button type="button" onClick={onClose}>Batal</button>
        <button type="submit" form="form-so" className="primary" disabled={simpan.isPending}>{simpan.isPending ? "Menyimpan…" : "Simpan"}</button>
      </>}>
      <form id="form-so" className="dialog-body" onSubmit={submit}>
        <Field label="Obat"><ObatSelect obat={obat} value={f.obat_id} idSaatIni={b?.obat_id} onChange={(id) => setF({ ...f, obat_id: id })} /></Field>
        <div className="grid-3">
          <Field label="Lokasi rak">
            <SuggestInput id="rak" value={f.rak} onChange={(v) => setF({ ...f, rak: v })} options={ref.data?.rak.map((r) => r.nilai) ?? []} />
          </Field>
          <Field label="Nomor batch"><input value={f.batch} onChange={set("batch")} /></Field>
          <Field label="Tanggal kadaluarsa"><input type="date" value={f.ed} onChange={set("ed")} /></Field>
        </div>
        <div className="grid-2">
          <Field label="Stok fisik batch ini" hint="Hasil hitung di rak, dalam satuan Data Obat.">
            <input required type="number" min={0} step={1} inputMode="numeric" value={f.fisik} onChange={set("fisik")} autoFocus={!!f.obat_id} />
          </Field>
          <Field label="Keterangan">
            <select value={f.keterangan} onChange={set("keterangan")}>
              {(ket.includes(f.keterangan) ? ket : [f.keterangan, ...ket]).map((k) => <option key={k}>{k}</option>)}
            </select>
          </Field>
        </div>
        <FormError error={simpan.error} />
      </form>
    </Dialog>
  );
}
