// cssVars.js — troca var(--x) e var(--x, padrão) num texto (o SVG da
// medalha) pelos valores que `lookup(nome, padrão)` devolve. Puro, para
// poder ser testado em Node; usado por achievementImage.js.
export function resolveCssVars(text, lookup) {
  return text.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)/g, (_, name, fb) => lookup(name, (fb ?? '').trim() || '#000'))
}
