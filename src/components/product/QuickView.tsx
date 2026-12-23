import { Suspense, lazy, useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useStoreTheme } from "@/lib/theme";
import { loadQuickView } from "./quick-view-state";

const Panel = lazy(() => loadQuickView().then((m) => ({ default: m.QuickViewPanel })));

/** Vista rápida imersiva. Montada uma vez na loja; abre quando o histórico diz que há um produto. */
export function QuickView() {
  const router = useRouter();
  const theme = useStoreTheme();
  const target = useRouterState({ select: (s) => s.location.state.quickView });
  // Mantém o produto no ecrã durante a animação de fecho.
  const [shown, setShown] = useState(target);
  if (target && target !== shown) setShown(target);
  // Só depois de a página estar ativa: o servidor não conhece o histórico do navegador.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const opener = useRef<HTMLElement | null>(null);

  return (
    <DialogPrimitive.Root
      open={ready && !!target}
      onOpenChange={(o) => {
        if (!o && target) router.history.back();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          data-theme={theme}
          data-product-panel
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            opener.current = document.activeElement as HTMLElement | null;
            // Foco na janela, e não no botão de fechar: o leitor de ecrã começa pelo nome.
            e.preventDefault();
            (e.currentTarget as HTMLElement | null)?.focus();
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
          }}
          className="store-theme quick-view fixed inset-0 z-50 overflow-y-auto overflow-x-clip overscroll-contain !bg-card outline-none lg:overflow-hidden"
        >
          <DialogPrimitive.Close
            aria-label="Fechar"
            className="group fixed right-3 top-3 z-20 inline-flex h-11 items-center gap-2 rounded-full bg-card/90 px-3 text-sm md:right-6 md:top-5"
          >
            <span className="hidden md:inline">Fechar</span>
            <X
              className="size-5 transition-transform duration-200 group-hover:rotate-90"
              aria-hidden
            />
          </DialogPrimitive.Close>
          {shown && (
            <Suspense
              fallback={
                <div className="grid h-full place-items-center" aria-busy="true">
                  <DialogPrimitive.Title className="sr-only">
                    A abrir o artigo
                  </DialogPrimitive.Title>
                  <span className="stage-loading h-px w-32" />
                </div>
              }
            >
              <Panel key={`${shown.slug}:${shown.color ?? ""}`} target={shown} />
            </Suspense>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
