import { fireEvent, render, screen } from "@testing-library/react";
import { OrbitStage, orbitStyle } from "@/components/product/OrbitStage";

// O jsdom não tem PointerEvent: sem isto as coordenadas perdem-se.
if (!("PointerEvent" in window))
  (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent =
    class extends MouseEvent {} as typeof MouseEvent;

const photos = ["Preto", "Chocolate", "Verde", "Bege", "Azul"].map((color) => ({
  src: `https://x.pt/${color}.png`,
  cutout: true,
  color,
}));
const reduced = (on: boolean) =>
  vi.stubGlobal("matchMedia", () => ({
    matches: on,
    addEventListener() {},
    removeEventListener() {},
  }));
const place = (i: number) =>
  document.querySelector<HTMLElement>(`[data-photo="${i}"]`)!.parentElement!.style.transform;
// O jsdom normaliza os valores, como os browsers: "0.00%" lê-se "0%" e "0" lê-se "0px".
const CENTER = "translate3d(0%, 0%, 0px)";

afterEach(() => vi.unstubAllGlobals());

describe("arco de fotografias", () => {
  it("a do centro é a maior; as vizinhas ficam em lados opostos, mais pequenas", () => {
    expect(orbitStyle(0).transform).toBe("translate3d(0.00%, 0.00%, 0) scale(1.0000)");
    expect(orbitStyle(1).transform).toMatch(/translate3d\(35.*, -35.*scale\(0\.3/);
    expect(orbitStyle(-1).transform).toMatch(/translate3d\(-35.*, 35.*scale\(0\.3/);
    expect(orbitStyle(3).visibility).toBe("hidden");
  });

  it("ao abrir, as vizinhas estão escondidas atrás da principal", () => {
    expect(orbitStyle(0, 0).opacity).toBe("1.000");
    expect(orbitStyle(1, 0).opacity).toBe("0.000");
  });

  it("com movimento reduzido, a cor escolhida vai logo para o centro", () => {
    reduced(true);
    const props = { photos, onIndex: vi.fn(), label: "Polo", zoom: false };
    const { rerender } = render(<OrbitStage {...props} index={0} />);
    // A primeira fotografia de cada cor já está pronta.
    expect(document.querySelectorAll("[data-photo]")).toHaveLength(5);
    rerender(<OrbitStage {...props} index={4} />);
    expect(place(4)).toContain(CENTER);
    expect(screen.getAllByRole("img")).toHaveLength(1);
  });

  it("trocar de cor põe a nova no mesmo sítio, com a anterior por cima até desaparecer", () => {
    reduced(false);
    const runs: { onfinish?: () => void }[] = [];
    Element.prototype.animate = vi.fn(() => {
      const run: { onfinish?: () => void; cancel(): void } = { cancel() {} };
      runs.push(run);
      return run as unknown as Animation;
    });
    const props = { photos, onIndex: vi.fn(), label: "Polo", zoom: false, swap: true };
    const { rerender, container } = render(<OrbitStage {...props} index={0} />);
    const old = () => container.querySelectorAll("img:not([data-photo])").length;
    rerender(<OrbitStage {...props} index={4} />);
    expect(place(4)).toContain(CENTER);
    expect(old()).toBe(5);
    // Outra cor antes de acabar: só fica uma cópia, e manda a última escolha.
    rerender(<OrbitStage {...props} index={2} />);
    expect(place(2)).toContain(CENTER);
    expect(old()).toBe(5);
    fireEvent.load(document.querySelector('[data-photo="2"]')!);
    runs.at(-1)!.onfinish!();
    expect(old()).toBe(0);
    delete (Element.prototype as { animate?: unknown }).animate;
  });

  it("clicar numa vizinha escolhe-a; arrastar passa à seguinte", () => {
    reduced(true);
    const onIndex = vi.fn();
    const { container } = render(
      <OrbitStage photos={photos} index={1} onIndex={onIndex} label="Polo" zoom={false} />,
    );
    const stage = container.firstElementChild as HTMLElement;
    Object.defineProperty(stage, "clientWidth", { value: 500 });
    const neighbour = document.querySelector(`[data-photo="0"]`)!;
    fireEvent.pointerDown(neighbour, { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(neighbour, { pointerId: 1, clientX: 10, clientY: 10 });
    expect(onIndex).toHaveBeenLastCalledWith(0);
    fireEvent.pointerDown(stage, { button: 0, pointerId: 1, clientX: 300, clientY: 10 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 200, clientY: 12 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 200, clientY: 12 });
    expect(onIndex).toHaveBeenLastCalledWith(2);
  });
});
