import { cva, type VariantProps } from "class-variance-authority";

// Receitas de superfície do sistema de vidro. Usar estas em vez de classes soltas,
// para que todo o painel partilhe os mesmos níveis de profundidade.
export const surface = cva("rounded-[var(--radius)]", {
  variants: {
    /** panel: conteúdo (sem desfocagem) · glass: flutuante · strong: menus, diálogos */
    depth: {
      panel: "glass-panel",
      glass: "glass",
      strong: "glass-strong rounded-[calc(var(--radius)+6px)]",
    },
    /** Interação ao passar o rato */
    motion: {
      none: "",
      lift: "spatial-lift",
      tilt: "spatial-tilt",
    },
    pad: {
      none: "",
      sm: "p-4",
      md: "p-5",
      lg: "p-6 md:p-7",
    },
  },
  defaultVariants: { depth: "panel", motion: "none", pad: "md" },
});

export type SurfaceProps = VariantProps<typeof surface>;
