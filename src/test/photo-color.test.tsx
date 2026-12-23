import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PhotoReviewCard } from "@/components/admin/ProductPhotos";
import type { PhotoEntry } from "@/lib/photos";

const flow = vi.hoisted(() => ({ setEntry: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/cutout-flow", () => ({ setEntry: flow.setEntry, processProductPhoto: vi.fn() }));

const photo = "https://x.pt/1.jpg";
const entry: PhotoEntry = { tipo: "recorte", estado: "aprovado", url: "https://x.pt/1.png" };
const show = (e: PhotoEntry | undefined, onChange = vi.fn()) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PhotoReviewCard
        product={{ id: "p1", title: "Polo", color_options: ["Preto", "Verde"] }}
        photo={photo}
        entry={e}
        onChange={onChange}
      />
    </QueryClientProvider>,
  );
  return onChange;
};

describe("cor de cada fotografia no painel", () => {
  it("guarda a cor escolhida sem mexer no recorte aprovado", async () => {
    const map = { [photo]: { ...entry, cor: "Verde" } };
    flow.setEntry.mockResolvedValue({ photo_cutouts: map });
    const onChange = show(entry);
    fireEvent.change(screen.getByLabelText("Cor na fotografia"), { target: { value: "Verde" } });
    expect(flow.setEntry).toHaveBeenCalledWith("p1", photo, { ...entry, cor: "Verde" });
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(map));
  });

  it("mostra a cor guardada e só aparece em fotografias já tratadas", () => {
    show({ ...entry, cor: "Preto" });
    expect(screen.getByLabelText("Cor na fotografia")).toHaveValue("Preto");
    document.body.innerHTML = "";
    show(undefined);
    expect(screen.queryByLabelText("Cor na fotografia")).toBeNull();
  });
});
