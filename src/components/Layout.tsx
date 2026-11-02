import { useEffect, useState } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";

const NAV = [
  { to: "/", label: "Ringkasan" },
  { to: "/obat", label: "Data Obat" },
  { to: "/masuk", label: "Obat Masuk" },
  { to: "/keluar", label: "Obat Keluar" },
  { to: "/opname", label: "Stock Opname" },
  { to: "/referensi", label: "Referensi" },
] as const;

type Tema = "light" | "dark";

function temaAwal(): Tema {
  const t = document.documentElement.dataset.theme;
  if (t === "light" || t === "dark") return t;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const [tema, setTema] = useState<Tema>(temaAwal);
  const path = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => setOpen(false), [path]);

  const gantiTema = () => {
    const t: Tema = tema === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem("tema", t); } catch { /* penyimpanan browser diblokir: tema tetap berlaku sampai muat ulang */ }
    setTema(t);
  };

  return (
    <div className="shell">
      <aside className="sidebar" data-open={open}>
        <div className="brand">
          <div>
            Stok Obat
            <small>Apotek / Klinik</small>
          </div>
          <button type="button" className="menu-btn small" aria-expanded={open} aria-controls="nav-utama" onClick={() => setOpen((o) => !o)}>
            {open ? "Tutup menu" : "Menu"}
          </button>
        </div>
        <nav id="nav-utama" className="nav" aria-label="Navigasi utama">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} activeOptions={{ exact: n.to === "/" }}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button type="button" onClick={gantiTema} aria-pressed={tema === "dark"}>
            {tema === "dark" ? "Pakai tema terang" : "Pakai tema gelap"}
          </button>
        </div>
      </aside>
      <main>
        <Outlet />
      </main>
    </div>
  );
}
