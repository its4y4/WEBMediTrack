import { useState } from 'react'
import { useLangue } from './langue.js'
import './ChampMotDePasse.css'

/*
 * Password field with a written "Afficher / Masquer" button
 * (clearer than an eye icon for people less used to computers).
 * Used by: login, forgotten password reset, password change in the profile.
 */
export default function ChampMotDePasse({
  id,
  name,
  libelle,
  autoComplete = 'current-password',
  erreur = '',
  aide = '',
  minLength,
  required = true,
}) {
  const { t } = useLangue()
  const [visible, setVisible] = useState(false)
  const idAide = aide ? `${id}-aide` : undefined
  const idErreur = erreur ? `${id}-erreur` : undefined

  return (
    <p className="champ-mot-de-passe">
      <label htmlFor={id}>{t(libelle)}</label>
      <span className="champ-mot-de-passe-ligne">
        <input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          dir="ltr"
          autoComplete={autoComplete}
          minLength={minLength}
          required={required}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={[idAide, idErreur].filter(Boolean).join(' ') || undefined}
        />
        <button
          type="button"
          className="champ-mot-de-passe-bouton"
          onClick={() => setVisible((valeur) => !valeur)}
          aria-controls={id}
          aria-pressed={visible}
        >
          {t(visible ? 'Masquer' : 'Afficher')}
        </button>
      </span>
      {aide && <small id={idAide} className="champ-aide">{t(aide)}</small>}
      {erreur && <small id={idErreur} className="champ-erreur" role="alert">{t(erreur)}</small>}
    </p>
  )
}
