// EntradaMoldura.jsx — moldura das telas de antes do app (boas-vindas,
// perguntas do começo, entrar, criar conta, recuperar senha, consentimento)
// em janelas largas (dezembro de 2026, layout para laptop).
//
// No celular essas telas ocupam a tela toda e continuam assim: abaixo de
// 768px a moldura não desenha nada, só repassa a altura. No laptop, sem
// moldura, a capa escura das boas-vindas se esticava de ponta a ponta e as
// perguntas viravam faixas de 1400px. Aqui:
//   · ≥ 1000px — a capa da marca (a mesma das boas-vindas, quadro 13a: fundo
//     escuro, assinatura, a frase e as três promessas) fica fixa à esquerda,
//     como um cartão Bento, e a tela da vez aparece à direita numa coluna de
//     até 560px. A capa não muda entre uma tela e outra, então o caminho
//     boas-vindas → perguntas → cadastro vira uma coisa só.
//   · 768–999px — sem espaço para a capa: só a coluna centralizada. As telas
//     que já são uma capa (`capa`) ficam como no celular.
//
// A estrutura de elementos é sempre a mesma (só os estilos mudam), para a
// tela de dentro não ser remontada — e perder o que a pessoa já respondeu —
// quando a janela é redimensionada.
import { createContext, useContext } from 'react'
import { t } from '../i18n'
import { getAppLanguage } from '../i18n/appLanguageStore'
import { useIsDesktop, useHasEntryPanel } from '../utils/useIsDesktop'
import BrandMark from './BrandMark'
import TodayPreview from './TodayPreview'
import BrandLogo from './BrandLogo'

const EntradaContext = createContext({ painel: false })

// `painel: true` quando a capa da marca já está na tela, ao lado — a
// WelcomeScreen usa isso para não repetir a frase e as promessas.
export function useEntrada() {
  return useContext(EntradaContext)
}

export default function EntradaMoldura({ capa = false, children }) {
  const desktop = useIsDesktop()
  const painel = useHasEntryPanel()
  const lang = getAppLanguage() ?? 'pt'
  const L = k => t(`welcome.${k}`, undefined, lang)
  const coluna = painel || (desktop && !capa)
  return (
    <EntradaContext.Provider value={{ painel }}>
      <div style={painel ? s.frame : s.plain}>
        {painel ? (
          <aside style={s.panel}>
            <div style={s.brandRow}>
              <BrandMark size={58} variant="plate" />
              <div>
                <BrandLogo size={18} onDark letterSpacing="-.8px" style={{ display: 'block', margin: '0 0 5px' }} />
                <p style={s.tagline}>{L('tagline')}</p>
              </div>
            </div>
            <div>
              <p style={s.title}>{L('title')}</p>
              <p style={s.subtitle}>{L('subtitle')}</p>
              <TodayPreview L={L} lang={lang} style={{ maxWidth: 380 }} />
              <div style={s.promises}>
                {['promise1', 'promise2', 'promise3'].map(k => (
                  <div key={k} style={s.promiseRow}>
                    <span style={s.promiseDot} />
                    <p style={s.promiseText}>{L(k)}</p>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        ) : null}
        <div style={painel ? s.main : s.plain}>
          <div style={coluna ? s.col : s.plain}>{children}</div>
        </div>
      </div>
    </EntradaContext.Provider>
  )
}

const FONT = 'var(--font-bento)'
const s = {
  plain: { height: '100%' },
  frame: { height: '100%', display: 'flex', background: 'var(--bento-bg)', boxSizing: 'border-box', padding: 14, gap: 14 },
  // A capa: mesmas cores e textos do quadro 13a, em cartão de raio grande.
  panel: { flex: '0 0 44%', maxWidth: 620, minWidth: 0, borderRadius: 32, background: 'var(--bento-ink)', boxSizing: 'border-box', padding: '40px 44px 44px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 32, overflowY: 'auto' },
  brandRow: { display: 'flex', alignItems: 'center', gap: 13 },
  tagline: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(255,255,255,.4)', margin: 0 },
  title: { fontFamily: FONT, fontSize: 44, fontWeight: 800, lineHeight: 1.08, letterSpacing: '-2.1px', color: '#fff', margin: '0 0 18px', textWrap: 'balance' },
  subtitle: { fontFamily: FONT, fontSize: 15.5, fontWeight: 500, lineHeight: 1.6, color: 'rgba(255,255,255,.55)', margin: '0 0 30px', maxWidth: 440, textWrap: 'pretty' },
  promises: { display: 'flex', flexDirection: 'column', gap: 13 },
  promiseRow: { display: 'flex', alignItems: 'center', gap: 13 },
  promiseDot: { width: 8, height: 8, borderRadius: 99, background: 'var(--bento-accent)', flex: 'none' },
  promiseText: { fontFamily: FONT, fontSize: 14, fontWeight: 600, lineHeight: 1.35, color: 'rgba(255,255,255,.82)', margin: 0 },
  main: { flex: 1, minWidth: 0, height: '100%' },
  col: { height: '100%', width: '100%', maxWidth: 560, margin: '0 auto' },
}
