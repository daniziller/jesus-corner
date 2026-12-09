// Sessão que caiu sozinha (saiu em outro aparelho, acesso revogado): sem
// sessão não dá pra apagar a linha no banco, mas dá pra cancelar a
// inscrição deste navegador — assim ele para de receber os lembretes e o
// resumo semanal da conta que saiu. A linha antiga some sozinha: o envio
// apaga inscrições que o serviço de push responde 404/410
// (api/send-reading-reminders.js, api/send-weekly-digest.js). Nunca lança
// e não espera mais que `timeoutMs` pelo service worker.
export async function unsubscribeThisDeviceOnly({ timeoutMs = 3000 } = {}) {
  try {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) return false
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise(resolve => setTimeout(() => resolve(null), timeoutMs)),
    ])
    const subscription = await registration?.pushManager?.getSubscription()
    if (!subscription) return false
    return await subscription.unsubscribe()
  } catch {
    return false
  }
}
