import { Link, useRouterState } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ExternalLink, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { ALL_ITEMS, NAV, type NavItem } from "./nav";

const STORAGE_KEY = "pallessiani.admin.sidebar";
const EASE = [0.2, 0.8, 0.2, 1] as const;

type BadgeFn = (b?: NavItem["badge"]) => number;

/** Estado expandido/recolhido, guardado entre sessões. */
export function useSidebarState() {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(STORAGE_KEY) === "collapsed");
    } catch {
      /* sem localStorage: fica expandida */
    }
  }, []);
  const toggle = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(STORAGE_KEY, c ? "expanded" : "collapsed");
      } catch {
        /* ignorar */
      }
      return !c;
    });
  return { collapsed, toggle };
}

function isActive(path: string, item: NavItem) {
  return item.exact
    ? path === item.to || path === `${item.to}/`
    : path === item.to || path.startsWith(`${item.to}/`);
}

function initials(email: string) {
  const name = email.split("@")[0] ?? "";
  const parts = name.split(/[._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "")).toUpperCase() || "P";
}

function CountBadge({ count, compact }: { count: number; compact?: boolean }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "num rounded-full bg-brand text-center text-[11px] font-semibold leading-5 text-brand-foreground",
        compact
          ? "absolute -right-1 -top-1 h-4 min-w-4 px-1 text-[10px] leading-4"
          : "min-w-5 px-1.5",
      )}
      aria-label={`${count} a rever`}
    >
      {count}
    </span>
  );
}

/** Ligação da navegação, com indicador ativo animado e tooltip quando recolhida. */
function NavLink({
  item,
  active,
  collapsed,
  count,
  onNavigate,
  layoutGroup,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  count: number;
  onNavigate?: (() => void) | undefined;
  layoutGroup: string;
}) {
  const reduce = useReducedMotion();
  const Icon = item.icon;
  const link = (
    <Link
      to={item.to}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={cn(
        "group relative flex items-center gap-3 rounded-xl text-sm outline-none transition-colors duration-200",
        "focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
        collapsed ? "h-11 w-11 justify-center" : "h-10 px-3",
        active
          ? "text-sidebar-primary-foreground"
          : "text-sidebar-foreground/70 hover:text-sidebar-foreground",
      )}
    >
      {active && (
        <motion.span
          layoutId={`${layoutGroup}-active`}
          transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36 }}
          className="absolute inset-0 rounded-xl border border-white/10 bg-white/[0.09] shadow-[0_1px_0_0_rgb(255_255_255/0.08)_inset,0_8px_24px_-10px_rgb(0_0_0/0.6)]"
        >
          <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-x-[1px] -translate-y-1/2 rounded-full bg-brand shadow-[0_0_12px_var(--brand-accent)]" />
        </motion.span>
      )}
      {!active && (
        <span className="absolute inset-0 rounded-xl bg-white/0 transition-colors duration-200 group-hover:bg-white/[0.05]" />
      )}
      <span className="relative">
        <Icon
          className={cn("h-[18px] w-[18px] shrink-0", active && "text-brand")}
          strokeWidth={1.75}
          aria-hidden
        />
        {collapsed && <CountBadge count={count} compact />}
      </span>
      {!collapsed && (
        <>
          <span className={cn("relative flex-1 truncate", active && "font-medium")}>
            {item.label}
          </span>
          <span className="relative">
            <CountBadge count={count} />
          </span>
        </>
      )}
    </Link>
  );
  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent
        side="right"
        sideOffset={12}
        className="glass-strong rounded-lg bg-transparent text-foreground"
      >
        {item.label}
        {count > 0 && <span className="num ml-2 text-brand">{count}</span>}
      </TooltipContent>
    </Tooltip>
  );
}

function NavList({
  path,
  collapsed,
  badge,
  onNavigate,
  layoutGroup,
}: {
  path: string;
  collapsed: boolean;
  badge: BadgeFn;
  onNavigate?: (() => void) | undefined;
  layoutGroup: string;
}) {
  return (
    <nav
      aria-label="Secções do painel"
      className={cn("flex flex-col gap-5", collapsed && "items-center")}
    >
      {NAV.map((g) => (
        <div key={g.group} className={cn("flex flex-col gap-0.5", collapsed && "items-center")}>
          {collapsed ? (
            <span aria-hidden className="mb-1.5 h-px w-6 bg-white/10 first:hidden" />
          ) : (
            <span className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-sidebar-muted">
              {g.group}
            </span>
          )}
          {g.items.map((n) => (
            <NavLink
              key={n.to}
              item={n}
              active={isActive(path, n)}
              collapsed={collapsed}
              count={badge(n.badge)}
              onNavigate={onNavigate}
              layoutGroup={layoutGroup}
            />
          ))}
        </div>
      ))}
    </nav>
  );
}

