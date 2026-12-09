// Confere, depois do build, se cada arquivo JS cabe no limite do precache
// do modo offline (maximumFileSizeToCacheInBytes em vite.config.js). Um
// arquivo maior que isso fica de fora do precache sem nenhum erro, e o app
// instalado para de abrir sem internet — por isso aqui o build falha.
// Acima de 85% do limite, só avisa.
// Roda sozinho no fim de `npm run build`; à mão: node scripts/check-bundle-size.mjs [pasta-do-build]
import { readdirSync, statSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const PRECACHE_LIMIT_BYTES = 4 * 1024 * 1024
export const WARN_RATIO = 0.85

export function checkSizes(files, limit = PRECACHE_LIMIT_BYTES) {
  const tooBig = files.filter(f => f.bytes > limit)
  const close = files.filter(f => f.bytes <= limit && f.bytes > limit * WARN_RATIO)
  return { tooBig, close }
}

const mb = n => `${(n / 1024 / 1024).toFixed(2)} MiB`

function main() {
  const config = readFileSync(new URL('../vite.config.js', import.meta.url), 'utf8')
  if (!/maximumFileSizeToCacheInBytes: 4 \* 1024 \* 1024/.test(config)) {
    console.error('[check-bundle-size] o limite em vite.config.js mudou: atualize PRECACHE_LIMIT_BYTES aqui também.')
    process.exit(1)
  }
  const dir = process.argv[2] ?? new URL('../dist/assets/', import.meta.url).pathname
  const files = readdirSync(dir).filter(f => f.endsWith('.js')).map(f => ({ name: f, bytes: statSync(join(dir, f)).size }))
  const { tooBig, close } = checkSizes(files)
  const biggest = files.reduce((a, b) => (b.bytes > (a?.bytes ?? 0) ? b : a), null)
  for (const f of close) console.warn(`[check-bundle-size] atenção: ${f.name} tem ${mb(f.bytes)}, perto do limite de ${mb(PRECACHE_LIMIT_BYTES)} do modo offline.`)
  if (tooBig.length) {
    for (const f of tooBig) console.error(`[check-bundle-size] ${f.name} tem ${mb(f.bytes)}, acima do limite de ${mb(PRECACHE_LIMIT_BYTES)}: ficaria fora do precache e o app instalado não abriria sem internet. Carregue telas pesadas sob demanda (lazy/import()).`)
    process.exit(1)
  }
  console.log(`[check-bundle-size] ok: maior arquivo ${biggest?.name} com ${mb(biggest?.bytes ?? 0)} (limite ${mb(PRECACHE_LIMIT_BYTES)}).`)
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) main()
