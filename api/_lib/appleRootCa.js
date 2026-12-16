// Apple Root CA - G3 (DER em base64): a raiz que assina as compras e as
// notificações da App Store. Certificado público, publicado pela Apple em
// https://www.apple.com/certificateauthority/ — impressão digital SHA-256
// 63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79.
// Fica no código (não num arquivo .cer lido com fs) porque a função da
// Vercel não levava o .cer junto: em produção toda compra do iPhone falhava
// com apple_root_certs_missing. Cópia binária em api/_lib/AppleRootCA-G3.cer;
// scripts/test-apple-raiz.mjs confere que os dois são iguais.
export const APPLE_ROOT_CA_G3_BASE64 = 'MIICQzCCAcmgAwIBAgIILcX8iNLFS5UwCgYIKoZIzj0EAwMwZzEbMBkGA1UEAwwSQXBwbGUgUm9vdCBDQSAtIEczMSYwJAYDVQQLDB1BcHBsZSBDZXJ0aWZpY2F0aW9uIEF1dGhvcml0eTETMBEGA1UECgwKQXBwbGUgSW5jLjELMAkGA1UEBhMCVVMwHhcNMTQwNDMwMTgxOTA2WhcNMzkwNDMwMTgxOTA2WjBnMRswGQYDVQQDDBJBcHBsZSBSb290IENBIC0gRzMxJjAkBgNVBAsMHUFwcGxlIENlcnRpZmljYXRpb24gQXV0aG9yaXR5MRMwEQYDVQQKDApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzB2MBAGByqGSM49AgEGBSuBBAAiA2IABJjpLz1AcqTtkyJygRMc3RCV8cWjTnHcFBbZDuWmBSp3ZHtfTjjTuxxEtX/1H7YyYl3J6YRbTzBPEVoA/VhYDKX1DyxNB0cTddqXl5dvMVztK517IDvYuVTZXpmkOlEKMaNCMEAwHQYDVR0OBBYEFLuw3qFYM4iapIqZ3r6966/ayySrMA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0PAQH/BAQDAgEGMAoGCCqGSM49BAMDA2gAMGUCMQCD6cHEFl4aXTQY2e3v9GwOAEZLuN+yRhHFD/3meoyhpmvOwgPUnPWTxnS4at+qIxUCMG1mihDK1A3UT82NQz60imOlM27jbdoXt2QfyFMm+YhidDkLF1vLUagM6BgD56KyKA=='

// Lê APPLE_ROOT_CERTS_BASE64 sem deixar um valor ruim derrubar tudo. A lib
// da Apple faz `new X509Certificate(cert)` pra cada raiz no construtor do
// SignedDataVerifier: um único item que não é certificado (PEM colado com
// cabeçalho, aspas, espaço no meio, base64 cortado) LANÇAVA ali, e toda
// compra e notificação do iPhone falhava — mesmo com a G3 embutida, que já
// basta. Agora: aceita DER em base64 ou PEM, separados por vírgula ou linha;
// item inválido é descartado (e avisado), a G3 embutida vai sempre, e
// repetidas (a G3 também na variável) entram uma vez só.
export function parseRootCertificates(raw, X509Certificate, onInvalid = () => {}) {
  const certs = []
  const seen = new Set()
  function add(der, label) {
    let fingerprint
    try {
      fingerprint = new X509Certificate(der).fingerprint256
    } catch {
      onInvalid(label)
      return
    }
    if (seen.has(fingerprint)) return
    seen.add(fingerprint)
    certs.push(der)
  }
  const text = String(raw ?? '').replace(/\\n/g, '\n')
  const pems = text.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ?? []
  const rest = text.replace(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g, ',')
  const items = [
    ...pems.map(p => p.replace(/-----(BEGIN|END) CERTIFICATE-----/g, '')),
    ...rest.split(/[,;\n]/),
  ]
  items.forEach((item, i) => {
    const b64 = item.replace(/["'\s]/g, '')
    if (!b64) return
    add(Buffer.from(b64, 'base64'), `APPLE_ROOT_CERTS_BASE64 item ${i + 1}`)
  })
  add(Buffer.from(APPLE_ROOT_CA_G3_BASE64, 'base64'), 'Apple Root CA - G3 embutida')
  return certs
}
