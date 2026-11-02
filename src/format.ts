import type { StatusEd, StatusStok } from "./shared/types.ts";

const rp = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const angka = new Intl.NumberFormat("id-ID");
const tgl = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const bln = new Intl.DateTimeFormat("id-ID", { month: "short", year: "numeric", timeZone: "UTC" });

export const rupiah = (n: number) => rp.format(n);
export const num = (n: number) => angka.format(n);
export const tanggal = (s: string | null | undefined) => (s ? tgl.format(new Date(s + "T00:00:00Z")) : "");
export const bulan = (yyyymm: string) => bln.format(new Date(yyyymm + "-01T00:00:00Z"));

export type Tone = "danger" | "danger-strong" | "warn" | "muted" | undefined;

export const STATUS_STOK: Record<StatusStok, { label: string; kelas: string; tone: Tone }> = {
  HABIS: { label: "Habis", kelas: "danger", tone: "danger-strong" },
  KRITIS: { label: "Kritis", kelas: "danger", tone: "danger" },
  MENIPIS: { label: "Menipis", kelas: "warn", tone: "warn" },
  AMAN: { label: "Aman", kelas: "ok", tone: undefined },
  BELUM_DIISI: { label: "Isi stok awal", kelas: "muted", tone: "muted" },
};

export const STATUS_ED: Record<StatusEd, { label: string; kelas: string; tone: Tone }> = {
  EXPIRED: { label: "Expired", kelas: "danger", tone: "danger-strong" },
  ED30: { label: "≤ 30 hari", kelas: "danger", tone: "danger" },
  ED60: { label: "≤ 60 hari", kelas: "warn", tone: "warn" },
  ED90: { label: "≤ 90 hari", kelas: "warn", tone: "warn" },
  AMAN: { label: "Aman", kelas: "ok", tone: undefined },
};

export function sisaHariTeks(n: number) {
  if (n < 0) return `lewat ${-n} hari`;
  if (n === 0) return "hari ini";
  return `${n} hari lagi`;
}
