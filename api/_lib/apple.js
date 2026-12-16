// Cliente compartilhado da App Store Server API — usado tanto por
// api/verify-apple-purchase.js (confirmar uma compra na hora) quanto por
// api/apple-server-notifications.js (re-checar o estado real quando chega
// uma notificação de mudança). Usa a biblioteca oficial da Apple
// (@apple/app-store-server-library) em vez de assinar JWT/verificar JWS na
// mão — verificação de cadeia de certificado é fácil de errar escrevendo
// do zero.
//
// Varredura 2026-10-25 — a versão anterior não tinha como funcionar, por
// três motivos independentes, conferidos no código da lib (3.1.0):
//   1. `new SignedDataVerifier([], true, PRODUCTION, BUNDLE_ID)` sem o
//      appAppleId LANÇA no construtor em Production ("appAppleId is
//      required when the environment is Production") — toda compra iOS
//      caía em `verification_failed`, e toda notificação da App Store era
//      descartada com 200 (sem retry).
//   2. rootCertificates vazio: verifyCertificateChainWithoutCaching itera
//      as raízes confiáveis pra validar a cadeia x5c; sem nenhuma, nada
//      valida (VERIFICATION_FAILURE). A lib NÃO embute as raízes da Apple
//      — precisam vir de fora (ver getRootCertificates).
//   3. Tudo preso em Production: compras de Sandbox/TestFlight/revisão da
//      Apple vêm com environment "Sandbox" e falhavam em
//      INVALID_ENVIRONMENT; a API de status também tem URL própria por
//      ambiente. Agora o ambiente é lido do próprio JWS e tudo (verifier,
//      cliente da API) é escolhido por ele, com fallback Production →
//      Sandbox na consulta de status (recomendação da própria Apple).
//
// Variáveis de ambiente:
//   APPLE_PRIVATE_KEY   — chave .p8 da App Store Connect (PEM; "\n" literal
//                         é normalizado)
//   APPLE_KEY_ID, APPLE_ISSUER_ID — da mesma chave
//   APPLE_APP_APPLE_ID  — "Apple ID" numérico do app (App Store Connect →
//                         App Information → General Information). Só é
//                         exigido pra verificar JWS de Production.
//   APPLE_ROOT_CERTS_BASE64 — certificados raiz da Apple em DER, base64,
//                         separados por vírgula (baixar em
//                         https://www.apple.com/certificateauthority/ —
//                         Apple Root CA - G3 é o que assina a App Store;
//                         G2 e o "Apple Inc. Root" podem ir junto). Opcional:
//                         a G3 já vem no código (api/_lib/appleRootCa.js), e
//                         pode ficar VAZIA. Aceita também PEM; item que não
//                         for certificado é ignorado com aviso no log, em vez
//                         de derrubar a verificação inteira.
import {
  AppStoreServerAPIClient, SignedDataVerifier, Environment, APIError,
} from '@apple/app-store-server-library'
import { X509Certificate } from 'node:crypto'
import { parseRootCertificates } from './appleRootCa.js'

export const BUNDLE_ID = 'com.jesuscorner.app'

function normalizeEnvironment(value) {
  return String(value ?? '').toLowerCase() === 'sandbox' ? Environment.SANDBOX : Environment.PRODUCTION
}

// Lê o payload de um JWS SEM verificar — só pra descobrir o ambiente
// (Sandbox/Production) e escolher verifier/cliente certos. A verificação
// de verdade vem logo depois, no SignedDataVerifier daquele ambiente.
function unverifiedPayload(jws) {
  try {
    const part = String(jws).split('.')[1]
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
  } catch {
    return null
  }
}

export function environmentOfSignedTransaction(jws) {
  return normalizeEnvironment(unverifiedPayload(jws)?.environment)
}

export function environmentOfSignedNotification(signedPayload) {
  return normalizeEnvironment(unverifiedPayload(signedPayload)?.data?.environment)
}

let _rootCerts = null
function getRootCertificates() {
  if (_rootCerts) return _rootCerts
  _rootCerts = parseRootCertificates(process.env.APPLE_ROOT_CERTS_BASE64, X509Certificate, label => {
    console.error(`[apple] ${label} não é um certificado válido — ignorado (a G3 embutida segue valendo)`)
  })
  return _rootCerts
}

