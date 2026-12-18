import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { surface, type SurfaceProps } from "./surface";

/** Cartão de vidro genérico. */
export function GlassCard({
  children,
  className,
  as: Tag = "section",
  ...v
}: SurfaceProps & { children: ReactNode; className?: string; as?: "section" | "div" | "article" }) {
  return <Tag className={cn(surface(v), className)}>{children}</Tag>;
}

/** Cartão de indicador (KPI) com vidro, inclinação ligeira e entrada suave. */
export function KpiCard({
  label,
  value,
  note,
  to,
  tone,
}: {
  label: string;
  value: string;
  note?: ReactNode;
  to?: string;
  tone?: "success" | "destructive" | "muted";
}) {
  const body = (
    <>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[var(--brand-accent)]/50 to-transparent"
      />
      <p className="text-[13px] tracking-wide text-muted-foreground">{label}</p>
      <p
        className={cn(
          "num mt-2 font-display text-3xl",
          tone === "success" && "text-success",
          tone === "destructive" && "text-destructive",
          tone === "muted" && "text-muted-foreground",
        )}
      >
        {value}
      </p>
      {note && <p className="mt-1.5 text-xs text-muted-foreground">{note}</p>}
    </>
  );
  const cls = cn(surface({ depth: "glass", motion: "tilt" }), "relative block overflow-hidden");
  // Sem animação de entrada própria: a página já entra com PageTransition, e uma
  // segunda animação nos cartões dava a sensação de carregar duas vezes.
  return to ? (
    <Link to={to} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Esqueleto de carregamento com brilho. */
export function GlassSkeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton-glass", className)} />;
}

/** Entrada suave de cada página ao mudar de secção. */
export function PageTransition({ id, children }: { id: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      key={id}
      className="flex flex-col gap-8"
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}
