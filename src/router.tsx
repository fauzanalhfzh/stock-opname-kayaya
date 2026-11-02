import { createRootRoute, createRoute, createRouter, Link } from "@tanstack/react-router";
import { Layout } from "./components/Layout.tsx";
import { DashboardPage } from "./pages/Dashboard.tsx";
import { ObatPage } from "./pages/Obat.tsx";
import { MasukPage } from "./pages/Masuk.tsx";
import { KeluarPage } from "./pages/Keluar.tsx";
import { OpnamePage } from "./pages/Opname.tsx";
import { ReferensiPage } from "./pages/Referensi.tsx";

const root = createRootRoute({
  component: Layout,
  notFoundComponent: () => (
    <div className="state">
      <strong>Halaman tidak ditemukan.</strong>
      <Link to="/">Kembali ke Ringkasan</Link>
    </div>
  ),
});

const getParentRoute = () => root;

const routeTree = root.addChildren([
  createRoute({ getParentRoute, path: "/", component: DashboardPage }),
  createRoute({ getParentRoute, path: "/obat", component: ObatPage }),
  createRoute({ getParentRoute, path: "/masuk", component: MasukPage }),
  createRoute({ getParentRoute, path: "/keluar", component: KeluarPage }),
  createRoute({ getParentRoute, path: "/opname", component: OpnamePage }),
  createRoute({ getParentRoute, path: "/referensi", component: ReferensiPage }),
]);

export const router = createRouter({ routeTree, defaultPreload: "intent" });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
