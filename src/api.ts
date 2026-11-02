import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  Dashboard, Keluar, KeluarInput, Masuk, MasukInput, Obat, ObatInput, Referensi, RiwayatKode, SoGroup, SoInput, SoSesi,
} from "./shared/types.ts";

export class ApiError extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    });
  } catch {
    throw new ApiError("Server tidak bisa dihubungi. Pastikan server stok obat sedang berjalan.");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.pesan ?? `Permintaan gagal (kode ${res.status}).`);
  return data as T;
}

const qs = (p: Record<string, string | number | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== "") s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : "";
};

export const q = {
  obat: () => queryOptions({ queryKey: ["obat"], queryFn: () => request<Obat[]>("/obat") }),
  riwayatKode: () => queryOptions({ queryKey: ["riwayat-kode"], queryFn: () => request<RiwayatKode[]>("/riwayat-kode") }),
  masuk: (dari?: string, sampai?: string) =>
    queryOptions({ queryKey: ["masuk", dari, sampai], queryFn: () => request<Masuk[]>(`/masuk${qs({ dari, sampai })}`) }),
  keluar: (dari?: string, sampai?: string) =>
    queryOptions({ queryKey: ["keluar", dari, sampai], queryFn: () => request<Keluar[]>(`/keluar${qs({ dari, sampai })}`) }),
  soSesi: () => queryOptions({ queryKey: ["so-sesi"], queryFn: () => request<SoSesi[]>("/so/sesi") }),
  so: (tanggal: string) =>
    queryOptions({ queryKey: ["so", tanggal], queryFn: () => request<SoGroup[]>(`/so${qs({ tanggal })}`), enabled: !!tanggal }),
  referensi: () => queryOptions({ queryKey: ["referensi"], queryFn: () => request<Referensi>("/referensi") }),
  dashboard: (dari: string, sampai: string, batasEd: number) =>
    queryOptions({
      queryKey: ["dashboard", dari, sampai, batasEd],
      queryFn: () => request<Dashboard>(`/dashboard${qs({ dari, sampai, batasEd })}`),
    }),
};

/** Setiap perubahan bisa memengaruhi stok, dashboard, dan SO, jadi semua cache disegarkan. */
function useSimpan<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries() });
}

const kirim = (method: "POST" | "PUT", path: string, data: unknown) => request(path, { method, body: JSON.stringify(data) });
const hapus = (path: string) => request(path, { method: "DELETE" });

export const useSimpanObat = () =>
  useSimpan(({ id, data }: { id?: number; data: ObatInput }) => (id ? kirim("PUT", `/obat/${id}`, data) : kirim("POST", "/obat", data)));
export const useHapusObat = () => useSimpan((id: number) => hapus(`/obat/${id}`));

export const useSimpanMasuk = () =>
  useSimpan(({ id, data }: { id?: number; data: MasukInput }) => (id ? kirim("PUT", `/masuk/${id}`, data) : kirim("POST", "/masuk", data)));
export const useSimpanKeluar = () =>
  useSimpan(({ id, data }: { id?: number; data: KeluarInput }) => (id ? kirim("PUT", `/keluar/${id}`, data) : kirim("POST", "/keluar", data)));
export const useSimpanSo = () =>
  useSimpan(({ id, data }: { id?: number; data: SoInput }) => (id ? kirim("PUT", `/so/${id}`, data) : kirim("POST", "/so", data)));
export const useHapusBaris = (tabel: "masuk" | "keluar" | "so") => useSimpan((id: number) => hapus(`/${tabel}/${id}`));

export const useRestore = () =>
  useSimpan((isi: unknown) => kirim("POST", "/restore", isi) as Promise<{ dipulihkan: Record<string, number> }>);

export const useTambahReferensi = () => useSimpan((v: { jenis: string; nilai: string }) => kirim("POST", "/referensi", v));
export const useHapusReferensi = () => useSimpan((id: number) => hapus(`/referensi/${id}`));
