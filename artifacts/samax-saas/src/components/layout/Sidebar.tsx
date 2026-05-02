import { Link, useLocation } from "wouter";

const navigation = [
  { name: "Início", href: "/", icon: "dashboard" },
  { name: "Importações", href: "/importacoes", icon: "mark_email_unread" },
  { name: "Financeiro", href: "/financeiro", icon: "payments" },
  { name: "Otimização", href: "/otimizacao", icon: "trending_down" },
  { name: "Recursos", href: "/recursos", icon: "inventory_2" },
  { name: "Tags", href: "/tags", icon: "label" },
  { name: "Usuários", href: "/usuarios", icon: "group" },
  { name: "SaaS", href: "/", icon: "cloud_sync" },
  { name: "Configurações", href: "/configuracoes", icon: "settings" },
];

export function Sidebar() {
  const [location] = useLocation();
  const stripped = location.replace(/^\//, "");

  return (
    <aside className="fixed left-0 top-0 h-screen flex flex-col p-6 bg-sidebar w-64 text-sidebar-foreground z-20">
      <div className="mb-10 flex items-center gap-3">
        <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center">
          <span className="material-symbols-outlined text-white">cloud_sync</span>
        </div>
        <div>
          <h2 className="text-xl font-bold text-white leading-none font-headline tracking-tight">Samax</h2>
          <p className="text-[10px] uppercase tracking-widest text-white/50 mt-1">FinOps Arboretum</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1">
        {navigation.map((item) => {
          const itemStripped = item.href.replace(/^\//, "");
          const isActive =
            (item.href === "/" && location === "/") ||
            (item.href !== "/" && stripped.startsWith(itemStripped));
          return (
            <Link
              key={item.name}
              href={item.href}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors group ${
                isActive ? "bg-white/10 text-white font-semibold" : "text-white/70 hover:text-white hover:bg-white/5"
              }`}
              data-testid={`link-sidebar-${item.name.toLowerCase()}`}
            >
              <span className="material-symbols-outlined">{item.icon}</span>
              <span className="text-sm">{item.name}</span>
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto">
        <button
          className="w-full bg-gradient-to-br from-primary to-sidebar text-white py-3 px-4 rounded-md text-sm font-semibold flex items-center justify-center gap-2 transition-all active:scale-95 shadow-lg border border-white/10"
          data-testid="button-add-resource"
        >
          <span className="material-symbols-outlined text-sm">add</span>
          Add New Resource
        </button>
      </div>
    </aside>
  );
}
