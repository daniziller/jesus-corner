// As caixas de consentimento — uma lista só, usada no cadastro
// (SignupScreen), na tela de política atualizada (ConsentRefreshScreen) e
// antes de entrar com Google/Apple (LoginScreen). Revisão de LGPD de
// 2026-11-18: cada finalidade numa caixa própria, todas desmarcadas.
//
//   Obrigatórias: idade (18+), termos e privacidade, dados sobre a fé.
//     A dos dados sobre a fé (dado sensível, art. 11 I) vem destacada —
//     cartão com borda laranja e título —, lista as finalidades e lembra
//     de não identificar outras pessoas nos pedidos de oração.
//   Opcionais: escrita assistida (o texto vai para a Anthropic, nos EUA —
//     art. 33) e e-mails de novidades.
//   Campanhas (opcional): só aparece no cadastro de quem chegou por um link
//     de anúncio (prop `campaign`) — autoriza ligar o código do anúncio à
//     conta. As telas passam o código em consentRecords(c, { campaignCode }).
//   Contato publicitário (opcional): aceitar contato da equipe de
//     divulgação. Marcada, abre a escolha do canal — e-mail e/ou WhatsApp
//     ou telefone, os dois desmarcados. Sem canal escolhido, nada é gravado.
import { t } from '../i18n'
import { termsUrl, privacyUrl } from '../utils/legalLinks'
import AppIcon from '../icons/AppIcon'
import { PURPOSES } from './consent'
import { cleanPhone } from '../admin/campaignMath'

const FONT = 'var(--font-bento)'

export const EMPTY_CHOICES = { adult: false, terms: false, sensitive: false, ai: false, marketing: false, campaign: false, adContact: false, adEmail: false, adPhone: false, adPhoneNumber: '' }

export function requiredChecked(c) {
  return c.adult && c.terms && c.sensitive
}

// O que gravar no servidor a partir das caixas. Com campaignCode (a pessoa
// chegou por um anúncio), a resposta da caixa de campanhas vai junto, marcada
// ou não: o servidor soma o cadastro no total do anúncio e só guarda o
// código na conta se ela autorizou.
export function consentRecords(c, { campaignCode = '' } = {}) {
  return [
    { purpose: PURPOSES.ADULT, granted: c.adult },
    { purpose: PURPOSES.TERMS, granted: c.terms },
    { purpose: PURPOSES.SENSITIVE_DATA, granted: c.sensitive },
    { purpose: PURPOSES.AI_PROCESSING, granted: c.ai },
    { purpose: PURPOSES.MARKETING_EMAIL, granted: c.marketing },
    ...(campaignCode ? [{ purpose: PURPOSES.CAMPAIGN_MEASUREMENT, granted: !!c.campaign, campaignCode }] : []),
    // Contato publicitário: só vai no registro o canal que a pessoa marcou
    // (a caixa e o canal nascem desmarcados; sem eles, nada muda no que ela
    // já tinha escolhido antes). O telefone só conta com um número válido.
    ...(c.adContact && c.adEmail ? [{ purpose: PURPOSES.AD_CONTACT_EMAIL, granted: true }] : []),
    ...(c.adContact && c.adPhone && cleanPhone(c.adPhoneNumber) ? [{ purpose: PURPOSES.AD_CONTACT_PHONE, granted: true, phone: cleanPhone(c.adPhoneNumber) }] : []),
  ]
}

