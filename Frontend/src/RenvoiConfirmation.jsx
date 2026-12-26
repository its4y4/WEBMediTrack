import { useState } from 'react'
import { useLangue } from './langue.js'
import { appelerCompte } from './apiCompte.js'

/**
 * "Send the confirmation link again" (POST /api/email/verification-notification).
 * email: known address (after sign-up, or the one typed on the login page).
 * Without an email, the person types it here (e.g. their link expired).
 * Laravel answers the same way whether the account exists or not.
 */
export default function RenvoiConfirmation({ email = '' }) {
  const { t } = useLangue()
  const [adresse, setAdresse] = useState(email)
  const [enCours, setEnCours] = useState(false)
  const [resultat, setResultat] = useState(null) // { ok, texte }

  async function renvoyer(evenement) {
    evenement.preventDefault()
    if (!adresse.trim()) {
      setResultat({ ok: false, texte: 'L’adresse e-mail est obligatoire.' })
      return
    }

    setEnCours(true)
    setResultat(null)
    const reponse = await appelerCompte('/email/verification-notification', { corps: { email: adresse.trim() } })
    setEnCours(false)
    setResultat({
      ok: reponse.ok,
      texte: reponse.ok ? 'Si un compte non confirmé existe pour cette adresse, un nouveau lien vient d’être envoyé.' : reponse.message,
    })
  }

  return (
    <form className="renvoi-confirmation" onSubmit={renvoyer} noValidate>
      {!email && (
        <p className="mt-champ">
          <label htmlFor="renvoi-email">{t('Adresse e-mail du compte')}</label>
          <input
            id="renvoi-email"
            type="email"
            dir="ltr"
            autoComplete="email"
            value={adresse}
            onChange={(evenement) => setAdresse(evenement.target.value)}
          />
        </p>
      )}
      <button type="submit" className="mt-btn mt-btn--secondaire" disabled={enCours}>
        {t(enCours ? 'Envoi en cours…' : 'Renvoyer le lien de confirmation')}
      </button>
      {resultat && (
        <p className="mt-alerte" data-ton={resultat.ok ? 'succes' : 'danger'} role="status">{t(resultat.texte)}</p>
      )}
    </form>
  )
}
