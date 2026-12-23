import { fireEvent, render } from "@testing-library/react";
import { OutfitBoard, type BoardPiece } from "@/components/OutfitBoard";

// A vista rápida precisa do router e do react-query; aqui só interessa a posição das peças.
const openQuickView = vi.hoisted(() => vi.fn());
vi.mock("@/components/product/quick-view-state", () => ({
  useQuickView: () => ({ open: openQuickView, prepare: vi.fn() }),
}));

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
  const zoned: BoardPiece = { ...piece, layout: { ...piece.layout, zone: { x: 20, y: 30, w: 25, h: 40, origem: "ia" } } };

  it("a pega do canto muda a largura e a altura da zona, sem mexer na posição da composição", () => {
    const onMove = vi.fn();
    const { container } = render(
      <OutfitBoard title="T" pieces={[zoned]} photo="https://x.supabase.co/ia.png" editable selected="a" onMove={onMove} />,
    );
    const board = container.querySelector('[role="group"]') as HTMLElement;
    board.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 500, right: 400, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    const handle = container.querySelector('[title="Arraste para redimensionar a zona"]') as HTMLElement;
    expect(handle).toBeTruthy();
    fireEvent.pointerDown(handle, { clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 140, clientY: 150, pointerId: 1 });
    const layout = onMove.mock.calls.at(-1)![1];
    expect(layout.zone.w).toBeCloseTo(35); // +40px em 400px = +10%
    expect(layout.zone.h).toBeCloseTo(50);
    expect(layout.zone.origem).toBe("mao");
    expect(layout.x).toBe(10);
    expect(layout.w).toBe(40);
  });

  it("na loja, a peça fica clicável na zona detetada, não na posição da composição", () => {
    const { container } = render(<OutfitBoard title="T" pieces={[zoned]} photo="https://x.supabase.co/ia.png" hotspots />);
    const a = container.querySelector('a[href="/product/casaco"]') as HTMLElement;
    expect(a.style.left).toBe("20%");
    expect(a.style.top).toBe("30%");
    expect(a.style.height).toBe("40%");
  });

  it("sobre a fotografia, uma peça sem zona não ganha contorno nem ligação solta", () => {
    const { container } = render(<OutfitBoard title="T" pieces={[piece]} photo="https://x.supabase.co/ia.png" showRegions />);
    expect(container.querySelector('a[href="/product/casaco"]')).toBeNull();
  });

  it("zonas antigas ajustadas à mão (altura guardada) continuam a valer", () => {
    const { container } = render(
      <OutfitBoard title="T" pieces={[{ ...piece, layout: { ...piece.layout, h: 30 } }]} photo="https://x.supabase.co/ia.png" hotspots />,
    );
    expect((container.querySelector('a[href="/product/casaco"]') as HTMLElement).style.height).toBe("30%");
  });

  it("sem fotografia, a zona é ignorada (o recorte mantém a posição e a proporção)", () => {
    const { container } = render(<OutfitBoard title="T" pieces={[zoned]} />);
    const a = container.querySelector('a[href="/product/casaco"]') as HTMLElement;
    expect(a.style.height).toBe("");
    expect(a.style.left).toBe("10%");
  });
});
