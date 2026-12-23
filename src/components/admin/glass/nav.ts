import {
  Activity,
  BarChart3,
  Bot,
  Camera,
  LayoutDashboard,
  Layers,
  Megaphone,
  PackagePlus,
  Settings,
  Shirt,
  ShoppingBag,
  Sparkles,
  Truck,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";

// Navegação do painel: a mesma estrutura e as mesmas rotas de sempre, agora com ícones.
export type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  badge?: "checks" | "orders";
  /** Aparece na barra inferior em telemóvel */
  dock?: boolean;
};

export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Decidir",
    items: [
      {
        to: "/admin",
        label: "Visão geral",
        icon: LayoutDashboard,
        exact: true,
        badge: "checks",
        dock: true,
      },
      { to: "/admin/agents", label: "Agentes", icon: Bot },
    ],
  },
  {
    group: "Vender",
    items: [
      {
        to: "/admin/orders",
        label: "Encomendas",
        icon: ShoppingBag,
        badge: "orders",
        dock: true,
      },
      { to: "/admin/products", label: "Produtos", icon: Shirt, dock: true },
      { to: "/admin/import", label: "Importar produtos", icon: PackagePlus },
      { to: "/admin/collections", label: "Coleções", icon: Layers },
      { to: "/admin/outfits", label: "Conjuntos", icon: Sparkles },
      { to: "/admin/photos", label: "Fotografias", icon: Camera },
    ],
  },
  {
    group: "Clientes e marketing",
    items: [
      { to: "/admin/customers", label: "Clientes", icon: Users },
      { to: "/admin/channels", label: "Canais e anúncios", icon: Megaphone },
      { to: "/admin/traffic", label: "Tráfego", icon: Activity },
      { to: "/admin/bi", label: "Business Intelligence", icon: BarChart3, dock: true },
    ],
  },
  { group: "Operar", items: [{ to: "/admin/suppliers", label: "Fornecedores", icon: Truck }] },
  {
    group: "Sustentar",
    items: [
      { to: "/admin/users", label: "Utilizadores", icon: UserCog },
      { to: "/admin/settings", label: "Definições", icon: Settings },
    ],
  },
];

export const ALL_ITEMS = NAV.flatMap((g) => g.items);
