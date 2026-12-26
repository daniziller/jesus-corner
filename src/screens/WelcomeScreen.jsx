// WelcomeScreen.jsx — Boas-vindas (quadro 13a do redesign Bento).
//
// A única tela do app que pode ser uma capa: fundo escuro, a assinatura da
// marca (símbolo na placa clara + logotipo, quadro 16a/13a), a frase, as três
// promessas reais do produto e dois caminhos — "Começar a ler" (primário) e
// "Já tenho conta". "Começar a ler" segue pro onboarding (recolhe as
// preferências) e dali direto pro cadastro — desde 2026-09-07 a conta é
// obrigatória pra usar o app, não tem mais leitura sem conta (ver
// finishOnboarding em App.jsx e SignupScreen.jsx, quadro 13c).
//
// 2026-12-26: quase ninguém passava daqui (funil do painel). A tela era só
// texto; agora mostra uma amostra de como é o dia no app (o cartão da
// leitura de hoje e a semana), o botão diz "Começar grátis" e o aviso diz
// que não pede cartão. O toque no botão vira o evento 'start' do funil.
import { useEffect } from 'react'
import { t } from '../i18n'
import { getAppLanguage } from '../i18n/appLanguageStore'
import BrandMark from '../components/BrandMark'
import BrandLogo from '../components/BrandLogo'
import { trackOnboardingEvent } from '../analytics/onboardingEvents'
import AppIcon from '../icons/AppIcon'
import { useEntrada } from '../components/EntradaMoldura'
import TodayPreview from '../components/TodayPreview'

export default function WelcomeScreen({ onStart, onGoLogin }) {
  const lang = getAppLanguage() ?? 'pt'
  const L = (k, vars) => t(`welcome.${k}`, vars, lang)
  // Primeiro evento do funil do admin (23a) — o app não sabe quando foi
  // instalado, então "abriu as boas-vindas" é o proxy mais cedo que dá pra
  // medir (ver mesmo raciocínio em OnboardingFlow.jsx).
  useEffect(() => { trackOnboardingEvent('welcome') }, [])
  // Laptop (EntradaMoldura): a capa — frase e promessas — já está ao lado,
  // então aqui ficam só os dois caminhos, num cartão claro.
  const { painel } = useEntrada()
  // Quem já tem conta não entra como desistência no funil do admin.
  const goLogin = () => { trackOnboardingEvent('login'); onGoLogin() }
  const start = () => { trackOnboardingEvent('start'); onStart() }
  if (painel) {
    return (
      <div style={styles.sideScreen}>
        <div style={styles.sideCard}>
          <p style={styles.sideTitle}>{L('desktopTitle')}</p>
          <p style={styles.sideNote}>{L('note')}</p>
          <button style={styles.primaryBtn} onClick={start}>
            <span style={styles.primaryText}>{L('startBtn')}</span>
            <span style={styles.primaryArrow}><AppIcon name="ArrowRight" size={16} strokeWidth={2.4} style={{ verticalAlign: '-3px' }} /></span>
          </button>
          <button style={styles.sideSecondaryBtn} onClick={goLogin}>{L('loginBtn')}</button>
        </div>
      </div>
    )
  }
  return (
    <div style={styles.screen}>
      <div style={styles.top}>
        <div style={styles.brandRow}>
          <BrandMark size={52} variant="plate" />
          <div>
            <BrandLogo size={19} onDark letterSpacing="-.8px" style={{ display: 'block', margin: '0 0 5px' }} />
            <p style={styles.tagline}>{L('tagline')}</p>
          </div>
        </div>

        <p style={styles.title}>{L('title')}</p>
        <p style={styles.subtitle}>{L('subtitle')}</p>

        <TodayPreview L={L} lang={lang} />

        <div style={styles.promises}>
          {['promise1', 'promise2', 'promise3'].map(k => (
            <div key={k} style={styles.promiseRow}>
              <span style={styles.promiseDot} />
              <p style={styles.promiseText}>{L(k)}</p>
            </div>
          ))}
        </div>
      </div>

      <div style={styles.footer}>
        <button style={styles.primaryBtn} onClick={start}>
          <span style={styles.primaryText}>{L('startBtn')}</span>
          <span style={styles.primaryArrow}><AppIcon name="ArrowRight" size={16} strokeWidth={2.4} style={{ verticalAlign: '-3px' }} /></span>
        </button>
        <button style={styles.secondaryBtn} onClick={goLogin}>{L('loginBtn')}</button>
        <p style={styles.note}>{L('note')}</p>
      </div>
    </div>
  )
}

