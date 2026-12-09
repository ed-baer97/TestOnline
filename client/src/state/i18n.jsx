import { createContext, useContext, useEffect, useMemo, useState } from 'react'

const STORAGE_KEY = 'lang'
const EMPTY_DICT = { KK: {}, PATTERNS: [] }
let loadedKk = null

function readLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'kk' || saved === 'ru') return saved
  } catch {
    // localStorage can be unavailable
  }
  return 'ru'
}

export function pick(lang, ru, kk) {
  const primary = lang === 'kk' ? kk : ru
  const fallback = lang === 'kk' ? ru : kk
  const text = String(primary ?? '').trim()
  return text || String(fallback ?? '').trim()
}

export function translate(lang, input, vars, dict = loadedKk || EMPTY_DICT) {
  if (input == null || input === '') return input ?? ''
  const source = String(input)
  const template = lang === 'kk' ? (dict.KK[source] ?? source) : source
  const filled = vars
    ? template.replace(/\{(\w+)\}/g, (_, key) => (vars[key] == null ? '' : String(vars[key])))
    : template
  if (lang !== 'kk' || Object.prototype.hasOwnProperty.call(dict.KK, source)) return filled
  for (const [pattern, format] of dict.PATTERNS) {
    const match = filled.match(pattern)
    if (match) return format(...match)
  }
  return filled
}

const I18nContext = createContext(null)

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(readLang)
  const [dict, setDict] = useState(() => (lang === 'kk' && loadedKk ? loadedKk : EMPTY_DICT))
  const [ready, setReady] = useState(() => lang !== 'kk' || Boolean(loadedKk))

  useEffect(() => {
    document.documentElement.lang = lang === 'kk' ? 'kk' : 'ru'
    document.title = lang === 'kk'
      ? 'Saqbol — қаржылық қауіпсіздік'
      : 'Saqbol — финансовая безопасность'
    try {
      localStorage.setItem(STORAGE_KEY, lang)
    } catch {
      // ignore
    }
    if (lang !== 'kk') {
      setReady(true)
      return undefined
    }
    if (loadedKk) {
      setDict(loadedKk)
      setReady(true)
      return undefined
    }
    let alive = true
    import('./i18n/kk.js').then((mod) => {
      loadedKk = { KK: mod.KK || {}, PATTERNS: mod.PATTERNS || [] }
      if (alive) {
        setDict(loadedKk)
        setReady(true)
      }
    }).catch(() => {
      if (alive) setReady(true)
    })
    return () => { alive = false }
  }, [lang])

  const value = useMemo(() => ({
    lang,
    setLang,
    t: (input, vars) => translate(lang, input, vars, dict),
  }), [lang, dict])

  if (!ready) return null
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const value = useContext(I18nContext)
  if (!value) throw new Error('useI18n outside provider')
  return value
}
