/**
 * Palavra que muda com a escolha: as letras novas entram desfocadas, uma a seguir à outra. É só visual;
 * o texto para leitores de ecrã fica inteiro em quem a usa.
 */
export function SwapText({ text, className }: { text: string; className?: string }) {
  return (
    <span key={text} aria-hidden className={className}>
      {text.split(" ").map((word, w, words) => {
        const before = words.slice(0, w).join(" ").length + (w ? 1 : 0);
        return (
          <span key={w}>
            {w > 0 && " "}
            <span className="inline-block whitespace-nowrap">
              {[...word].map((c, i) => (
                <span
                  key={i}
                  className="swap-letter inline-block"
                  style={{ animationDelay: `${Math.min(before + i, 18) * 16}ms` }}
                >
                  {c}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
