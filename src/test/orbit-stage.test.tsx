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

afterEach(() => vi.unstubAllGlobals());

describe("arco de fotografias", () => {
  it("a do centro é a maior; as vizinhas ficam em lados opostos, mais pequenas", () => {
    expect(orbitStyle(0).transform).toBe(
      "translate3d(0.00%, 0.00%, 0) rotate(0.00deg) scale(1.0000)",
    );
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
    expect(document.querySelectorAll("[data-photo]")).toHaveLength(3);
    rerender(<OrbitStage {...props} index={4} />);
    expect(place(4)).toContain("translate3d(0.00%, 0.00%, 0)");
    expect(screen.getAllByRole("img")).toHaveLength(1);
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
