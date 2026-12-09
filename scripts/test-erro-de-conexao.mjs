// Quando a abertura do app mostra "Sem conexão" em vez da tela de entrar
// (src/auth/connectionError.js, usado no bootstrap de App.jsx).
import { isConnectionError } from '../src/auth/connectionError.js'

let failures = 0
function check(name, actual, expected) {
  const ok = actual === expected
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${expected}, veio ${actual}`}`)
}

check('TypeError do fetch', isConnectionError(new TypeError('Failed to fetch')), true)
check('erro do Supabase com texto de fetch', isConnectionError({ message: 'TypeError: Failed to fetch', details: '' }), true)
check('Safari: Load failed', isConnectionError(new Error('Load failed')), true)
check('servidor fora do ar (503)', isConnectionError({ status: 503, message: 'Service Unavailable' }), true)
check('erro de permissão não é conexão', isConnectionError({ code: '42501', message: 'permission denied' }), false)
check('TypeError de código não é conexão', isConnectionError(new TypeError("Cannot read properties of undefined (reading 'id')")), false)
check('sem erro', isConnectionError(undefined), false)

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
