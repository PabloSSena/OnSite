import { setLanguage, useI18n, type Language } from './i18n'
import { useId } from 'react'

export default function LanguagePicker() {
  const { language, t } = useI18n()
  const id = useId()
  return <div className="language-picker"><label htmlFor={id}>{t('Language')}</label>
    <select id={id} value={language} onChange={event => setLanguage(event.target.value as Language)}>
      <option value="en" lang="en">English</option>
      <option value="pt-BR" lang="pt-BR">Português (Brasil)</option>
    </select>
  </div>
}
