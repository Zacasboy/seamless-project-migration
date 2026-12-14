import { fireEvent, render } from "@testing-library/react";
import { OutfitBoard, type BoardPiece } from "@/components/OutfitBoard";

const piece: BoardPiece = {
  key: "a",
  productId: "p1",
  slug: "casaco",
  title: "Casaco",
  price: 10,
  image: "https://x.supabase.co/a.png",
  layout: { x: 10, y: 10, w: 40, r: 0, z: 1 },
};

// O jsdom não tem PointerEvent: sem isto as coordenadas do rato perdem-se.
if (!("PointerEvent" in window)) (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = class extends MouseEvent {} as typeof MouseEvent;

describe("OutfitBoard: zonas sobre a fotografia por IA", () => {
  it("a pega do canto muda a largura e a altura da zona", () => {
    const onMove = vi.fn();
    const { container } = render(
      <OutfitBoard title="T" pieces={[piece]} photo="https://x.supabase.co/ia.png" editable selected="a" onMove={onMove} />,
    );
    const board = container.querySelector('[role="group"]') as HTMLElement;
    board.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 500, right: 400, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    const handle = container.querySelector('[title="Arraste para redimensionar a zona"]') as HTMLElement;
    expect(handle).toBeTruthy();
    fireEvent.pointerDown(handle, { clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 140, clientY: 150, pointerId: 1 });
    const layout = onMove.mock.calls.at(-1)![1];
    expect(layout.w).toBeCloseTo(50); // +40px em 400px = +10%
    expect(layout.h).toBeGreaterThan(0);
    expect(layout.x).toBe(10);
  });

  it("na loja, a zona usa a altura guardada", () => {
    const { container } = render(
      <OutfitBoard title="T" pieces={[{ ...piece, layout: { ...piece.layout, h: 30 } }]} photo="https://x.supabase.co/ia.png" hotspots />,
    );
    expect((container.querySelector('a[href="/produto/casaco"]') as HTMLElement).style.height).toBe("30%");
  });

  it("sem fotografia, a altura guardada é ignorada (o recorte mantém a proporção)", () => {
    const { container } = render(<OutfitBoard title="T" pieces={[{ ...piece, layout: { ...piece.layout, h: 30 } }]} />);
    expect((container.querySelector('a[href="/produto/casaco"]') as HTMLElement).style.height).toBe("");
  });
});
