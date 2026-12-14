// E-mail "Sua conta foi excluída" (2026-12-14): antes, o app só saía da
// conta e a pessoa não recebia confirmação nenhuma. Vai pro e-mail da conta
// logo depois de eraseAccount() terminar — na exclusão pelo app
// (api/delete-account.js) e na feita pela equipe a pedido
// (api/admin/person.js). Falha no envio nunca desfaz nem trava a exclusão.
//
// Assinatura da loja (Apple/Google): excluir a conta não cancela a
// cobrança da loja, só a própria pessoa consegue. O e-mail diz como.
import { escapeHtml } from './escapeHtml.js'
import { emailFooterLinksHtml } from './emailFooter.js'
import { sendEmail } from './resend.js'

const APP_URL = 'https://app.jesuscorner.app'

const COPY = {
  pt: {
    subject: "Sua conta no Jesus' Corner foi excluída",
    heading: 'Sua conta foi excluída',
    hello: name => (name ? `Olá, ${name}.` : 'Olá.'),
    intro: date => `Confirmamos que a sua conta no Jesus’ Corner, ligada a este e-mail, foi excluída em ${date}.`,
    whatTitle: 'O que aconteceu',
    what: [
      'Seu perfil, sua foto, suas anotações, seus pedidos de oração privados e seu histórico de leitura foram apagados.',
      'O que você escreveu em grupos e conversas com outras pessoas continua lá para elas, mas sem o seu nome: aparece como “Conta removida”.',
      'Só guardamos o que a lei obriga, como os registros de pagamentos já feitos.',
    ],
    stripe: 'A sua assinatura paga pelo site foi cancelada. Não haverá novas cobranças.',
    storeTitle: 'Atenção: a sua assinatura da loja continua ativa',
    apple: 'Excluir a conta não cancela a assinatura da App Store: só você pode cancelar. No iPhone, abra Ajustes → toque no seu nome → Assinaturas → Jesus’ Corner → Cancelar assinatura.',
    google_play: 'Excluir a conta não cancela a assinatura do Google Play: só você pode cancelar. No celular, abra a Play Store → toque na sua foto → Pagamentos e assinaturas → Assinaturas → Jesus’ Corner → Cancelar assinatura.',
    again: 'Se quiser voltar, é só criar uma conta nova quando quiser, com este mesmo e-mail.',
    notYou: 'Não foi você quem pediu? Responda a este e-mail ou escreva para info@jesuscorner.app.',
    thanks: 'Obrigado por ter caminhado com a gente.',
  },
  en: {
    subject: "Your Jesus' Corner account was deleted",
    heading: 'Your account was deleted',
    hello: name => (name ? `Hi, ${name}.` : 'Hi.'),
    intro: date => `We confirm that your Jesus’ Corner account linked to this email was deleted on ${date}.`,
    whatTitle: 'What happened',
    what: [
      'Your profile, photo, notes, private prayer requests and reading history were deleted.',
      'What you wrote in groups and conversations with other people stays there for them, but without your name: it shows as “Conta removida” (removed account).',
      'We only keep what the law requires, such as records of payments already made.',
    ],
    stripe: 'Your subscription paid on the website was canceled. There will be no new charges.',
    storeTitle: 'Heads up: your store subscription is still active',
    apple: 'Deleting the account does not cancel the App Store subscription: only you can cancel it. On your iPhone, open Settings → tap your name → Subscriptions → Jesus’ Corner → Cancel Subscription.',
    google_play: 'Deleting the account does not cancel the Google Play subscription: only you can cancel it. On your phone, open the Play Store → tap your photo → Payments & subscriptions → Subscriptions → Jesus’ Corner → Cancel subscription.',
    again: 'If you want to come back, you can create a new account any time with this same email.',
    notYou: "Didn't ask for this? Reply to this email or write to info@jesuscorner.app.",
    thanks: 'Thank you for walking with us.',
  },
}

export function formatDeletedDate(date, lang) {
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'pt-BR', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo',
  }).format(date)
}

