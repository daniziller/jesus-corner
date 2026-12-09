// Tela de quando o app instalado abre sem conseguir falar com o servidor
// (sem internet, ou o Supabase fora do ar) e há uma conta salva neste
// aparelho. Antes caía na tela de entrar, o que parecia um logout — e entrar
// também não funciona sem rede. "Tentar de novo" recarrega o app (o service
// worker serve a página mesmo offline); voltar a internet faz o mesmo
// sozinho (ver o efeito de 'online' em App.jsx).
import { useState } from 'react'
import { t } from '../i18n'
import { getAppLanguage } from '../i18n/appLanguageStore'
import BrandMark from '../components/BrandMark'
import { AccountPrimaryButton, FONT, ui } from './accountUi'

export default function OfflineScreen({ onRetry }) {
  const lang = getAppLanguage() ?? 'pt'
  const [retrying, setRetrying] = useState(false)
  return (
    <div style={ui.screen}>
      <div style={styles.wrap}>
        <div style={ui.col}>
          <BrandMark size={44} />
          <p style={styles.title} role="status">{t('offline.title', undefined, lang)}</p>
          <p style={styles.body}>{t('offline.body', undefined, lang)}</p>
          <AccountPrimaryButton
            label={retrying ? t('auth.loading', undefined, lang) : t('offline.retry', undefined, lang)}
            disabled={retrying}
            onClick={() => { setRetrying(true); onRetry() }}
          />
        </div>
      </div>
    </div>
  )
}

const styles = {
  wrap: { flex: 1, display: 'flex', alignItems: 'center', padding: '0 20px calc(30px + var(--safe-bottom))' },
  title: { fontFamily: FONT, fontSize: 28, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-1.2px', color: 'var(--bento-ink)', margin: '22px 0 10px' },
  body: { fontFamily: FONT, fontSize: 14.5, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t3)', margin: '0 0 26px' },
}
