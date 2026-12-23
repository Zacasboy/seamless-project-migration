// Ajudas para escrever na base de dados por grupos, em vez de um pedido por linha.

/** Ids por pedido: os filtros vão no endereço, que tem tamanho limitado. */
const IDS_PER_REQUEST = 100;

export function groupBy<T>(rows: T[], key: (row: T) => string) {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const g = out.get(k);
    if (g) g.push(r);
    else out.set(k, [r]);
  }
  return out;
}

export function chunks<T>(rows: T[], size = IDS_PER_REQUEST) {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

/** Corre as tarefas com um máximo de `limit` ao mesmo tempo. */
export async function runLimited(tasks: (() => PromiseLike<unknown>)[], limit = 8) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, tasks.length) }, async () => {
      while (next < tasks.length) await tasks[next++]!();
    }),
  );
}
