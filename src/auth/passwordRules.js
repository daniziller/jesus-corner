// Regras da senha da conta — puras (scripts/test-senha.mjs). As mesmas do
// Supabase: pelo menos 8 caracteres, com maiúscula, minúscula, número e
// caractere especial. Cada regra vira uma linha da lista que aparece
// embaixo do campo enquanto a pessoa digita (AccountPasswordField).
export const PASSWORD_RULES = ['length', 'upper', 'lower', 'number', 'special']

export function passwordRequirements(password) {
  const p = password ?? ''
  return {
    length: p.length >= 8,
    upper: /[A-Z]/.test(p),
    lower: /[a-z]/.test(p),
    number: /\d/.test(p),
    special: /[^A-Za-z0-9]/.test(p),
  }
}

export function isValidPassword(password) {
  return Object.values(passwordRequirements(password)).every(Boolean)
}
