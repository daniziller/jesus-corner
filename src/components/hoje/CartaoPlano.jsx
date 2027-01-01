// CartaoPlano.jsx — o cartão do dia, no Hoje e no Meu Plano do grátis. Só
// desenha: o estado, os textos e os botões vêm prontos de buildPlanCard
// (src/hoje/hojeMath.js), que parte do mesmo computeMeuPlano do Meu Plano.
// Três caras (card.tone):
//   'ink'  — o cartão preto: o que há para fazer hoje, os passos e o botão
//            laranja, com dois menores embaixo;
//   'done' — branco, com o visto: o tempo com Deus e a próxima leitura;
//   'rest' — areia: hoje é descanso, e quando a pessoa volta.
//
// As linhas dos passos não são tocáveis — ninguém pula passo por aqui. O
// resto do cartão leva à aba Meu Plano (o cabeçalho é o alvo de teclado e
// leitor de tela pra isso); cada botão chama onAction com a ação dele.
//
// O círculo muda sozinho quando o passo é concluído: ao voltar pro Hoje,
// um passo que ficou pronto desde a última vez enche em 200ms (classe
// .hoje-passo-circulo, sem animação com prefers-reduced-motion). Na
// primeira abertura nada anima.
import { useEffect, useState } from 'react'
import AppIcon from '../../icons/AppIcon'
import { dateKey } from '../../utils/dateKey'
import { t } from '../../i18n'

const FONT = 'var(--font-bento)'
// Passos já mostrados como feitos nesta sessão do app ("dia:passo").
let shownDone = null

