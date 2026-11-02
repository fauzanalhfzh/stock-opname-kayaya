import { Field } from "./fields.tsx";

export function Periode({ dari, sampai, setDari, setSampai }: {
  dari: string;
  sampai: string;
  setDari: (v: string) => void;
  setSampai: (v: string) => void;
}) {
  return (
    <>
      <Field label="Dari tanggal"><input type="date" value={dari} max={sampai || undefined} onChange={(e) => setDari(e.target.value)} /></Field>
      <Field label="Sampai tanggal"><input type="date" value={sampai} min={dari || undefined} onChange={(e) => setSampai(e.target.value)} /></Field>
      {(dari || sampai) && (
        <button type="button" onClick={() => { setDari(""); setSampai(""); }}>Tampilkan semua tanggal</button>
      )}
    </>
  );
}
