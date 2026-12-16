import { useEffect, useRef, useState} from 'react'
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
    && typeof textesArabes[cle] === 'string'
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

export function SelecteurLangue() {
  const { langue, changerLangue, t } = utiliserLangue()
  const [ouvert, setOuvert] = useState(false)
  const conteneurRef = useRef(null)

  const options = [
    { code: 'fr', nom: 'Français'},
    { code: 'ar', nom: 'العربية' },
  ]

  useEffect(() => {
    function fermerSiExterieur(event) {
      if (
        conteneurRef.current &&
        !conteneurRef.current.contains(event.target)
      ) {
        setOuvert(false)
      }
    }

    function fermerAvecEchap(event) {
      if (event.key === 'Escape') setOuvert(false)
    }

    document.addEventListener('pointerdown', fermerSiExterieur)
    document.addEventListener('keydown', fermerAvecEchap)

    return () => {
      document.removeEventListener('pointerdown', fermerSiExterieur)
      document.removeEventListener('keydown', fermerAvecEchap)
    }
  }, [])

  function choisirLangue(code) {
    if (code !== langue) {
      changerLangue(code)
    }
    setOuvert(false)
  }

  return (
    <div className="meditrack-langue-wrapper" ref={conteneurRef}>
      <button
        type="button"
        className="meditrack-langue-icone"
        onClick={() => setOuvert(previous => !previous)}
        aria-label={t('Choisir la langue')}
        aria-haspopup="menu"
        aria-expanded={ouvert}
        title={t('Langue')}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.4 2.5 3.5 5.5 3.5 9S14.4 18.5 12 21M12 3c-2.4 2.5-3.5 5.5-3.5 9S9.6 18.5 12 21" />
        </svg>
      </button>

      {ouvert && (
        <div className="meditrack-menu-langues" role="menu">
          <p className="meditrack-menu-langues-titre">
            {t('Choisir une langue')}
          </p>

          {options.map(option => (
            <button
              key={option.code}
              type="button"
              role="menuitemradio"
              aria-checked={langue === option.code}
              className={`meditrack-option-langue ${
                langue === option.code ? 'active' : ''
              }`}
              onClick={() => choisirLangue(option.code)}
            >

              <span className="meditrack-option-nom">
                {option.nom}
              </span>

              {langue === option.code && (
                <span aria-hidden="true">✓</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}