function Profile({
  email,
  collapsed,
  onSignOut,
}: {
  email: string;
  collapsed: boolean;
  onSignOut: () => void;
}) {
  const actions: {
    label: string;
    icon: ReactNode;
    el: (cls: string, children: ReactNode) => ReactNode;
  }[] = [
    {
      label: "Ver a loja",
      icon: <ExternalLink className="h-4 w-4" aria-hidden />,
      el: (cls, ch) => (
        <Link to="/" className={cls} aria-label={collapsed ? "Ver a loja" : undefined}>
          {ch}
        </Link>
      ),
    },
    {
      label: "Sair",
      icon: <LogOut className="h-4 w-4" aria-hidden />,
      el: (cls, ch) => (
        <button
          type="button"
          onClick={onSignOut}
          className={cls}
          aria-label={collapsed ? "Sair" : undefined}
        >
          {ch}
        </button>
      ),
    },
  ];
  return (
    <div
      className={cn(
        "rounded-2xl border border-white/[0.08] bg-white/[0.04] p-2",
        collapsed && "flex flex-col items-center gap-1",
      )}
    >
      <div className={cn("flex items-center gap-3", collapsed ? "justify-center py-1" : "p-1.5")}>
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#d9b39c] to-[#7a2e34] text-xs font-semibold text-[#1a1310] ring-1 ring-white/20"
          title={email}
          aria-hidden
        >
          {initials(email)}
        </span>
        {!collapsed && (
          <div className="min-w-0">
            <p className="truncate text-sm font-medium" title={email}>
              {email}
            </p>
            <p className="text-xs text-sidebar-muted">Administração</p>
          </div>
        )}
      </div>
      <div className={cn(collapsed ? "flex flex-col gap-1" : "mt-1 grid grid-cols-2 gap-1")}>
        {actions.map((a) => {
          const cls = cn(
            "flex items-center gap-2 rounded-lg text-xs text-sidebar-foreground/70 transition-colors hover:bg-white/[0.06] hover:text-sidebar-foreground",
            collapsed ? "h-9 w-9 justify-center" : "px-2.5 py-2",
          );
          const node = a.el(
            cls,
            <>
              {a.icon}
              {!collapsed && a.label}
            </>,
          );
          return collapsed ? (
            <Tooltip key={a.label}>
              <TooltipTrigger asChild>{node}</TooltipTrigger>
              <TooltipContent
                side="right"
                sideOffset={12}
                className="glass-strong rounded-lg bg-transparent text-foreground"
              >
                {a.label}
              </TooltipContent>
            </Tooltip>
          ) : (
            <span key={a.label} className="contents">
              {node}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <Link
      to="/admin"
      className="flex items-center gap-3 outline-none"
      aria-label="Pallessiani — painel"
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/15 bg-gradient-to-br from-white/15 to-white/[0.02] font-display text-base text-brand shadow-[0_8px_20px_-8px_rgb(217_179_156/0.5)]">
        P
      </span>
      {!collapsed && (
        <span className="min-w-0">
          <span className="block font-display text-[15px] uppercase tracking-[0.3em] text-sidebar-foreground">
            Pallessiani
          </span>
          <span className="block text-[11px] text-sidebar-muted">Painel de gestão</span>
        </span>
      )}
    </Link>
  );
}

/** Barra lateral flutuante de vidro (computador e tablet). */
export function GlassSidebar({
  email,
  onSignOut,
  badge,
  collapsed,
  onToggle,
}: {
  email: string;
  onSignOut: () => void;
  badge: BadgeFn;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const reduce = useReducedMotion();
  return (
    <TooltipProvider delayDuration={150}>
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 76 : 264 }}
        transition={reduce ? { duration: 0 } : { duration: 0.35, ease: EASE }}
        className="glass-strong sticky top-3 z-30 m-3 mr-0 hidden h-[calc(100vh-1.5rem)] shrink-0 flex-col overflow-hidden rounded-[28px] text-sidebar-foreground md:flex"
      >
        <div
          className={cn(
            "flex items-center gap-2 px-4 pt-5",
            collapsed ? "flex-col" : "justify-between",
          )}
        >
          <Brand collapsed={collapsed} />
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expandir a barra lateral" : "Recolher a barra lateral"}
            className="grid h-8 w-8 place-items-center rounded-lg text-sidebar-muted transition-colors hover:bg-white/[0.06] hover:text-sidebar-foreground"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>
        <div
          className={cn(
            "mt-6 flex-1 overflow-y-auto overflow-x-hidden pb-4",
            collapsed ? "px-2" : "px-3",
          )}
        >
          <NavList path={path} collapsed={collapsed} badge={badge} layoutGroup="side" />
        </div>
        <div className={cn("pb-3", collapsed ? "px-2" : "px-3")}>
          <Profile email={email} collapsed={collapsed} onSignOut={onSignOut} />
        </div>
      </motion.aside>
    </TooltipProvider>
  );
}

/** Navegação em telemóvel: barra superior de vidro, gaveta com tudo e doca inferior. */
export function GlassMobileNav({
  email,
  onSignOut,
  badge,
}: {
  email: string;
  onSignOut: () => void;
  badge: BadgeFn;
}) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const current = ALL_ITEMS.find((i) => isActive(path, i));

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <TooltipProvider>
      <header className="glass-strong sticky top-2 z-40 mx-2 mt-2 flex items-center justify-between rounded-2xl px-3 py-2 md:hidden">
        <Brand collapsed />
        <p className="min-w-0 flex-1 truncate px-3 text-sm font-medium">
          {current?.label ?? "Painel"}
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Abrir o menu"
          aria-expanded={open}
          aria-controls="admin-mobile-menu"
          className="grid h-10 w-10 place-items-center rounded-xl hover:bg-white/[0.06]"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="scrim"
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[3px] md:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.2 }}
              onClick={() => setOpen(false)}
            />
            <motion.div
              key="drawer"
              id="admin-mobile-menu"
              role="dialog"
              aria-modal="true"
              aria-label="Menu do painel"
              className="glass-strong fixed inset-y-2 left-2 z-50 flex w-[min(86vw,320px)] flex-col rounded-[26px] text-sidebar-foreground md:hidden"
              initial={reduce ? { opacity: 0 } : { x: "-105%" }}
              animate={reduce ? { opacity: 1 } : { x: 0 }}
              exit={reduce ? { opacity: 0 } : { x: "-105%" }}
              transition={{ duration: reduce ? 0 : 0.32, ease: EASE }}
            >
              <div className="flex items-center justify-between px-4 pt-4">
                <Brand collapsed={false} />
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar o menu"
                  autoFocus
                  className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/[0.06]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-5 flex-1 overflow-y-auto px-3 pb-4">
                <NavList
                  path={path}
                  collapsed={false}
                  badge={badge}
                  onNavigate={() => setOpen(false)}
                  layoutGroup="drawer"
                />
              </div>
              <div className="px-3 pb-3">
                <Profile email={email} collapsed={false} onSignOut={onSignOut} />
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <nav
        aria-label="Atalhos"
        className="glass-strong fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] z-40 flex items-center justify-around rounded-2xl px-1 py-1.5 md:hidden"
      >
        {ALL_ITEMS.filter((i) => i.dock).map((i) => {
          const active = isActive(path, i);
          const Icon = i.icon;
          const count = badge(i.badge);
          return (
            <Link
              key={i.to}
              to={i.to}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-w-14 flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[10px] transition-colors",
                active ? "text-sidebar-foreground" : "text-sidebar-foreground/60",
              )}
            >
              {active && (
                <motion.span
                  layoutId="dock-active"
                  transition={
                    reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36 }
                  }
                  className="absolute inset-0 rounded-xl bg-white/[0.09]"
                />
              )}
              <span className="relative">
                <Icon
                  className={cn("h-5 w-5", active && "text-brand")}
                  strokeWidth={1.75}
                  aria-hidden
                />
                <CountBadge count={count} compact />
              </span>
              <span className="relative max-w-16 truncate">
                {i.label.replace("Business Intelligence", "BI")}
              </span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-w-14 flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[10px] text-sidebar-foreground/60"
        >
          <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden />
          Mais
        </button>
      </nav>
    </TooltipProvider>
  );
}
