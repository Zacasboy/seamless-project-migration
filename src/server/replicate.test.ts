import { afterEach, describe, expect, it, vi } from "vitest";

// Sem DNS real nos testes: os domínios dos fornecedores resolvem para um endereço público.
vi.mock("node:dns/promises", () => {
  const lookup = async () => [{ address: "93.184.215.14", family: 4 }];
  return { lookup, default: { lookup } };
});

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

describe("BiRefNet na Replicate", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("pede a versão, cria a previsão, espera e descarrega o recorte", async () => {
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    const calls: { url: string; body?: string; auth?: string | null }[] = [];
    let polls = 0;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body as string, auth: new Headers(init?.headers).get("Authorization") });
      if (url.endsWith("/models/sprited/birefnet")) return json({ latest_version: { id: "v123" } });
      if (url.endsWith("/predictions")) return json({ id: "p1", status: "starting", urls: { get: "https://api.replicate.com/v1/predictions/p1" } });
      if (url.endsWith("/predictions/p1")) return json(++polls < 2 ? { id: "p1", status: "processing" } : { id: "p1", status: "succeeded", output: "https://replicate.delivery/x/out.png" });
      if (url === "https://replicate.delivery/x/out.png") return new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5]));
      if (url === "https://ae01.alicdn.com/kf/a.jpg") return new Response(new Uint8Array([0xff, 0xd8, 0xff]), { headers: { "content-type": "image/jpeg" } });
      return json({}, 404);
    });
    const { birefnetCutout } = await import("./replicate");
    const out = await birefnetCutout("https://ae01.alicdn.com/kf/a.jpg");
    expect(out[0]).toBe(0x89);
    const create = calls.find((c) => c.url.endsWith("/predictions"))!;
    expect(JSON.parse(create.body!)).toMatchObject({ version: "v123", input: { image: "data:image/jpeg;base64,/9j/", output_format: "cutout" } });
    expect(create.auth).toBe("Bearer r8_test");
  }, 25000);

  it("aceita fotografias servidas como image/jpg e envia-as como image/jpeg", async () => {
    vi.stubGlobal("fetch", async () => new Response(new Uint8Array([0xff, 0xd8, 0xff]), { headers: { "content-type": "image/jpg" } }));
    const { toReplicateInput } = await import("./replicate");
    expect(await toReplicateInput("https://fornecedor.example.com/a.jpg")).toBe("data:image/jpeg;base64,/9j/");
  });

  it("cria a imagem só da peça e passa ao modelo de reserva se o primeiro não existir", async () => {
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    const used: string[] = [];
    let cut: Record<string, unknown> = {};
    vi.stubGlobal("fetch", async (u: string, init?: RequestInit) => {
      if (u.endsWith("/models/sprited/birefnet")) return json({ latest_version: { id: "v1" } });
      if (u.includes("/models/google/")) {
        used.push(u.split("/google/")[1]!);
        if (u.includes("nano-banana-2")) return json({ detail: "not found" }, 404);
        return json({ id: "a", status: "succeeded", output: "https://replicate.delivery/ia.png" });
      }
      if (u.endsWith("/v1/predictions")) {
        cut = JSON.parse(init!.body as string).input;
        return json({ id: "b", status: "succeeded", output: "https://replicate.delivery/cut.png" });
      }
      return new Response(new Uint8Array([0x89, 0x50]), { headers: { "content-type": "image/png" } });
    });
    const { reshootProduct } = await import("./replicate");
    expect((await reshootProduct(["https://x.supabase.co/a.png"], "Polo", "front"))[0]).toBe(0x89);
    expect(used).toEqual(["nano-banana-2/predictions", "nano-banana/predictions"]);
    expect(cut["image"]).toBe("https://replicate.delivery/ia.png");
  });

  it("explica a falta da chave e a falta de saldo", async () => {
    const { birefnetCutout } = await import("./replicate");
    await expect(birefnetCutout("https://a/b.jpg")).rejects.toThrow(/REPLICATE_API_TOKEN/);
    vi.resetModules();
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    vi.stubGlobal("fetch", async () => json({}, 402));
    const m = await import("./replicate");
    await expect(m.birefnetCutout("https://a/b.jpg")).rejects.toThrow(/saldo/);
  });

  it("fotografa a composição com o modelo oficial, com as peças como referência", async () => {
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    let body: { input?: Record<string, unknown> } = {};
    let url = "";
    vi.stubGlobal("fetch", async (u: string, init?: RequestInit) => {
      if (u.includes("/models/google/nano-banana/predictions")) {
        url = u;
        body = JSON.parse(init!.body as string);
        return json({ id: "p2", status: "succeeded", output: "https://replicate.delivery/y/out.png" });
      }
      if (u === "https://replicate.delivery/y/out.png") return new Response(new Uint8Array([0x89, 0x50]), { headers: { "content-type": "image/png" } });
      return json({}, 404);
    });
    const { generateOutfitPhoto } = await import("./replicate");
    const r = await generateOutfitPhoto(["https://x.supabase.co/a.png", "https://x.supabase.co/b.png"], "flatlay", "Chocolate e creme");
    expect(url).toContain("/v1/models/google/nano-banana/predictions");
    expect(body.input?.["image_input"]).toEqual(["https://x.supabase.co/a.png", "https://x.supabase.co/b.png"]);
    expect(body.input?.["aspect_ratio"]).toBe("4:5");
    expect(String(body.input?.["prompt"])).toMatch(/top-down/);
    expect(String(body.input?.["prompt"])).toMatch(/HUMAN STYLING IMPERFECTION RULE/);
    expect(String(body.input?.["prompt"])).toMatch(/Chocolate e creme/);
    expect(r.type).toBe("image/png");
  });

  it("modelo vestido e, se o formato 4:5 for recusado, repete com o formato das imagens", async () => {
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    const sent: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", async (u: string, init?: RequestInit) => {
      if (u.includes("/models/google/nano-banana/predictions")) {
        const input = JSON.parse(init!.body as string).input;
        sent.push(input);
        if (input.aspect_ratio === "4:5") return json({ detail: "invalid aspect_ratio" }, 422);
        return json({ id: "p3", status: "succeeded", output: "https://replicate.delivery/z/out.png" });
      }
      if (u === "https://replicate.delivery/z/out.png") return new Response(new Uint8Array([0x89, 0x50]), { headers: { "content-type": "image/png" } });
      return json({}, 404);
    });
    const { generateOutfitPhoto } = await import("./replicate");
    await generateOutfitPhoto(["https://x.supabase.co/a.png", "https://x.supabase.co/b.png"], "modelo");
    expect(sent.map((i) => i["aspect_ratio"])).toEqual(["4:5", "match_input_image"]);
    expect(String(sent[0]!["prompt"])).toMatch(/full-body/);
  });

  it("envia fotografias grandes dos fornecedores para os ficheiros da Replicate (o alicdn recusa a Replicate)", async () => {
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    let uploaded: FormData | null = null;
    vi.stubGlobal("fetch", async (u: string, init?: RequestInit) => {
      if (u === "https://ae01.alicdn.com/kf/big.jpg") return new Response(new Uint8Array(300 * 1024), { headers: { "content-type": "image/jpeg" } });
      if (u.endsWith("/v1/files")) {
        uploaded = init!.body as FormData;
        return json({ id: "f1", urls: { get: "https://api.replicate.com/v1/files/f1" } });
      }
      return json({}, 404);
    });
    const { toReplicateInput } = await import("./replicate");
    expect(await toReplicateInput("https://ae01.alicdn.com/kf/big.jpg")).toBe("https://api.replicate.com/v1/files/f1");
    expect((uploaded as FormData | null)?.get("content")).toBeInstanceOf(Blob);
    expect(await toReplicateInput("https://abc.supabase.co/storage/v1/object/public/x.png")).toBe("https://abc.supabase.co/storage/v1/object/public/x.png");
  });

  it("explica quando o fornecedor também recusa o servidor", async () => {
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    vi.stubGlobal("fetch", async () => new Response("no", { status: 403 }));
    const { toReplicateInput } = await import("./replicate");
    await expect(toReplicateInput("https://ae01.alicdn.com/kf/a.jpg")).rejects.toThrow(/fornecedor \(403\)/);
  });

  it("pede só JPEG/PNG ao fornecedor (o alicdn manda AVIF, que o modelo não lê) e recusa AVIF", async () => {
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    let accept = "";
    vi.stubGlobal("fetch", async (_u: string, init?: RequestInit) => {
      accept = new Headers(init?.headers).get("Accept") ?? "";
      return new Response(new Uint8Array([1]), { headers: { "content-type": "image/avif" } });
    });
    const { toReplicateInput } = await import("./replicate");
    await expect(toReplicateInput("https://ae01.alicdn.com/kf/a.jpg")).rejects.toThrow(/image\/avif/);
    expect(accept).toBe("image/jpeg,image/png");
  });

  it("espera e repete quando a Replicate limita os pedidos (429)", async () => {
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    let n = 0;
    vi.stubGlobal("fetch", async (u: string) => {
      if (u.endsWith("/models/sprited/birefnet")) {
        if (++n < 3) return json({ detail: "Request was throttled. Your rate limit resets in ~30s." }, 429);
        return json({ latest_version: { id: "v9" } });
      }
      if (u.endsWith("/predictions")) return json({ id: "p", status: "succeeded", output: "https://replicate.delivery/z.png" });
      if (u === "https://replicate.delivery/z.png") return new Response(new Uint8Array([0x89]));
      return json({}, 404);
    });
    const m = await import("./replicate");
    m.RETRY_429.maxWaitMs = 5;
    const out = await m.birefnetCutout("https://x.supabase.co/a.png");
    expect(out[0]).toBe(0x89);
    expect(n).toBe(3);
  });

  it("lê o tempo de espera do 429 e desiste com uma mensagem clara", async () => {
    const m = await import("./replicate");
    m.RETRY_429.maxWaitMs = 60_000;
    const d1 = m.retryDelay(new Response(null, { status: 429 }), "Your rate limit resets in ~30s.");
    expect(d1).toBeGreaterThanOrEqual(31_000);
    expect(d1).toBeLessThan(33_000);
    const d2 = m.retryDelay(new Response(null, { status: 429, headers: { "retry-after": "4" } }), "");
    expect(d2).toBeGreaterThanOrEqual(5_000);
    expect(d2).toBeLessThan(7_000);
    const when = new Date(Date.now() + 20_000).toUTCString();
    expect(m.retryDelay(new Response(null, { status: 429, headers: { "retry-after": when } }), "")).toBeGreaterThanOrEqual(19_000);
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    vi.stubGlobal("fetch", async () => json({ detail: "throttled" }, 429));
    m.RETRY_429.maxWaitMs = 5;
    await expect(m.birefnetCutout("https://x.supabase.co/a.png")).rejects.toThrow(/6 por minuto/);
  });

  it("modelo vestido: envia a lista das peças e o que falta, sem permitir peças a mais", async () => {
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    let prompt = "";
    vi.stubGlobal("fetch", async (u: string, init?: RequestInit) => {
      if (u.includes("/models/google/nano-banana/predictions")) {
        prompt = JSON.parse(init!.body as string).input.prompt;
        return json({ id: "p4", status: "succeeded", output: "https://replicate.delivery/w/out.png" });
      }
      if (u === "https://replicate.delivery/w/out.png") return new Response(new Uint8Array([0x89, 0x50]), { headers: { "content-type": "image/png" } });
      return json({}, 404);
    });
    const { generateOutfitPhoto } = await import("./replicate");
    await generateOutfitPhoto(
      ["https://x.supabase.co/a.png", "https://x.supabase.co/b.png"],
      "modelo",
      undefined,
      [{ title: "Casaco de Couro", kind: "Casacos" }, { title: "Calça de lã", kind: "Calças" }],
      ["calcado"],
    );
    expect(prompt).toMatch(/EXACTLY 2 PRODUCTS/);
    expect(prompt).toMatch(/Image 1: Casaco de Couro \(Casacos\)/);
    expect(prompt).toMatch(/no extra shirt, sweater/);
    expect(prompt).toMatch(/feet are not visible/);
    expect(prompt).not.toMatch(/plain undershirt/);
  });

  it("deteta as peças na fotografia com o Gemini e junta o texto aos bocados", async () => {
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    let input: Record<string, unknown> = {};
    vi.stubGlobal("fetch", async (u: string, init?: RequestInit) => {
      if (u.includes("/models/google/gemini-3-flash/predictions")) {
        input = JSON.parse(init!.body as string).input;
        return json({ id: "g1", status: "succeeded", output: ['{"pieces":', '[{"id":"p1","found":true,"box":[1,2,3,4]}],"extras":[]}'] });
      }
      return json({}, 404);
    });
    const { detectOutfitPieces } = await import("./replicate");
    const text = await detectOutfitPieces(
      "https://x.supabase.co/ia.png",
      ["https://x.supabase.co/a.png"],
      [{ title: "Casaco de Couro" }],
      [{ title: "Malha de lã", kind: "Camisolas" }],
    );
    expect(text).toContain('"pieces":[');
    expect(input["images"]).toEqual(["https://x.supabase.co/ia.png", "https://x.supabase.co/a.png"]);
    expect(String(input["prompt"])).toMatch(/p1: Casaco de Couro \[jacket or coat; leather look; NO hood\] — reference image 2/);
    expect(String(input["prompt"])).toMatch(/c1: Malha de lã \(Camisolas\)/);
  });

  it("se o modelo de deteção foi retirado (410), passa para o de reserva", async () => {
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => {
      asked.push(u);
      if (u.includes("/models/google/gemini-3-flash/")) return json({ detail: "gone" }, 410);
      if (u.includes("/models/google/gemini-2.5-flash/")) return json({ id: "g2", status: "succeeded", output: '{"pieces":[],"extras":[]}' });
      return json({}, 404);
    });
    const { detectOutfitPieces } = await import("./replicate");
    expect(await detectOutfitPieces("https://x.supabase.co/ia.png", ["https://x.supabase.co/a.png"], [{ title: "Casaco" }])).toContain("pieces");
    expect(asked.filter((u) => u.includes("gemini")).map((u) => /models\/(.+)\/predictions/.exec(u)?.[1])).toEqual([
      "google/gemini-3.5-flash",
      "google/gemini-3-flash",
      "google/gemini-2.5-flash",
    ]);
  });

  it("explica quando nenhum modelo de deteção existe", async () => {
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    vi.stubGlobal("fetch", async () => json({ detail: "gone" }, 410));
    const { detectOutfitPieces } = await import("./replicate");
    await expect(detectOutfitPieces("https://x.supabase.co/ia.png", ["https://x.supabase.co/a.png"], [{ title: "Casaco" }])).rejects.toThrow(
      /Nenhum modelo de visão respondeu.*sem token do AI Gateway.*respondeu 410: gone/,
    );
  });

  it("se os modelos conhecidos foram todos retirados, procura o Gemini Flash mais recente na Replicate", async () => {
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => {
      asked.push(u);
      if (u.includes("/v1/search"))
        return json({
          models: [
            { model: { owner: "google", name: "gemini-4-flash-lite" } },
            { model: { owner: "google", name: "gemini-4-flash" } },
            { model: { owner: "someone", name: "gemini-9-flash" } },
            { model: { owner: "google", name: "gemini-4-flash-image" } },
          ],
        });
      if (u.includes("/models/google/gemini-4-flash/predictions")) return json({ id: "g4", status: "succeeded", output: ['{"pieces":[]', ',"extras":[]}'] });
      return json({ detail: "Model is deprecated" }, 410);
    });
    const { detectOutfitPieces } = await import("./replicate");
    expect(await detectOutfitPieces("https://x.supabase.co/ia.png", ["https://x.supabase.co/a.png"], [{ title: "Casaco" }])).toBe('{"pieces":[],"extras":[]}');
    expect(asked.some((u) => u.includes("gemini-4-flash-lite"))).toBe(false);
  });

  it("o pedido de deteção descreve cada peça em inglês e pede para comparar a construção", async () => {
    const { detectPrompt, describeItem } = await import("./outfit-prompts");
    expect(describeItem({ title: "Polo de malha", kind: "Polos" })).toMatch(/polo collar.*NO hood/);
    expect(describeItem({ title: "Polo de poliéster com capuz" })).toMatch(/hood only if the reference photo shows one/);
    expect(describeItem({ title: "Polo de poliéster com capuz" })).not.toMatch(/NO hood/);
    expect(describeItem({ title: "Camisola de lã" })).toMatch(/sweater.*wool.*NO hood/);
    expect(detectPrompt([{ title: "Polo de malha" }])).toMatch(/"same":true/);
  });

  it("usa primeiro o AI Gateway da Vercel, com as fotografias do fornecedor em data URI", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "gw_test");
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    let body: { model?: string; messages?: { content: { type: string; image_url?: { url: string } }[] }[] } = {};
    let auth = "";
    vi.stubGlobal("fetch", async (u: string, init?: RequestInit) => {
      if (u === "https://ae01.alicdn.com/kf/a.jpg") return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } });
      if (u === "https://ai-gateway.vercel.sh/v1/chat/completions") {
        body = JSON.parse(init!.body as string);
        auth = String((init!.headers as Record<string, string>)["Authorization"]);
        return json({ choices: [{ message: { content: '{"pieces":[],"extras":[]}' } }] });
      }
      return json({}, 404);
    });
    const { detectOutfitPieces } = await import("./replicate");
    expect(await detectOutfitPieces("https://x.supabase.co/ia.png", ["https://ae01.alicdn.com/kf/a.jpg"], [{ title: "Casaco" }])).toBe('{"pieces":[],"extras":[]}');
    expect(auth).toBe("Bearer gw_test");
    expect(body.model).toBe("google/gemini-3-flash");
    const imgs = body.messages![0]!.content.filter((c) => c.type === "image_url").map((c) => c.image_url!.url);
    expect(imgs[0]).toBe("https://x.supabase.co/ia.png");
    expect(imgs[1]).toMatch(/^data:image\/jpeg;base64,/);
  });

  it("sem crédito no AI Gateway, passa logo para a Replicate", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "gw_test");
    vi.stubEnv("REPLICATE_API_TOKEN", "r8_test");
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => {
      asked.push(u);
      if (u.includes("ai-gateway")) return json({ error: { message: "Insufficient credits" } }, 402);
      if (u.includes("/models/google/gemini-3.5-flash/predictions")) return json({ id: "g", status: "succeeded", output: "{}" });
      return json({}, 404);
    });
    const { detectOutfitPieces } = await import("./replicate");
    expect(await detectOutfitPieces("https://x.supabase.co/ia.png", ["https://x.supabase.co/a.png"], [{ title: "Casaco" }])).toBe("{}");
    expect(asked.filter((u) => u.includes("ai-gateway"))).toHaveLength(1);
  });

  it("no plano grátis do AI Gateway, passa aos modelos incluídos nele (flash-lite)", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "gw_test");
    const models: string[] = [];
    vi.stubGlobal("fetch", async (u: string, init?: RequestInit) => {
      if (u.includes("ai-gateway")) {
        const m = JSON.parse(init!.body as string).model as string;
        models.push(m);
        if (!m.endsWith("flash-lite")) return json({ error: { message: "Free tier users do not have access to this model." } }, 403);
        return json({ choices: [{ message: { content: '{"pieces":[]}' } }] });
      }
      return json({}, 404);
    });
    const { detectOutfitPieces } = await import("./replicate");
    expect(await detectOutfitPieces("https://x.supabase.co/ia.png", ["https://x.supabase.co/a.png"], [{ title: "Casaco" }])).toBe('{"pieces":[]}');
    expect(models).toEqual(["google/gemini-3-flash", "google/gemini-3.5-flash", "google/gemini-2.5-flash", "google/gemini-2.5-flash-lite"]);
  });
});
