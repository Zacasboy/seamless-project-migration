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
      { to: "/admin/agentes", label: "Agentes", icon: Bot },
    ],
  },
  {
    group: "Vender",
    items: [
      {
        to: "/admin/encomendas",
        label: "Encomendas",
        icon: ShoppingBag,
        badge: "orders",
        dock: true,
      },
      { to: "/admin/produtos", label: "Produtos", icon: Shirt, dock: true },
      { to: "/admin/importar", label: "Importar produtos", icon: PackagePlus },
      { to: "/admin/colecoes", label: "Coleções", icon: Layers },
      { to: "/admin/conjuntos", label: "Conjuntos", icon: Sparkles },
      { to: "/admin/fotografias", label: "Fotografias", icon: Camera },
    ],
  },
  {
    group: "Clientes e marketing",
    items: [
      { to: "/admin/clientes", label: "Clientes", icon: Users },
      { to: "/admin/canais", label: "Canais e anúncios", icon: Megaphone },
      { to: "/admin/trafego", label: "Tráfego", icon: Activity },
      { to: "/admin/bi", label: "Business Intelligence", icon: BarChart3, dock: true },
    ],
  },
  { group: "Operar", items: [{ to: "/admin/fornecedores", label: "Fornecedores", icon: Truck }] },
  {
    group: "Sustentar",
    items: [
      { to: "/admin/utilizadores", label: "Utilizadores", icon: UserCog },
      { to: "/admin/definicoes", label: "Definições", icon: Settings },
    ],
  },
];

export const ALL_ITEMS = NAV.flatMap((g) => g.items);
