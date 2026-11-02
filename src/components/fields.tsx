import type { ReactNode } from "react";
import type { Obat } from "../shared/types.ts";
import { num } from "../format.ts";

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      {label}
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

/** Pilihan obat aktif, diurutkan per kode, dengan stok saat ini sebagai petunjuk. */
export function ObatSelect({ obat, value, onChange, required = true, idSaatIni }: {
  obat: Obat[];
  value: number | "";
  onChange: (id: number | "") => void;
  required?: boolean;
  idSaatIni?: number;
}) {
  const pilihan = obat.filter((o) => o.aktif || o.id === idSaatIni);
  return (
    <select required={required} value={value} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : "")}>
      <option value="">Pilih obat…</option>
      {pilihan.map((o) => (
        <option key={o.id} value={o.id}>
          {o.kode} · {o.nama} (stok {num(o.stok)} {o.satuan})
        </option>
      ))}
    </select>
  );
}

/** Input dengan saran dari daftar Referensi, tapi tetap boleh diketik bebas. */
export function SuggestInput({ id, value, onChange, options, placeholder }: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
}) {
  return (
    <>
      <input list={`${id}-list`} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      <datalist id={`${id}-list`}>
        {options.map((o) => <option key={o} value={o} />)}
      </datalist>
    </>
  );
}

export const keAngka = (s: string): number | null => (s.trim() === "" ? null : Number(s));