export default function ConsentChoices({ value, onChange, lang, campaign = false }) {
  const set = key => () => onChange({ ...value, [key]: !value[key] })
  const A = k => t(`auth.${k}`, undefined, lang)
  const L = k => t(`account.${k}`, undefined, lang)
  const stop = e => e.stopPropagation()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <Row checked={value.adult} onToggle={set('adult')}>{A('consentAdult')}</Row>
      <Row checked={value.terms} onToggle={set('terms')}>
        {L('consentPrefix')}
        <a href={termsUrl(lang)} target="_blank" rel="noopener noreferrer" style={styles.link} onClick={stop}>{L('consentTerms')}</a>
        {L('consentMiddle')}
        <a href={privacyUrl(lang)} target="_blank" rel="noopener noreferrer" style={styles.link} onClick={stop}>{L('consentPrivacy')}</a>
        {L('consentSuffix')}
      </Row>
      <Row checked={value.sensitive} onToggle={set('sensitive')} highlight kicker={A('sensitiveKicker')} hint={A('sensitiveHint')}>
        {A('agreeToSensitiveData')}
      </Row>
      <Row checked={value.ai} onToggle={set('ai')}>{A('agreeToAi')}</Row>
      <Row checked={value.marketing} onToggle={set('marketing')}>{A('agreeToMarketing')}</Row>
      {campaign && <Row checked={!!value.campaign} onToggle={set('campaign')}>{A('agreeToCampaign')}</Row>}
      <Row checked={!!value.adContact} onToggle={set('adContact')}>{A('agreeToAdContact')}</Row>
      {value.adContact && (
        <div style={styles.sub} data-bloco="contato-publicitario">
          <p style={styles.subTitle}>{A('adContactHow')}</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Chip on={!!value.adEmail} onToggle={set('adEmail')}>{A('adContactEmail')}</Chip>
            <Chip on={!!value.adPhone} onToggle={set('adPhone')}>{A('adContactPhone')}</Chip>
          </div>
          {!value.adEmail && !value.adPhone && <p style={styles.hint}>{A('adContactPick')}</p>}
          {value.adPhone && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <span style={styles.subLabel}>{A('adContactPhoneLabel')}</span>
              <input
                style={styles.input} type="tel" inputMode="tel" autoComplete="tel" maxLength={22}
                value={value.adPhoneNumber ?? ''} placeholder={A('adContactPhonePlaceholder')}
                onChange={e => onChange({ ...value, adPhoneNumber: e.target.value })}
              />
              <span style={styles.hint}>{A(value.adPhoneNumber && !cleanPhone(value.adPhoneNumber) ? 'adContactPhoneInvalid' : 'adContactPhoneHint')}</span>
            </label>
          )}
        </div>
      )}
    </div>
  )
}

function Chip({ on, onToggle, children }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} onClick={onToggle} style={{ ...styles.chip, ...(on ? styles.chipOn : null) }}>
      {on && <AppIcon name="Check" size={12} strokeWidth={3} color="#fff" />}
      {children}
    </button>
  )
}

function Row({ checked, onToggle, highlight = false, kicker, hint, children }) {
  return (
    <div
      role="checkbox" aria-checked={checked} tabIndex={0} onClick={onToggle}
      onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onToggle() } }}
      style={{ ...styles.card, ...(highlight ? styles.cardHighlight : null) }}
    >
      <div style={{ ...styles.box, background: checked ? 'var(--bento-accent)' : 'var(--bento-line)' }}>
        {checked && <AppIcon name="Check" size={14} strokeWidth={2.8} color="var(--bento-ink)" />}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        {kicker && <p style={styles.kicker}>{kicker}</p>}
        <p style={styles.text}>{children}</p>
        {hint && <p style={styles.hint}>{hint}</p>}
      </div>
    </div>
  )
}

const styles = {
  card: { borderRadius: 20, background: 'var(--bento-card)', padding: '14px 16px', display: 'flex', alignItems: 'flex-start', gap: 13, cursor: 'pointer' },
  cardHighlight: { boxShadow: 'inset 0 0 0 2px var(--bento-accent)' },
  box: { width: 26, height: 26, borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' },
  kicker: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '2px 0 4px' },
  text: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t2)', margin: 0 },
  hint: { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-t3)', margin: '6px 0 0' },
  link: { color: 'var(--bento-accent)', fontWeight: 700, textDecoration: 'none' },
  sub: { borderRadius: 20, background: 'var(--bento-card)', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10, marginTop: -2 },
  subTitle: { fontFamily: FONT, fontSize: 12, fontWeight: 700, lineHeight: 1.3, color: 'var(--bento-ink)', margin: 0 },
  subLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--bento-t3)' },
  chip: { display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', borderRadius: 999, background: 'var(--bento-line)', padding: '9px 14px', fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'var(--bento-t2)', cursor: 'pointer' },
  chipOn: { background: 'var(--bento-ink)', color: '#fff' },
  input: { width: '100%', boxSizing: 'border-box', border: '1px solid var(--bento-divider)', borderRadius: 12, background: 'var(--bento-line)', padding: '11px 12px', fontFamily: FONT, fontSize: 14, fontWeight: 600, color: 'var(--bento-ink)', outline: 'none' },
}
