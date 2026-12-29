// O aviso antigo 'weekly_digest' (X6) saiu do sino: ninguém mais grava e,
// conferido em produção em 9/12/2026, nenhuma linha ficou.
// node scripts/test-aviso-antigo-resumo.mjs
import { readFileSync } from 'node:fs'

const sino = readFileSync(new URL('../src/components/NotificationBell.jsx', import.meta.url), 'utf8')
const { noticeTarget } = await import('../src/notifications/noticesMath.js')
const checks = [
  ['sino sem weekly_digest no código', !/type === 'weekly_digest'/.test(sino)],
  ['resumo semanal continua abrindo a 1ª tela (o destino agora vem de noticesMath)', noticeTarget({ type: 'weekly_summary' })?.kind === 'summary' && sino.includes('onOpenNotice?.(notif)')],
]
let failures = 0
for (const [name, ok] of checks) { if (!ok) failures++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}`) }
console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
