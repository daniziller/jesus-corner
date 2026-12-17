---
name: texto-novo
description: Põe ou muda texto de interface no Jesus' Corner nos dois idiomas (pt e en) do jeito do projeto — chave em src/i18n/translations.js, lida com t() ou tr(), nunca texto solto no JSX. Use sempre que a tarefa criar ou alterar qualquer coisa que a pessoa lê na tela — botão, título, aviso, mensagem de erro, rótulo, aria-label, e-mail, notificação — mesmo que o pedido só fale em português ("trocar o texto do botão", "escrever um aviso quando…").
---

# Texto de interface (pt e en)

O app tem duas línguas e a pessoa escolhe a dela. Texto escrito direto num
componente aparece em português para quem usa em inglês — então todo texto de tela
passa pelo dicionário.

## Onde e como

- Dicionário: `src/i18n/translations.js`, objeto `STRINGS` com `pt` e `en`, organizado
  por área (`billing`, `onb`, `pedidos`, `trilhaTx`…). Procure a área certa
  (`grep -n "nomeDaArea: {" src/i18n/translations.js`) e ponha a chave **nos dois
  idiomas, no mesmo lugar**. Hoje toda chave de `pt` existe em `en`; mantenha.
- **Em componente React**: `import { t } from '../i18n'` e `t('area.chave', { n: 3 })`.
  O `t()` lê o idioma de quem está logada na hora — não passe `lang` por prop.
- **Em regra pura** (`*Math.js`, testada em Node): `tr(lang, 'area.chave', vars)` de
  `src/i18n/tr.js`, com o `lang` vindo por parâmetro.
- Variáveis: `{nome}` no texto e `{ nome: 'Ana' }` na chamada.
- Plural: chaves `xOne` / `xMany` e `trN(lang, 'area.x', n)` (ou o mesmo padrão com `t`).
- Conteúdo bíblico (livros, sessões, conquistas, estudos) não vai aqui: tem arquivos
  bilíngues próprios em `src/data/`.

## Como escrever

- **Português** como o resto do app: direto, caloroso, sem jargão ("Você orou 3 dias
  esta semana", não "3 registros de oração"). Use "você".
- **Inglês escrito, não traduzido ao pé da letra**: frase natural em inglês com o mesmo
  sentido ("Sua rotina com Deus cabe no dia" → "Time with God that fits your day").
  Números, datas e horas no formato de cada língua.
- Não prometa o que o plano não dá: o que é grátis e o que é Premium está em
  `src/billing/planFeatures.js`; textos de venda têm de bater com ele (há testes que
  conferem, ex. `scripts/test-assinatura.mjs`). Não chame recursos de "IA" na tela.
- Na loja do iPhone não se fala de outra loja nem de teste grátis.
- `aria-label` também é texto: mesma regra.

## Conferir

- `npm test` (vários testes leem as chaves e as telas).
- Se a área tem teste próprio (`scripts/test-<area>.mjs`), acrescente um `check` de
  que as chaves novas existem em `pt` e em `en`.
- Para ver na tela: as pré-visualizações de `dev/*.html` aceitam `&lang=en`.
