import { useEffect, useRef, useState } from "react";

// Fim de sessão por inatividade no painel. A última atividade é partilhada entre separadores
// (se o armazenamento local estiver disponível), para não terminar a sessão num separador esquecido
// enquanto se trabalha noutro.

const KEY = "pallessiani-admin-activity";
const EVENTS = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;

const readShared = () => {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
};
const writeShared = (t: number) => {
  try {
    localStorage.setItem(KEY, String(t));
  } catch {
    /* sem armazenamento: conta só este separador */
  }
};

/** Devolve os segundos até terminar (quando falta pouco) e uma função para continuar. */
export function useIdleLogout({ minutes, warnSeconds, onTimeout }: { minutes: number; warnSeconds: number; onTimeout: () => void }) {
  const last = useRef(Date.now());
  const [left, setLeft] = useState<number | null>(null);
  const fired = useRef(false);

  useEffect(() => {
    const bump = () => {
      const now = Date.now();
      if (now - last.current < 5000) return; // sem escrever a cada movimento
      last.current = now;
      writeShared(now);
    };
    writeShared(Date.now());
    EVENTS.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const tick = window.setInterval(() => {
      const lastAny = Math.max(last.current, readShared());
      const remain = Math.round((lastAny + minutes * 60_000 - Date.now()) / 1000);
      if (remain <= 0 && !fired.current) {
        fired.current = true;
        onTimeout();
      }
      setLeft(remain <= warnSeconds ? Math.max(0, remain) : null);
    }, 1000);
    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, bump));
      window.clearInterval(tick);
    };
  }, [minutes, warnSeconds, onTimeout]);

  const keep = () => {
    last.current = Date.now();
    writeShared(last.current);
    setLeft(null);
  };
  return { left, keep };
}
