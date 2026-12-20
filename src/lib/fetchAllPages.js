// fetchAllPages.js — junta uma lista que o banco entrega em pedaços. O
// PostgREST corta toda consulta em 1.000 linhas; para uma lista que pode
// passar disso (os membros de um grupo grande), pede página por página até
// vir uma incompleta. `fetchPage(from, to)` devolve as linhas do intervalo
// (inclusivo, como o .range() do Supabase). `maxPages` é um teto de
// segurança: melhor uma lista cortada que um laço sem fim.
export const PAGE_SIZE = 1000

export async function fetchAllPages(fetchPage, { pageSize = PAGE_SIZE, maxPages = 20 } = {}) {
  const all = []
  for (let page = 0; page < maxPages; page++) {
    const rows = (await fetchPage(page * pageSize, (page + 1) * pageSize - 1)) ?? []
    all.push(...rows)
    if (rows.length < pageSize) break
  }
  return all
}
