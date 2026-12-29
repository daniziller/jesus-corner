// O motivo de um estudo não ter sido montado, em palavras: a mesma lista
// para criar, refazer, trocar um dia e montar por um tema.
import { t } from '../i18n'

const KEYS = {
  ai_budget_reached: 'aiChat.budgetReached',
  subscription_required: 'createStudy.errorSubscription',
  plan_limit_reached: 'createStudy.errorLimit',
  no_valid_passages: 'createStudy.errorNoPassages',
  study_still_building: 'createStudy.errorStillBuilding',
  network_error: 'createStudy.errorOffline',
}

export function studyErrorKey(err) {
  return KEYS[err?.message] ?? 'createStudy.errorGeneric'
}

export function studyErrorText(err, lang) {
  return t(studyErrorKey(err), undefined, lang)
}
