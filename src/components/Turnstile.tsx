import { useEffect, useRef } from "react";

// CAPTCHA da Cloudflare (Turnstile) nas páginas de conta. A chave do site é pública; a chave secreta
// fica só no Supabase (Authentication → Attack Protection), que confirma cada código.
const SITE_KEY = import.meta.env.DEV
  ? "1x00000000000000000000AA" // chave de teste da Cloudflare: aprova sempre, em qualquer endereço
  : "0x4AAAAAAG_6-EjucUjFalYX";

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type Api = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
const api = () => (window as unknown as { turnstile?: Api }).turnstile;

let loading: Promise<Api> | undefined;

function loadApi(): Promise<Api> {
  const ready = api();
  if (ready) return Promise.resolve(ready);
  return (loading ??= new Promise<Api>((resolve, reject) => {
    const s = document.createElement("script");
    const fail = () => {
      // Permite tentar de novo na próxima vez que o componente abrir.
      loading = undefined;
      s.remove();
      reject(new Error("Turnstile indisponível"));
    };
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => {
      const t = api();
      if (t) resolve(t);
      else fail();
    };
    s.onerror = fail;
    document.head.appendChild(s);
  }));
}

/** "loading": à espera da verificação; "failed": não carregou ou foi recusada pelo navegador. */
export type Captcha = { status: "loading" | "failed" } | { status: "ok"; token: string };

/** Cada código só serve uma vez: para pedir outro, monte de novo o componente com outra `key`. */
export function Turnstile({ onChange }: { onChange: (c: Captcha) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const report = useRef(onChange);
  useEffect(() => {
    report.current = onChange;
  });

  useEffect(() => {
    let gone = false;
    let remove = () => {};
    report.current({ status: "loading" });
    loadApi()
      .then((t) => {
        if (gone || !box.current) return;
        const id = t.render(box.current, {
          sitekey: SITE_KEY,
          language: "pt",
          size: "flexible",
          theme: "light",
          "response-field": false,
          callback: (token: string) => report.current({ status: "ok", token }),
          "expired-callback": () => report.current({ status: "loading" }),
          "timeout-callback": () => report.current({ status: "loading" }),
          "error-callback": () => report.current({ status: "failed" }),
          "unsupported-callback": () => report.current({ status: "failed" }),
        });
        remove = () => t.remove(id);
      })
      .catch(() => {
        if (!gone) report.current({ status: "failed" });
      });
    return () => {
      gone = true;
      remove();
    };
  }, []);

  return <div ref={box} className="min-h-[65px]" />;
}