// storeProvider: 'apple' | 'google_play' | null (só quando ainda ativa).
export function buildAccountDeletedEmail({ lang = 'pt', name = '', deletedAt = new Date(), stripeCanceled = false, storeProvider = null }) {
  const c = COPY[lang === 'en' ? 'en' : 'pt']
  const safeName = escapeHtml(String(name || '').trim().split(/\s+/)[0] || '')
  const p = text => `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#525252;">${text}</p>`
  const store = storeProvider && c[storeProvider]
    ? `<tr><td style="padding:0 32px 20px;">
            <div style="background:#FFF4E5;border:1.5px solid #F0662B;border-radius:16px;padding:16px 18px;">
              <p style="margin:0 0 6px;font-size:14px;font-weight:800;color:#121212;">${c.storeTitle}</p>
              <p style="margin:0;font-size:13.5px;line-height:1.6;color:#525252;">${c[storeProvider]}</p>
            </div>
          </td></tr>`
    : ''
  const html = `<!doctype html>
<html lang="${lang === 'en' ? 'en' : 'pt-BR'}">
  <body style="margin:0;padding:0;background:#F5F5F5;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <span style="display:none;font-size:1px;color:#F5F5F5;line-height:1px;max-height:0;overflow:hidden;">${c.intro(formatDeletedDate(deletedAt, lang))}</span>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F5;padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background:#ffffff;border-radius:20px;overflow:hidden;">
          <tr><td style="background:#141414;padding:36px 32px;text-align:center;">
            <img src="${APP_URL}/icons/icon-192.png" width="56" height="56" style="border-radius:14px;display:block;margin:0 auto 12px;" alt="Jesus' Corner" />
            <div style="font-size:18px;font-weight:900;letter-spacing:0.5px;">
              <span style="color:#ffffff;">JESUS'</span> <span style="color:#9D4300;">CORNER</span>
            </div>
          </td></tr>
          <tr><td style="padding:32px 32px 6px;">
            <h1 style="margin:0 0 14px;font-size:20px;font-weight:800;color:#121212;line-height:1.3;">${c.heading}</h1>
            ${p(c.hello(safeName))}
            ${p(c.intro(formatDeletedDate(deletedAt, lang)))}
          </td></tr>
          ${store}
          <tr><td style="padding:0 32px 6px;">
            <p style="margin:0 0 8px;font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#9D4300;">${c.whatTitle}</p>
            <ul style="margin:0 0 14px;padding:0 0 0 18px;font-size:14px;line-height:1.6;color:#525252;">
              ${c.what.map(item => `<li style="margin:0 0 6px;">${item}</li>`).join('\n              ')}
            </ul>
            ${stripeCanceled ? p(c.stripe) : ''}
            ${p(c.again)}
            ${p(c.notYou)}
            <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#121212;font-weight:700;">${c.thanks}</p>
          </td></tr>
          <tr><td style="padding:0 32px 28px;border-top:1px solid #F5F5F5;text-align:center;">
            ${emailFooterLinksHtml()}
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`
  return { subject: c.subject, html }
}

// Nome (do perfil, que é o que a pessoa edita no app) e idioma, lidos ANTES
// de eraseAccount() — depois, o perfil vira "Conta removida".
export async function readDeletedEmailInfo({ db, userId, meta = {} }) {
  let name = meta.name ?? ''
  try {
    const { data } = await db.from('profiles').select('name').eq('user_id', userId).maybeSingle()
    if (data?.name) name = data.name
  } catch { /* fica o nome do cadastro */ }
  return { name, lang: meta.language === 'en' ? 'en' : 'pt' }
}

// Nunca lança: a conta já foi excluída, o e-mail é só a confirmação.
export async function sendAccountDeletedEmail({ to, lang, name, stripeCanceled, storeProvider }) {
  if (!to) return false
  try {
    const { subject, html } = buildAccountDeletedEmail({ lang, name, stripeCanceled, storeProvider })
    await sendEmail({ to, subject, html, headers: { 'Reply-To': 'info@jesuscorner.app' } })
    return true
  } catch (err) {
    console.error('Falha ao enviar o e-mail de conta excluída:', err?.message ?? err)
    return false
  }
}
