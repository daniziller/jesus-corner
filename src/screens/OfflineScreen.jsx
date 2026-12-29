// Tela de quando o app instalado abre sem conseguir falar com o servidor
// (sem internet, ou o Supabase fora do ar) e há uma conta salva neste
// aparelho. Antes caía na tela de entrar, o que parecia um logout — e entrar
// também não funciona sem rede. "Tentar de novo" recarrega o app (o service
// worker serve a página mesmo offline); voltar a internet faz o mesmo
// sozinho.
//
// "Ler a Bíblia sem internet" abre os textos guardados no aparelho
// (OfflineBible.jsx), sem marcar progresso. Com a pessoa lendo, a volta da
// internet não recarrega nada: aparece um aviso, e ela abre o app quando
// quiser.
import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { getAppLanguage } from '../i18n/appLanguageStore'
import BrandMark from '../components/BrandMark'
import { AccountPrimaryButton, FONT, ui } from './accountUi'
import OfflineBible from './OfflineBible'

export default function OfflineScreen({ onRetry }) {
  const lang = getAppLanguage() ?? 'pt'
  const L = k => t(`offline.${k}`, undefined, lang)
  const [retrying, setRetrying] = useState(false)
  const [reading, setReading] = useState(false)
  const [backOnline, setBackOnline] = useState(false)
  const readingRef = useRef(false)
  readingRef.current = reading
  const onRetryRef = useRef(onRetry)
  onRetryRef.current = onRetry

  useEffect(() => {
    const onOnline = () => { if (readingRef.current) setBackOnline(true); else onRetryRef.current() }
    const onOffline = () => setBackOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  if (reading) {
    return (
      <div style={styles.reading}>
        {backOnline && (
          <div style={styles.online} role="status">
            <p style={styles.onlineText}>{L('backOnline')}</p>
            <button type="button" style={styles.onlineBtn} onClick={onRetry}>{L('openApp')}</button>
          </div>
        )}
        <div style={{ flex: 1, minHeight: 0 }}>
          <OfflineBible lang={lang} onBack={() => { if (backOnline) onRetry(); else setReading(false) }} />
        </div>
      </div>
    )
  }

  return (
    <div style={ui.screen}>
      <div style={styles.wrap}>
        <div style={ui.col}>
          <BrandMark size={44} />
          <p style={styles.title} role="status">{L('title')}</p>
          <p style={styles.body}>{L('body')}</p>
          <AccountPrimaryButton
            label={retrying ? t('auth.loading', undefined, lang) : L('retry')}
            disabled={retrying}
            onClick={() => { setRetrying(true); onRetry() }}
          />
          <button type="button" style={styles.read} disabled={retrying} onClick={() => setReading(true)}>{L('readBible')}</button>
          <p style={styles.readNote}>{L('readBibleNote')}</p>
        </div>
      </div>
    </div>
  )
}

const styles = {
  wrap: { flex: 1, display: 'flex', alignItems: 'center', padding: '0 20px calc(30px + var(--safe-bottom))' },
  title: { fontFamily: FONT, fontSize: 28, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-1.2px', color: 'var(--bento-ink)', margin: '22px 0 10px' },
  body: { fontFamily: FONT, fontSize: 14.5, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t3)', margin: '0 0 26px' },
  read: { width: '100%', height: 56, marginTop: 10, borderRadius: 18, border: 'none', background: 'var(--bento-card)', cursor: 'pointer', fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)' },
  readNote: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', textAlign: 'center', margin: '12px 0 0' },
  reading: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  online: { flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, background: 'var(--bento-ink)', padding: '10px 20px' },
  onlineText: { fontFamily: FONT, fontSize: 13.5, fontWeight: 700, lineHeight: 1.3, color: '#fff', margin: 0 },
  onlineBtn: { flex: 'none', minHeight: 40, border: 'none', borderRadius: 13, background: 'var(--bento-accent)', padding: '0 16px', cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 800, color: 'var(--bento-ink)' },
}