// Medidas do quadro 13a.
const styles = {
  // Os botões ficam sempre à vista, presos embaixo; o resto rola por cima
  // deles em telas baixas (iPhone SE, Android pequeno).
  screen: { minHeight: '100%', height: '100%', background: 'var(--bento-ink)', display: 'flex', flexDirection: 'column', boxSizing: 'border-box', overflow: 'hidden' },
  top: { flex: 1, minHeight: 0, overflowY: 'auto', padding: 'calc(30px + env(safe-area-inset-top, 0px)) 26px 8px', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' },
  brandRow: { display: 'flex', alignItems: 'center', gap: 12, margin: '0 0 auto', paddingBottom: 22 },
  tagline: { fontFamily: 'var(--font-bento)', fontSize: 9.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(255,255,255,.4)', margin: 0 },
  title: { fontFamily: 'var(--font-bento)', fontSize: 32, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-1.6px', color: '#fff', margin: '0 0 12px', textWrap: 'pretty' },
  subtitle: { fontFamily: 'var(--font-bento)', fontSize: 15, fontWeight: 500, lineHeight: 1.55, color: 'rgba(255,255,255,.6)', margin: '0 0 20px', textWrap: 'pretty' },
  promises: { display: 'flex', flexDirection: 'column', gap: 10, margin: '0 0 6px' },
  promiseRow: { display: 'flex', alignItems: 'center', gap: 13 },
  promiseDot: { width: 8, height: 8, borderRadius: 99, background: 'var(--bento-accent)', flex: 'none' },
  promiseText: { fontFamily: 'var(--font-bento)', fontSize: 13.5, fontWeight: 600, lineHeight: 1.3, color: 'rgba(255,255,255,.82)', margin: 0 },
  footer: { flex: 'none', padding: '14px 26px calc(22px + var(--safe-bottom))', boxShadow: '0 -18px 24px -6px var(--bento-ink)', position: 'relative' },
  primaryBtn: { width: '100%', height: 56, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, margin: '0 0 10px', cursor: 'pointer', fontFamily: 'var(--font-bento)' },
  primaryText: { fontSize: 16, fontWeight: 800, lineHeight: 1, color: 'var(--bento-ink)' },
  primaryArrow: { fontSize: 15, fontWeight: 700, lineHeight: 1, color: 'var(--bento-ink)' },
  secondaryBtn: { width: '100%', height: 56, borderRadius: 18, border: 'none', background: 'rgba(255,255,255,.07)', fontFamily: 'var(--font-bento)', fontSize: 15, fontWeight: 700, lineHeight: 1, color: 'rgba(255,255,255,.85)', cursor: 'pointer' },
  // Variante ao lado da capa (laptop).
  sideScreen: { height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', padding: '24px 20px', overflowY: 'auto' },
  sideCard: { width: '100%', maxWidth: 420, borderRadius: 28, background: 'var(--bento-card)', boxSizing: 'border-box', padding: '34px 30px 30px' },
  sideTitle: { fontFamily: 'var(--font-bento)', fontSize: 27, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-1px', color: 'var(--bento-ink)', margin: '0 0 10px' },
  sideNote: { fontFamily: 'var(--font-bento)', fontSize: 14, fontWeight: 500, lineHeight: 1.55, color: 'var(--bento-t3)', margin: '0 0 26px' },
  sideSecondaryBtn: { width: '100%', height: 56, borderRadius: 18, border: 'none', background: 'var(--bento-line)', fontFamily: 'var(--font-bento)', fontSize: 15, fontWeight: 700, lineHeight: 1, color: 'var(--bento-ink)', cursor: 'pointer' },
  note: { fontFamily: 'var(--font-bento)', fontSize: 12, fontWeight: 500, lineHeight: 1.5, color: 'rgba(255,255,255,.4)', margin: '12px 0 0', textAlign: 'center' },
}