// `challenge`: quem participa do desafio de leitura do grupo vê aqui que a
// leitura de hoje é a dele ({ title, line, action, onOpen }).
export default function CartaoPlano({ card, onOpenPlan, onAction, wide = false, challenge = null }) {
  const day = dateKey()
  const [settled, setSettled] = useState(false)
  const doneIds = (card.steps ?? []).filter(s => s.done).map(s => `${day}:${s.key}`)
  useEffect(() => {
    const id = requestAnimationFrame(() => setSettled(true))
    return () => cancelAnimationFrame(id)
  }, [])
  useEffect(() => {
    if (card.kind === 'loading') return
    shownDone = new Set([...(shownDone ?? []), ...doneIds])
  }, [card.kind, doneIds.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps

  if (card.kind === 'loading') return <div className="rb-context-skeleton" style={{ ...s.skeleton, height: wide ? 250 : 330 }} />

  const navigable = card.kind !== 'error'
  const { button, tone } = card
  const c = COLORS[tone]
  const headLabel = `${t(card.free ? 'hojeTx.freeTodayReadingAria' : 'hojeTx.todayPlanAria', { text: [tone === 'ink' ? null : card.label, card.title, card.right].filter(Boolean).join(', ') })}${navigable ? `. ${t(card.free ? 'hojeTx.freeOpenReading' : 'hojeTx.openPlan')}` : ''}`
  const Head = navigable ? 'button' : 'div'
  const act = action => e => { e.stopPropagation(); onAction?.(action) }

  const head = (
    <Head type={navigable ? 'button' : undefined} style={s.head} aria-label={navigable ? headLabel : undefined}>
      <span style={s.headLeft}>
        <span style={{ ...s.label, color: c.soft }}>{card.label}</span>
        {card.title == null
          ? <span className="rb-context-skeleton" style={s.titleSkeleton} />
          : <span style={{ ...s.title, ...(tone === 'done' ? s.titleDone : null), ...(wide ? WIDE_TITLE[tone] : null), color: c.text }}>{card.title}</span>}
      </span>
      {card.right && !wide && <span style={s.right}>{card.right}</span>}
      {tone === 'done' && !wide && <Visto size={44} icon={21} />}
    </Head>
  )
  const line = card.line && <p style={{ ...s.line, color: c.soft }}>{card.line}</p>
  const main = button && (
    <button type="button" style={{ ...s.btn, ...(button.primary ? s.primary : s[`secondary_${tone}`]) }} onClick={act(button.action)}>
      {button.label}
      {button.arrow && <AppIcon name="ArrowRight" size={18} strokeWidth={2.6} color="var(--bento-ink)" />}
    </button>
  )
  const extras = button?.extras && (
    <div style={s.extras}>
      {button.extras.map(x => (
        <button key={x.action} type="button" style={{ ...s.extra, ...(wide ? s.extraWide : null) }} onClick={act(x.action)}>
          {x.icon && <AppIcon name={x.icon} size={wide ? 15 : 16} strokeWidth={2} color="#fff" style={{ flexShrink: 0 }} />}
          <span>{x.label}</span>
        </button>
      ))}
    </div>
  )
  const steps = card.steps.length > 0 && (
    <ul style={s.list}>
      {card.steps.map((step, i) => {
        // Feito desde a última vez que o Hoje foi visto: pinta aberto e enche no quadro seguinte.
        const filled = step.done && (settled || shownDone === null || shownDone.has(`${day}:${step.key}`))
        return (
          <li key={step.key} style={{ ...s.row, ...(wide ? s.rowWide : null), borderTop: wide && i === 0 ? 'none' : '1px solid rgba(255,255,255,.12)' }}>
            <span className="sr-only">{step.aria}</span>
            <span
              className="hoje-passo-circulo" aria-hidden="true"
              style={{ ...s.circle, background: filled ? 'var(--bento-accent)' : 'transparent', boxShadow: filled ? 'inset 0 0 0 2px var(--bento-accent)' : 'inset 0 0 0 2px rgba(255,255,255,.45)' }}
            >
              <AppIcon name="Check" size={13} strokeWidth={3.2} color="var(--bento-ink)" style={{ opacity: filled ? 1 : 0 }} />
            </span>
            <span style={s.rowText} aria-hidden="true"><b style={s.rowName}>{step.name}</b> {step.detail}</span>
            <span style={s.rowRight} aria-hidden="true">{step.right}</span>
          </li>
        )
      })}
    </ul>
  )
  const challengeStrip = challenge && (
    <div style={{ ...s.challenge, background: c.strip }} data-desafio-no-plano={challenge.behind ? 'alcancar' : 'junto'}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ ...s.challengeTitle, color: c.text }}><AppIcon name="Award" size={14} strokeWidth={2.4} color={tone === 'ink' ? 'var(--bento-accent)' : c.text} style={{ flexShrink: 0, marginTop: 1 }} /><span>{challenge.title}</span></span>
        <span style={{ ...s.challengeLine, color: c.soft }}>{challenge.line}</span>
      </span>
      {challenge.onOpen && <button type="button" style={{ ...s.challengeBtn, background: c.stripBtn, color: c.text }} onClick={e => { e.stopPropagation(); challenge.onOpen() }}>{challenge.action}</button>}
    </div>
  )

  const frame = { ...s.card, ...(wide ? s.cardWide : null), background: c.bg, cursor: navigable ? 'pointer' : 'default' }
  const wrap = children => <section style={frame} onClick={navigable ? onOpenPlan : undefined} data-cartao-do-dia={card.kind}>{children}</section>

  if (tone === 'done') {
    if (wide) {
      return wrap(<>
        <div style={{ ...s.split, gridTemplateColumns: 'minmax(0, 1fr) 210px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}><Visto size={54} icon={25} />{head}</div>
          <div style={s.nextWide}>
            {card.next && <p style={s.nextSub}>{t('hojeTx.nextReadingLabel')}</p>}
            {card.next && <p style={{ ...s.nextTitle, margin: '3px 0 2px' }}>{card.next.passage}</p>}
            {card.next && <p style={{ ...s.nextSub, marginBottom: 12 }}>{card.next.sub}</p>}
            <button type="button" style={{ ...s.more, width: '100%' }} onClick={act(button.action)}>{button.label}</button>
          </div>
        </div>
        {challengeStrip && <div style={{ marginTop: 18 }}>{challengeStrip}</div>}
      </>)
    }
    return wrap(<>
      {head}
      {challengeStrip && <div style={{ marginTop: 14 }}>{challengeStrip}</div>}
      <div style={s.next}>
        {card.next && (
          <div style={{ minWidth: 0 }}>
            <p style={s.nextTitle}>{card.next.title}</p>
            <p style={{ ...s.nextSub, marginTop: 2 }}>{card.next.sub}</p>
          </div>
        )}
        <button type="button" style={{ ...s.more, ...(card.next ? null : { flex: 1 }) }} onClick={act(button.action)}>{button.label}</button>
      </div>
    </>)
  }

  if (tone === 'rest') {
    const buttons = (
      <div style={{ display: 'flex', flexDirection: wide ? 'column' : 'row', flexWrap: 'wrap', gap: 8 }}>
        <button type="button" style={s.restBtn} onClick={act(button.action)}>{button.label}</button>
        {button.extras?.map(x => <button key={x.action} type="button" style={{ ...s.restBtn, ...s.restBtnSoft }} onClick={act(x.action)}>{x.label}</button>)}
      </div>
    )
    return wrap(wide
      ? <>
          <div style={{ ...s.split, gridTemplateColumns: 'minmax(0, 1fr) 210px' }}>
            <div style={{ minWidth: 0 }}>{head}{line}</div>{buttons}
          </div>
          {challengeStrip && <div style={{ marginTop: 18 }}>{challengeStrip}</div>}
        </>
      : <>{head}{line}{challengeStrip && <div style={{ marginTop: 14 }}>{challengeStrip}</div>}<div style={{ marginTop: 16 }}>{buttons}</div></>)
  }

  if (wide) {
    // Duas metades: à esquerda o que é e os botões, à direita os passos (ou,
    // sem passos a listar, os botões).
    return wrap(<>
      <div style={{ ...s.split, gridTemplateColumns: 'minmax(0, 1.08fr) minmax(0, 1fr)', gap: 24 }}>
        <div style={{ minWidth: 0 }}>
          {head}
          {card.right && <p style={s.rightWide}>{card.right}</p>}
          {line}
          {steps && <div style={{ marginTop: 18 }}>{main}{extras}</div>}
        </div>
        <div style={{ minWidth: 0 }}>{steps || <>{main}{extras}</>}</div>
      </div>
      {challengeStrip && <div style={{ marginTop: 18 }}>{challengeStrip}</div>}
    </>)
  }
  return wrap(<>
    {head}
    {!steps && line}
    {challengeStrip && <div style={{ marginTop: 14 }}>{challengeStrip}</div>}
    {steps && <div style={{ marginTop: 16 }}>{steps}{line}</div>}
    <div style={{ marginTop: steps && !line ? 12 : 16 }}>{main}{extras}</div>
  </>)
}

// O visto laranja do dia concluído.
function Visto({ size, icon }) {
  return <span style={{ width: size, height: size, flex: 'none', borderRadius: '50%', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-hidden="true"><AppIcon name="Check" size={icon} strokeWidth={3} color="var(--bento-ink)" /></span>
}

const COLORS = {
  ink: { bg: 'var(--bento-ink)', text: '#fff', soft: 'rgba(255,255,255,.76)', strip: 'rgba(255,255,255,.1)', stripBtn: 'rgba(255,255,255,.12)' },
  done: { bg: 'var(--bento-card)', text: 'var(--bento-ink)', soft: 'var(--bento-t2)', strip: 'var(--bento-bg)', stripBtn: 'var(--bento-card)' },
  rest: { bg: 'var(--bento-sand)', text: 'var(--bento-sand-ink-strong)', soft: 'var(--bento-sand-ink)', strip: 'rgba(58,42,24,.1)', stripBtn: 'var(--bento-card)' },
}
const WIDE_TITLE = { ink: { fontSize: 30, letterSpacing: '-1px' }, done: { fontSize: 23 }, rest: { fontSize: 30, letterSpacing: '-1px' } }

const s = {
  skeleton: { borderRadius: 26, background: 'var(--bento-line)', flexShrink: 0 },
  card: { flexShrink: 0, borderRadius: 26, padding: 20, boxSizing: 'border-box' },
  cardWide: { padding: '22px 24px' },
  split: { display: 'grid', gap: 28, alignItems: 'center' },
  head: { flex: 1, minWidth: 0, width: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, border: 'none', background: 'none', padding: 0, textAlign: 'left', cursor: 'inherit', fontFamily: FONT },
  headLeft: { flex: 1, minWidth: 0, display: 'block' },
  label: { display: 'block', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1.3 },
  title: { display: 'block', fontFamily: FONT, fontSize: 25, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-.8px', marginTop: 3, overflowWrap: 'anywhere' },
  titleDone: { fontSize: 22, letterSpacing: '-.7px', lineHeight: 1.2 },
  titleSkeleton: { display: 'block', width: '70%', height: 22, borderRadius: 9, background: 'var(--bento-line)', margin: '8px 0 2px' },
  line: { fontFamily: FONT, fontSize: 13.5, fontWeight: 600, lineHeight: 1.45, margin: '10px 0 0' },
  right: { flexShrink: 0, fontFamily: FONT, fontSize: 15, fontWeight: 800, lineHeight: 1.35, color: '#fff' },
  rightWide: { fontFamily: FONT, fontSize: 14, fontWeight: 700, lineHeight: 1.3, color: 'rgba(255,255,255,.76)', margin: '6px 0 0' },
  challenge: { display: 'flex', alignItems: 'center', gap: 10, borderRadius: 16, padding: '10px 10px 10px 14px', cursor: 'default' },
  challengeTitle: { display: 'flex', gap: 6, fontFamily: FONT, fontSize: 13, fontWeight: 800, lineHeight: 1.3 },
  challengeLine: { display: 'block', fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, marginTop: 3 },
  challengeBtn: { flexShrink: 0, height: 44, padding: '0 13px', borderRadius: 13, border: 'none', fontFamily: FONT, fontSize: 12.5, fontWeight: 800, cursor: 'pointer' },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: { display: 'flex', alignItems: 'center', gap: 12, minHeight: 46 },
  rowWide: { minHeight: 62 },
  circle: { width: 22, height: 22, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' },
  rowText: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 15, fontWeight: 500, lineHeight: 1.3, color: 'rgba(255,255,255,.76)', padding: '8px 0' },
  rowName: { fontWeight: 800, color: '#fff' },
  rowRight: { flexShrink: 0, fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,.76)' },
  btn: { width: '100%', minHeight: 56, borderRadius: 18, border: 'none', padding: '0 14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, fontFamily: FONT, fontSize: 16, fontWeight: 800, cursor: 'pointer' },
  primary: { background: 'var(--bento-accent)', color: 'var(--bento-ink)' },
  secondary_ink: { background: 'rgba(255,255,255,.12)', color: '#fff' },
  extras: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  extra: { flex: '1 1 auto', minWidth: 'fit-content', minHeight: 46, borderRadius: 15, border: 'none', background: '#2E2A26', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '0 8px', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: '#fff', cursor: 'pointer', whiteSpace: 'nowrap' },
  extraWide: { fontSize: 13, gap: 6, padding: '0 6px' },
  next: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--bento-line)' },
  nextWide: { borderLeft: '1px solid var(--bento-line)', paddingLeft: 24 },
  nextTitle: { fontFamily: FONT, fontSize: 15, fontWeight: 800, lineHeight: 1.3, color: 'var(--bento-ink)', margin: 0 },
  nextSub: { fontFamily: FONT, fontSize: 13, fontWeight: 600, lineHeight: 1.35, color: 'var(--bento-t2)', margin: 0 },
  more: { flexShrink: 0, height: 44, padding: '0 16px', borderRadius: 14, border: 'none', background: 'var(--bento-bg)', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
  restBtn: { flex: '1 1 auto', minHeight: 50, padding: '0 14px', borderRadius: 16, border: 'none', background: 'var(--bento-card)', fontFamily: FONT, fontSize: 14, fontWeight: 800, color: 'var(--bento-sand-ink-strong)', cursor: 'pointer', whiteSpace: 'nowrap' },
  restBtnSoft: { background: 'rgba(58,42,24,.1)', fontSize: 13.5 },
}
