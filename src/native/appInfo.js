// O que só o app de iPhone sabe dizer (ios/App/App/AppInfoPlugin.swift): a
// versão instalada e o link que abriu o app. No navegador e no Android nada
// disto existe, e cada função devolve "nada" sem erro.
import { Capacitor, registerPlugin } from '@capacitor/core'

const AppInfoPlugin = registerPlugin('AppInfoPlugin')
const isIosApp = () => Capacitor.getPlatform() === 'ios'

// { version: '1.2', build: '13' } no app de iPhone; null nos outros lugares
// (e num build antigo, que ainda não tem o plugin).
export async function getAppInfo() {
  if (!isIosApp()) return null
  try {
    const { version, build } = await AppInfoPlugin.getInfo()
    return version ? { version, build: build || null } : null
  } catch (err) {
    console.error('[appInfo] não deu para ler a versão do app:', err)
    return null
  }
}

// Avisa a cada link que abrir o app — inclusive o que o abriu, que fica
// guardado até alguém ouvir. Devolve a função que para de ouvir.
export function onAppLink(handler) {
  if (!isIosApp()) return () => {}
  const listener = AppInfoPlugin.addListener('linkOpened', event => { if (event?.url) handler(event.url) })
  Promise.resolve(listener).catch(err => console.error('[appInfo] não deu para ouvir os links do app:', err))
  return () => { Promise.resolve(listener).then(l => l?.remove?.()).catch(() => {}) }
}