function privateKey() {
  return (process.env.APPLE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n')
}

const _apiClients = {}
function getApiClient(environment) {
  if (!_apiClients[environment]) {
    _apiClients[environment] = new AppStoreServerAPIClient(
      privateKey(),
      process.env.APPLE_KEY_ID,
      process.env.APPLE_ISSUER_ID,
      BUNDLE_ID,
      environment,
    )
  }
  return _apiClients[environment]
}

const _verifiers = {}
function getVerifier(environment) {
  if (!_verifiers[environment]) {
    let appAppleId
    if (environment === Environment.PRODUCTION) {
      appAppleId = Number(process.env.APPLE_APP_APPLE_ID)
      if (!Number.isFinite(appAppleId) || appAppleId <= 0) {
        throw new Error('apple_app_apple_id_missing: defina APPLE_APP_APPLE_ID (ver api/_lib/apple.js)')
      }
    }
    _verifiers[environment] = new SignedDataVerifier(getRootCertificates(), true, environment, BUNDLE_ID, appAppleId)
  }
  return _verifiers[environment]
}

// Sempre busca o estado direto na fonte (nunca confia no conteúdo de uma
// notificação de webhook, nem no JWS que o cliente manda, sozinhos) — mesma
// filosofia do stripe-webhook.js e de _lib/googlePlay.js. Tenta primeiro no
// ambiente informado; se Production responder "transação não encontrada"
// (4040010), tenta Sandbox — é assim que a Apple manda tratar compras de
// teste chegando num servidor de produção.
export async function getSubscriptionStatuses(originalTransactionId, environment = Environment.PRODUCTION) {
  try {
    return await getApiClient(environment).getAllSubscriptionStatuses(originalTransactionId)
  } catch (err) {
    const notFound = err?.apiError === APIError.TRANSACTION_ID_NOT_FOUND || err?.apiError === 4040010
    if (environment === Environment.PRODUCTION && notFound) {
      return getApiClient(Environment.SANDBOX).getAllSubscriptionStatuses(originalTransactionId)
    }
    throw err
  }
}

// O status relevante dentro de StatusResponse: a resposta é agrupada por
// subscription group, cada um com `lastTransactions[]` — procura o item da
// PRÓPRIA originalTransactionId em todos os grupos (antes pegava o
// [0][0] cego). Cai no primeiro item se não achar.
export function findSubscriptionStatus(statusResponse, originalTransactionId) {
  const groups = statusResponse?.data ?? []
  for (const g of groups) {
    const hit = (g.lastTransactions ?? []).find(t => t.originalTransactionId === originalTransactionId)
    if (hit) return hit.status
  }
  return groups[0]?.lastTransactions?.[0]?.status
}

// A renovação automática está desligada? (2026-11-19) A Apple mantém o
// status ACTIVE até o fim do período mesmo depois de a pessoa cancelar — o
// cancelamento só aparece no autoRenewStatus da renewal info (0 = desligada).
// Usa a do próprio statusResponse (sempre buscado na fonte) quando houver,
// senão a da notificação. Na dúvida (não deu para decodificar), false.
export async function appleCancelAtPeriodEnd(statusResponse, originalTransactionId, environment, fallbackSignedRenewalInfo = null) {
  let signed = fallbackSignedRenewalInfo
  for (const g of statusResponse?.data ?? []) {
    const hit = (g.lastTransactions ?? []).find(t => t.originalTransactionId === originalTransactionId)
    if (hit?.signedRenewalInfo) { signed = hit.signedRenewalInfo; break }
  }
  if (!signed) return false
  try {
    const info = await getVerifier(environment).verifyAndDecodeRenewalInfo(signed)
    return info?.autoRenewStatus === 0
  } catch (err) {
    console.error('Falha ao ler a renovação da Apple:', err?.message ?? err)
    return false
  }
}

export async function decodeSignedTransaction(signedTransactionInfo) {
  const verifier = getVerifier(environmentOfSignedTransaction(signedTransactionInfo))
  return verifier.verifyAndDecodeTransaction(signedTransactionInfo)
}

export async function decodeSignedNotification(signedPayload) {
  const verifier = getVerifier(environmentOfSignedNotification(signedPayload))
  return verifier.verifyAndDecodeNotification(signedPayload)
}

// Traduz o status numérico da App Store Server API pro vocabulário que o
// resto do app já usa (o mesmo que o Stripe/Play gravam). Conferido contra
// o enum Status da lib: 1=ACTIVE 2=EXPIRED 3=BILLING_RETRY
// 4=BILLING_GRACE_PERIOD 5=REVOKED.
const STATE_MAP = {
  1: 'active',
  2: 'canceled',
  3: 'past_due',
  // Período de carência (A10): o cartão falhou, mas a loja garante o acesso
  // por alguns dias enquanto tenta cobrar de novo — a pessoa continua com
  // Premium. Se a cobrança não vier, a Apple avisa e o status vira 3 ou 2.
  4: 'active',
  5: 'canceled',
}

export function mapAppleSubscriptionState(status) {
  return STATE_MAP[status] ?? 'incomplete'
}

export { Environment }
