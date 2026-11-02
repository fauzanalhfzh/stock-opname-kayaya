import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { q } from "../api.ts";
import { hariIni, type Dashboard } from "../shared/types.ts";
import { bulan, num, rupiah, sisaHariTeks, STATUS_ED, STATUS_STOK, tanggal } from "../format.ts";
import { QueryGate, Status } from "../components/ui.tsx";
import { Field } from "../components/fields.tsx";

export function DashboardPage() {
  const today = hariIni();
  const [dari, setDari] = useState(`${today.slice(0, 7)}-01`);
  const [sampai, setSampai] = useState(today);
  const [batasEd, setBatasEd] = useState(90);
  const query = useQuery(q.dashboard(dari, sampai, batasEd));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Ringkasan</h1>
          <p>Kondisi stok hari ini dan pergerakan obat pada periode yang dipilih.</p>
        </div>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <Field label="Dari"><input type="date" value={dari} max={sampai} onChange={(e) => e.target.value && setDari(e.target.value)} /></Field>
          <Field label="Sampai"><input type="date" value={sampai} min={dari} onChange={(e) => e.target.value && setSampai(e.target.value)} /></Field>
          <Field label="Peringatan ED">
            <select value={batasEd} onChange={(e) => setBatasEd(Number(e.target.value))}>
              {[30, 60, 90, 180].map((d) => <option key={d} value={d}>≤ {d} hari</option>)}
            </select>
          </Field>
        </div>
      </div>
      <QueryGate query={query}>{(d) => <Isi d={d} batasEd={batasEd} />}</QueryGate>
    </>
  );
}

