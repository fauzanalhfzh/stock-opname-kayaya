import { LABEL_ED, LABEL_STOK, type StatusEd, type StatusStok } from "./shared/types.ts";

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
  HABIS: { label: LABEL_STOK.HABIS, kelas: "danger", tone: "danger-strong" },
  KRITIS: { label: LABEL_STOK.KRITIS, kelas: "danger", tone: "danger" },
  MENIPIS: { label: LABEL_STOK.MENIPIS, kelas: "warn", tone: "warn" },
  AMAN: { label: LABEL_STOK.AMAN, kelas: "ok", tone: undefined },
  BELUM_DIISI: { label: LABEL_STOK.BELUM_DIISI, kelas: "muted", tone: "muted" },
};

export const STATUS_ED: Record<StatusEd, { label: string; kelas: string; tone: Tone }> = {
  EXPIRED: { label: LABEL_ED.EXPIRED, kelas: "danger", tone: "danger-strong" },
  ED30: { label: LABEL_ED.ED30, kelas: "danger", tone: "danger" },
  ED60: { label: LABEL_ED.ED60, kelas: "warn", tone: "warn" },
  ED90: { label: LABEL_ED.ED90, kelas: "warn", tone: "warn" },
  AMAN: { label: LABEL_ED.AMAN, kelas: "ok", tone: undefined },
};

export function sisaHariTeks(n: number) {
  if (n < 0) return `lewat ${-n} hari`;
  if (n === 0) return "hari ini";
  return `${n} hari lagi`;
}
