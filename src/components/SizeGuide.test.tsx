import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { SizeGuide } from "./SizeGuide";

const merino = {
  category: "Camisolas",
  gender: "homem",
  size_options: ["S", "M", "L", "XL"],
  description:
    "Todos os produtos são tamanho padrão da Ásia. Tamanho Busto (cm) Manga (cm) Comprimento (cm) S 98 25 66 M 100 25 67 L 104 26 68 XL 110 27 69",
};

describe("SizeGuide", () => {
  it("abre com a tabela do fornecedor, o aviso asiático e as equivalências", () => {
    render(<SizeGuide product={merino} selected="XL" />);
    fireEvent.click(screen.getByRole("button", { name: /guia de tamanhos/i }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/medidas deste artigo/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/tamanhos asiáticos/i)).toBeInTheDocument();
    expect(within(dialog).getAllByText("Peito (cm)", { selector: "th" })).toHaveLength(2);
    expect(within(dialog).getByText("Etiqueta asiática")).toBeInTheDocument();
    // Muda para polegadas: 98 cm → 38,6
    fireEvent.click(within(dialog).getByRole("button", { name: "polegadas" }));
    expect(within(dialog).getByText("38,6")).toBeInTheDocument();
  });

  it("não aparece em acessórios", () => {
    const { container } = render(
      <SizeGuide product={{ category: "Acessórios", description: "" }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
