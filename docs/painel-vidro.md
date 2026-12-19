# Painel — sistema de design "vidro"

Linguagem visual do painel de gestão (`/admin`): Glassmorphism + Spatial UI + barra lateral de vidro.
A loja não é afetada: o tema só existe dentro do painel.

## Os três estilos

**Glassmorphism.** Superfícies que parecem vidro fosco pousado sobre luz: fundo translúcido,
desfocagem do que está por trás (`backdrop-filter`), contorno fino e claro de 1 px que apanha a
luz, e uma linha de brilho no topo. Funciona porque há algo colorido atrás — aqui, focos de luz
ambiente (vinho e champanhe) sobre quase-preto. A legibilidade vem primeiro: menus e diálogos usam
um vidro mais denso (≈72–82 % opaco).

**Spatial UI.** A interface organizada em camadas de profundidade, como objetos a flutuar a
distâncias diferentes: fundo ambiente → painéis de conteúdo → cartões e barra lateral → menus,
diálogos e avisos. A profundidade lê-se pela sombra, pela opacidade e pelo movimento: os cartões
sobem ao passar o rato, os indicadores inclinam ligeiramente (3D controlado) e as páginas entram
com um deslize curto.

**Glass Sidebar UI.** A navegação deixa de ser uma coluna colada à margem e passa a ser um painel
de vidro flutuante, com margem e cantos grandes. Recolhe para uma coluna só de ícones (com
tooltips), marca a secção ativa com uma "pílula" que desliza entre itens, mostra contadores, e tem
o perfil no fundo. Em telemóvel vira barra superior + gaveta + doca inferior.

## Camadas (do fundo para a frente)

| Camada | Classe | Desfocagem | Usada em |
| --- | --- | --- | --- |
| Luz ambiente | `.admin-ambient` | — | fundo fixo do painel |
| Painel | `.glass-panel` / `bg-card` | não | secções de conteúdo, tabelas |
| Vidro | `.glass` | 18 px | cartões de indicadores, avisos |
| Vidro denso | `.glass-strong` | 28 px | barra lateral, menus, diálogos, toasts |

Regra de desempenho: só as camadas que flutuam desfocam. Os painéis de conteúdo são translúcidos
sem `backdrop-filter`, porque por trás só há um gradiente suave.

## Peças reutilizáveis

- `src/styles.css` — tokens (`.admin-glass`), camadas, `.spatial-lift`, `.spatial-tilt`,
  `.skeleton-glass`, `.notice-warn`, e o tema aplicado aos componentes shadcn existentes.
- `src/components/admin/glass/surface.ts` — receita `surface({ depth, motion, pad })`.
- `src/components/admin/glass/Glass.tsx` — `GlassCard`, `KpiCard`, `GlassSkeleton`, `PageTransition`.
- `src/components/admin/glass/GlassSidebar.tsx` — `GlassSidebar`, `GlassMobileNav`, `useSidebarState`.
- `src/components/admin/glass/nav.ts` — secções e ícones da navegação.

Movimento com Framer Motion (`motion`), sempre dentro de `<MotionConfig reducedMotion="user">`;
o CSS também respeita `prefers-reduced-motion`.