function Isi({ d, batasEd }: { d: Dashboard; batasEd: number }) {
  const expired = d.ed.filter((e) => e.status_ed === "EXPIRED").length;
  const ed30 = d.ed.filter((e) => e.status_ed === "ED30").length;
  const tindakan = expired + ed30 + d.persediaan.habis + d.persediaan.kritis;

  if (d.persediaan.jumlah_item === 0)
    return (
      <div className="panel state">
        <strong>Belum ada obat yang terdaftar.</strong>
        Mulai dengan menambahkan obat di <Link to="/obat">Data Obat</Link>, lalu catat penerimaan di <Link to="/masuk">Obat Masuk</Link>.
      </div>
    );

  return (
    <>
      {/* Titik fokus halaman: hal yang harus ditindak hari ini. */}
      <section className="panel attention" aria-labelledby="perlu-tindakan">
        <h2 id="perlu-tindakan">{tindakan === 0 ? "Tidak ada yang perlu ditindak hari ini" : "Perlu ditindak"}</h2>
        {tindakan > 0 && (
          <ul>
            <li data-tone={expired ? "danger" : undefined}><b>{expired}</b>batch sudah expired <a href="#ed">Lihat daftar</a></li>
            <li data-tone={ed30 ? "danger" : undefined}><b>{ed30}</b>batch expired ≤ 30 hari <a href="#ed">Lihat daftar</a></li>
            <li data-tone={d.persediaan.habis ? "danger" : undefined}><b>{d.persediaan.habis}</b>obat stoknya habis <a href="#stok-rendah">Lihat daftar</a></li>
            <li data-tone={d.persediaan.kritis ? "warn" : undefined}><b>{d.persediaan.kritis}</b>obat di bawah stok minimal <a href="#stok-rendah">Lihat daftar</a></li>
          </ul>
        )}
        {d.persediaan.belum_diisi > 0 && (
          <p className="muted" style={{ margin: 0 }}>
            {d.persediaan.belum_diisi} obat belum diisi stok awalnya, jadi belum ikut dihitung. <Link to="/obat">Lengkapi di Data Obat</Link>.
          </p>
        )}
      </section>

      <div className="figures">
        <div className="panel figure">
          <div className="label">Nilai persediaan (harga jual)</div>
          <div className="value">{rupiah(d.persediaan.total_nilai)}</div>
          <div className="sub">{num(d.persediaan.jumlah_item)} obat aktif · {num(d.persediaan.total_unit)} unit</div>
        </div>
        <div className="panel figure">
          <div className="label">Obat keluar, {tanggal(d.periode.dari)} – {tanggal(d.periode.sampai)}</div>
          <div className="value">{rupiah(d.keluar.nilai)}</div>
          <div className="sub">{num(d.keluar.unit)} unit · {num(d.keluar.transaksi)} transaksi</div>
        </div>
        <div className="panel figure">
          <div className="label">Obat masuk, periode yang sama</div>
          <div className="value">{rupiah(d.masuk.nilai)}</div>
          <div className="sub">{num(d.masuk.unit)} unit (harga beli)</div>
        </div>
        <div className="panel figure">
          <div className="label">Stock opname terakhir</div>
          {d.so.tanggal ? (
            <>
              <div className="value">{rupiah(d.so.nilai_kurang + d.so.nilai_lebih)}</div>
              <div className="sub">{tanggal(d.so.tanggal)} · {num(d.so.obat_selisih)} obat selisih</div>
            </>
          ) : (
            <div className="sub">Belum ada. <Link to="/opname">Mulai stock opname</Link></div>
          )}
        </div>
      </div>

      <div className="cols">
        <section className="panel" id="ed" aria-labelledby="judul-ed">
          <div className="panel-head">
            <h2 id="judul-ed">Kadaluarsa ≤ {batasEd} hari</h2>
            <span className="muted">Dari SO terakhir dan obat masuk setelahnya</span>
          </div>
          {d.ed.length === 0 ? (
            <div className="state">Tidak ada batch yang mendekati kadaluarsa.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Obat</th><th>Batch</th><th>Kadaluarsa</th><th className="num">Jumlah</th><th>Status</th></tr></thead>
                <tbody>
                  {d.ed.map((e, i) => (
                    <tr key={i} data-tone={STATUS_ED[e.status_ed].tone}>
                      <td>{e.nama}<div className="muted">{e.kode}{e.rak && ` · ${e.rak}`}</div></td>
                      <td>{e.batch || "–"}<div className="muted">{e.sumber === "SO" ? "hasil SO" : "baru masuk"}</div></td>
                      <td>{tanggal(e.ed)}<div className="muted">{sisaHariTeks(e.sisa_hari)}</div></td>
                      <td className="num">{num(e.jumlah)}</td>
                      <td><Status {...STATUS_ED[e.status_ed]} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel" id="stok-rendah" aria-labelledby="judul-rendah">
          <div className="panel-head">
            <h2 id="judul-rendah">Stok di bawah minimal</h2>
            <span className="muted">Saran pesan = 2 × stok minimal − stok</span>
          </div>
          {d.stok_rendah.length === 0 ? (
            <div className="state">Semua stok di atas batas minimal.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Obat</th><th className="num">Stok</th><th className="num">Minimal</th><th className="num">Saran pesan</th><th>Status</th></tr></thead>
                <tbody>
                  {d.stok_rendah.map((o) => (
                    <tr key={o.id} data-tone={STATUS_STOK[o.status].tone}>
                      <td>{o.nama}<div className="muted">{o.kode}</div></td>
                      <td className="num">{num(o.stok)} {o.satuan}</td>
                      <td className="num">{num(o.stok_min)}</td>
                      <td className="num">{num(Math.max(0, 2 * o.stok_min - o.stok))}</td>
                      <td><Status {...STATUS_STOK[o.status]} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <div className="cols">
        <section className="panel" aria-labelledby="judul-bulanan">
          <div className="panel-head"><h2 id="judul-bulanan">Pergerakan 12 bulan (unit)</h2></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Bulan</th><th className="num">Keluar</th><th className="num">Masuk</th></tr></thead>
              <tbody>
                {[...d.bulanan].reverse().map((b) => (
                  <tr key={b.bulan}><td>{bulan(b.bulan)}</td><td className="num">{num(b.keluar)}</td><td className="num">{num(b.masuk)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <section className="panel" aria-labelledby="judul-kategori">
            <div className="panel-head"><h2 id="judul-kategori">Nilai persediaan per kategori</h2></div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Kategori</th><th className="num">Obat</th><th className="num">Nilai</th></tr></thead>
                <tbody>
                  {d.persediaan.per_kategori.map((k) => (
                    <tr key={k.kategori}><td>{k.kategori}</td><td className="num">{num(k.item)}</td><td className="num">{rupiah(k.nilai)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {d.so.tanggal && (
            <section className="panel" aria-labelledby="judul-so">
              <div className="panel-head">
                <h2 id="judul-so">Hasil SO {tanggal(d.so.tanggal)}</h2>
                <Link to="/opname">Buka</Link>
              </div>
              <div className="table-wrap">
                <table>
                  <tbody>
                    <tr><td>Nilai selisih kurang</td><td className="num minus">{rupiah(d.so.nilai_kurang)}</td></tr>
                    <tr><td>Nilai selisih lebih</td><td className="num">{rupiah(d.so.nilai_lebih)}</td></tr>
                    {d.so.per_keterangan.map((k) => (
                      <tr key={k.keterangan}><td>Baris berketerangan {k.keterangan}</td><td className="num">{num(k.baris)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
