// Escapa texto antes de interpolar em HTML de email — nome/mensagem vêm de
// formulário público (anon pode inserir), então nunca vão crus pro template.
export const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
