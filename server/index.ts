import { Hono, type Context } from "hono";
import { basicAuth } from "hono/basic-auth";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { existsSync } from "node:fs";
import { dbPath } from "./db.ts";
import * as repo from "./repo.ts";
import * as ekspor from "./export.ts";
import { hariIni } from "../src/shared/types.ts";

// --prod dipakai oleh `npm start` di server hosting.
const prod = process.argv.includes("--prod");
const user = process.env.APP_USER ?? "admin";
const password = process.env.APP_PASSWORD;

if (prod && !password && process.env.ALLOW_NO_AUTH !== "1") {
  console.error("APP_PASSWORD belum diisi. Di server publik aplikasi ini wajib dikunci kata sandi.");
  console.error("Isi variabel APP_PASSWORD (dan opsional APP_USER), atau ALLOW_NO_AUTH=1 jika hanya dipakai di jaringan internal.");
  process.exit(1);
}

const app = new Hono();
const api = new Hono();

// Untuk pemeriksaan kesehatan dari layanan hosting; tidak membuka data apa pun.
app.get("/api/health", (c) => c.json({ ok: true }));
if (password) app.use("*", basicAuth({ username: user, password, realm: "Stok Obat" }));

const idParam = (c: Context) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id) || id < 1) throw new repo.InputError("ID tidak valid.");
  return id;
};
const body = async (c: Context) => {
  try {
    return (await c.req.json()) as Record<string, unknown>;
  } catch {
    throw new repo.InputError("Data yang dikirim tidak terbaca.");
  }
};

api.get("/obat", (c) => c.json(repo.daftarObat()));
api.post("/obat", async (c) => c.json(repo.tambahObat(await body(c)), 201));
api.put("/obat/:id", async (c) => c.json(repo.ubahObat(idParam(c), await body(c))));
api.delete("/obat/:id", (c) => (repo.hapusObat(idParam(c)), c.body(null, 204)));
api.get("/riwayat-kode", (c) => c.json(repo.riwayatKode()));

api.get("/masuk", (c) => c.json(repo.daftarMasuk(c.req.query("dari"), c.req.query("sampai"))));
api.post("/masuk", async (c) => c.json({ id: repo.simpanMasuk(await body(c)) }, 201));
api.put("/masuk/:id", async (c) => c.json({ id: repo.simpanMasuk(await body(c), idParam(c)) }));
api.delete("/masuk/:id", (c) => (repo.hapusBaris("masuk", idParam(c)), c.body(null, 204)));

api.get("/keluar", (c) => c.json(repo.daftarKeluar(c.req.query("dari"), c.req.query("sampai"))));
api.post("/keluar", async (c) => c.json({ id: repo.simpanKeluar(await body(c)) }, 201));
api.put("/keluar/:id", async (c) => c.json({ id: repo.simpanKeluar(await body(c), idParam(c)) }));
api.delete("/keluar/:id", (c) => (repo.hapusBaris("keluar", idParam(c)), c.body(null, 204)));

api.get("/so/sesi", (c) => c.json(repo.sesiSo()));
api.get("/so", (c) => {
  const t = c.req.query("tanggal");
  if (!t) throw new repo.InputError("Tanggal SO wajib dipilih.");
  return c.json(repo.grupSo(t));
});
api.post("/so", async (c) => c.json({ id: repo.simpanSo(await body(c)) }, 201));
api.put("/so/:id", async (c) => c.json({ id: repo.simpanSo(await body(c), idParam(c)) }));
api.delete("/so/:id", (c) => (repo.hapusBaris("so", idParam(c)), c.body(null, 204)));

api.get("/referensi", (c) => c.json(repo.daftarReferensi()));
api.post("/referensi", async (c) => {
  const b = await body(c);
  repo.tambahReferensi(b.jenis, b.nilai);
  return c.json(repo.daftarReferensi(), 201);
});
api.delete("/referensi/:id", (c) => (repo.hapusReferensi(idParam(c)), c.body(null, 204)));

api.get("/dashboard", (c) => {
  const today = hariIni();
  const dari = c.req.query("dari") ?? `${today.slice(0, 7)}-01`;
  const sampai = c.req.query("sampai") ?? today;
  const batas = Number(c.req.query("batasEd") ?? 90);
  return c.json(repo.dashboard(dari, sampai, Number.isFinite(batas) ? batas : 90));
});

api.get("/backup", (c) => {
  c.header("Content-Disposition", `attachment; filename="backup-stok-obat-${hariIni()}.json"`);
  return c.json(repo.backup());
});

api.post("/restore", async (c) => c.json({ dipulihkan: repo.restore(await body(c)) }));

const kirimExcel = (c: Context, f: ekspor.HasilEkspor) =>
  c.body(new Uint8Array(f.isi), 200, {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="${f.nama}"`,
  });
api.get("/ekspor/lengkap", async (c) => kirimExcel(c, await ekspor.eksporLengkap()));
api.get("/ekspor/obat", async (c) =>
  kirimExcel(c, await ekspor.eksporObat({ cari: c.req.query("cari"), status: c.req.query("status"), nonaktif: c.req.query("nonaktif") === "1" })));
api.get("/ekspor/masuk", async (c) => kirimExcel(c, await ekspor.eksporMasuk(c.req.query("dari"), c.req.query("sampai"))));
api.get("/ekspor/keluar", async (c) => kirimExcel(c, await ekspor.eksporKeluar(c.req.query("dari"), c.req.query("sampai"))));
api.get("/ekspor/so", async (c) => kirimExcel(c, await ekspor.eksporSo(c.req.query("tanggal") ?? "")));

api.onError((err, c) => {
  if (err instanceof repo.InputError) return c.json({ pesan: err.message }, err.status);
  console.error(err);
  return c.json({ pesan: "Terjadi kesalahan di server. Coba lagi, atau periksa log server." }, 500);
});
api.notFound((c) => c.json({ pesan: "Alamat API tidak ditemukan." }, 404));

app.route("/api", api);
app.all("/api/*", (c) => c.json({ pesan: "Alamat API tidak ditemukan." }, 404));

// Mode produksi: sajikan hasil build frontend dari folder dist.
if (existsSync("dist/index.html")) {
  app.use("/*", serveStatic({ root: "./dist" }));
  app.get("*", serveStatic({ path: "./dist/index.html" }));
}

// Saat dev dipakai API_PORT, karena alat dev sering mengisi PORT untuk server Vite.
// Di hosting (--prod), PORT dari penyedia hosting dipakai.
const port = Number(process.env.API_PORT ?? (prod ? process.env.PORT : undefined) ?? 3001);
// HOST=127.0.0.1 membatasi akses hanya lewat reverse proxy (Caddy/Nginx) di mesin yang sama.
serve({ fetch: app.fetch, port, hostname: process.env.HOST || undefined }, () => {
  console.log(`Server stok obat jalan di port ${port}  (database: ${dbPath}, kata sandi: ${password ? "aktif" : "TIDAK aktif"})`);
});
