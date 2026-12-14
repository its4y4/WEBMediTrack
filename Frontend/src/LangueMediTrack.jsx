import { useEffect, useState } from 'react'
import { ContexteLangue, textesArabes, utiliserLangue } from './langue.js'
import './LangueMediTrack.css'

const cleLangue = 'meditrack-langue'

function lireLangue() {
  try {
    return window.localStorage.getItem(cleLangue) === 'ar' ? 'ar' : 'fr'
  } catch {
    return 'fr'
  }
}

export function FournisseurLangue({ children }) {
  const [langue, changerLangue] = useState(lireLangue)

  useEffect(() => {
    document.documentElement.lang = langue
    document.documentElement.dir = langue === 'ar' ? 'rtl' : 'ltr'

    try {
      window.localStorage.setItem(cleLangue, langue)
    } catch {
      // Le choix reste actif dans la page si le navigateur bloque le stockage.
    }
  }, [langue])

  function t(texte, valeurs) {
    if (typeof texte !== 'string') return texte

    const erreurHttp = / \((HTTP \d{3})\)\.$/.exec(texte)
    const cle = erreurHttp ? texte.slice(0, erreurHttp.index) + '.' : texte
    const traduction = langue === 'ar' && Object.hasOwn(textesArabes, cle)
      ? textesArabes[cle] + (erreurHttp ? ` (${erreurHttp[1]})` : '')
      : texte

    return valeurs
      ? traduction.replace(/\{(\w+)\}/g, (element, nom) => valeurs[nom] ?? element)
      : traduction
  }

  const locale = langue === 'ar' ? 'ar-MA-u-ca-gregory' : 'fr-FR'

  return (
    <ContexteLangue.Provider value={{ langue, changerLangue, locale, t }}>
      {children}
    </ContexteLangue.Provider>
  )
}

export function SelecteurLangue({ id, valeur, surChangement }) {
  const { langue, changerLangue, t } = utiliserLangue()

  return (
    <select
      id={id}
      className="meditrack-selecteur-langue"
      aria-label={t('Langue de l’interface')}
      value={valeur ?? langue}
      onChange={(event) => (surChangement ?? changerLangue)(event.target.value)}
    >
      <option value="fr" lang="fr">Français</option>
      <option value="ar" lang="ar" dir="rtl">العربية</option>
    </select>
  )
}
