// Peças iguais no Perfil do celular (ProfileSheet) e no do computador
// (ProfileScreen).
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { accountHasPassword } from '../auth/authStore'
import { getAppInfo } from '../native/appInfo'
import { findBibleVersion } from '../data/bibleVersions'
import { getSelectedVersionId } from '../bible-text/bibleVersionSelection'

const FONT = 'var(--font-bento)'

// A versão da Bíblia em uso, para a linha "Versão da Bíblia".
export function bibleVersionName(lang) {
  return findBibleVersion(getSelectedVersionId(lang))?.label ?? ''
}

// O rodapé do Perfil: com o número da versão no app de iPhone, lido do
// próprio app; nos outros lugares, só o nome (o site não tem versão).
export function useAppVersionLabel(lang) {
  const [info, setInfo] = useState(null)
  useEffect(() => {
    let alive = true
    getAppInfo().then(value => { if (alive) setInfo(value) })
    return () => { alive = false }
  }, [])
  if (!info) return t('profile.appName', undefined, lang)
  return t(info.build ? 'profile.versionBuildLabel' : 'profile.versionLabel', info, lang)
}

// A conta entra com e-mail e senha? Só ela tem senha para trocar.
export function useHasPassword() {
  const [has, setHas] = useState(false)
  useEffect(() => {
    let alive = true
    accountHasPassword().then(value => { if (alive) setHas(value) }).catch(() => {})
    return () => { alive = false }
  }, [])
  return has
}

// O andamento de "Baixar meus dados" (privacy/useDataExport.js).
export function ExportStatus({ state, onSave, lang }) {
  const L = k => t(`profile.${k}`, undefined, lang)
  if (state === 'loading') return <p style={s.hint} role="status">{L('exportDataLoading')}</p>
  if (state === 'error') return <p style={s.error} role="alert">{L('exportDataError')}</p>
  if (state === 'saved') return <p style={s.hint} role="status">{L('exportDataSaved')}</p>
  if (state !== 'ready' && state !== 'saveError') return null
  return (
    <div style={s.ready}>
      <p style={s.readyText} role="status">{state === 'saveError' ? t('saveFile.failed', undefined, lang) : L('exportDataReady')}</p>
      <button type="button" style={s.saveBtn} onClick={onSave}>{L('exportDataSave')}</button>
    </div>
  )
}

const s = {
  hint: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, color: 'var(--bento-t3)', textAlign: 'center', margin: 0 },
  error: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, color: 'var(--bento-accent)', textAlign: 'center', margin: 0 },
  ready: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderRadius: 20, background: 'var(--bento-card)', padding: '12px 12px 12px 18px' },
  readyText: { fontFamily: FONT, fontSize: 13.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-ink)', margin: 0 },
  saveBtn: { flex: 'none', minHeight: 44, border: 'none', borderRadius: 14, background: 'var(--bento-accent)', padding: '0 16px', cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, fontWeight: 800, color: 'var(--bento-ink)' },
}
