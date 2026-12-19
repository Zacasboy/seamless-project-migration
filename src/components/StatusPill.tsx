import { cn } from "@/lib/utils";

// Pílula de estado no estilo do Business Intelligence: cor + texto, nunca só cor.
const TONES: Record<string, string> = {
  // Cores vindas dos tokens (styles.css): claras na loja, translúcidas no painel de vidro.
  pass: "bg-[var(--pill-pass-bg)] text-[var(--pill-pass-fg)]",
  fail: "bg-[var(--pill-fail-bg)] text-[var(--pill-fail-fg)]",
  warn: "bg-[var(--pill-warn-bg)] text-[var(--pill-warn-fg)]",
  info: "bg-muted text-[var(--brand-accent)]",
  none: "bg-[var(--pill-none-bg)] text-[var(--pill-none-fg)]",
};

export function StatusPill({
  tone,
  children,
  className,
}: {
  tone: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-fit w-fit items-center self-start whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold",
        TONES[tone] ?? TONES["none"],
        className,
      )}
    >
      {children}
    </span>
  );
}
