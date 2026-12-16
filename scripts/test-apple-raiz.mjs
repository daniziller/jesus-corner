// Certificado raiz da Apple (Apple Root CA - G3) usado para verificar as
// compras e as notificações da App Store (api/_lib/apple.js). Público; a
// impressão digital é a que a Apple publica.
// node scripts/test-apple-raiz.mjs
import { readFileSync } from 'node:fs'
import { X509Certificate } from 'node:crypto'
import { APPLE_ROOT_CA_G3_BASE64, parseRootCertificates } from '../api/_lib/appleRootCa.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}

const der = readFileSync(new URL('../api/_lib/AppleRootCA-G3.cer', import.meta.url))
const cert = new X509Certificate(der)
check('é o Apple Root CA - G3', /CN=Apple Root CA - G3/.test(cert.subject) && /O=Apple Inc\./.test(cert.subject), true)
check('impressão digital SHA-256 da Apple', cert.fingerprint256, '63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79')
check('auto-assinado (raiz)', cert.verify(cert.publicKey), true)
check('válido até 2039', new Date(cert.validTo).getUTCFullYear(), 2039)
const embedded = Buffer.from(APPLE_ROOT_CA_G3_BASE64, 'base64')
check('certificado embutido igual ao arquivo .cer', embedded.equals(der), true)
check('impressão digital do embutido', new X509Certificate(embedded).fingerprint256, cert.fingerprint256)
const appleJs = readFileSync(new URL('../api/_lib/apple.js', import.meta.url), 'utf8')
check('apple.js lê as raízes por parseRootCertificates', /parseRootCertificates\(process\.env\.APPLE_ROOT_CERTS_BASE64/.test(appleJs), true)

// APPLE_ROOT_CERTS_BASE64: um valor ruim não pode derrubar a verificação
// (a lib da Apple lança no construtor com um certificado inválido).
const parse = (raw) => { const bad = []; const certs = parseRootCertificates(raw, X509Certificate, l => bad.push(l)); return { n: certs.length, bad: bad.length } }
const pem = `-----BEGIN CERTIFICATE-----\n${APPLE_ROOT_CA_G3_BASE64.match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----`
check('variável vazia: só a G3 embutida', parse(''), { n: 1, bad: 0 })
check('variável ausente: só a G3 embutida', parse(undefined), { n: 1, bad: 0 })
check('G3 em base64 na variável não duplica', parse(APPLE_ROOT_CA_G3_BASE64), { n: 1, bad: 0 })
check('G3 colada como PEM é aceita', parse(pem), { n: 1, bad: 0 })
check('PEM com \\n literal (painel da Vercel)', parse(pem.replace(/\n/g, '\\n')), { n: 1, bad: 0 })
check('com aspas e espaços em volta', parse(`  "${APPLE_ROOT_CA_G3_BASE64}"  `), { n: 1, bad: 0 })
check('lixo é ignorado sem lançar', parse('nao-e-certificado,abc'), { n: 1, bad: 2 })
check('lixo junto da G3 válida', parse(`xyz,${APPLE_ROOT_CA_G3_BASE64}`), { n: 1, bad: 1 })
check('G3 embutida sempre presente', parseRootCertificates('', X509Certificate).some(c => c.equals(embedded)), true)
check('apple.js não depende de ler arquivo (fs)', /readFileSync|from 'node:fs'/.test(appleJs), false)

if (failures) { console.log(`\n${failures} falha(s).`); process.exit(1) }
console.log('\nTudo certo.')
