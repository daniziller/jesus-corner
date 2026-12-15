// Lê a resposta de /api/admin/check: qual painel a conta tem.
// O papel vem do servidor; uma resposta sem `role` só vale como admin se
// disser isAdmin: true com todas as letras.
export function roleFromCheck(body) {
  if (body?.role === 'admin' || body?.role === 'campaigns') return body.role
  return body?.isAdmin === true && body?.role === undefined ? 'admin' : null
}

