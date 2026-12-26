
import { useState } from 'react'
import ChampMotDePasse from './ChampMotDePasse.jsx'
import RenvoiConfirmation from './RenvoiConfirmation.jsx'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'

export default function Connexion({
  retournerAccueil,
  connexionReussie,
  ouvrirMotDePasseOublie,
  messageInitial = '',
  tonInitial = 'succes',
  renvoiInitial = false,
}) {
  const { t } = useLangue()
  // messageInitial: e.g. after a password reset or a click on the confirmation link
  // tonInitial: 'succes' or 'attention' (expired link…); renvoiInitial: offer "send the link again"
  const [message, setMessage] = useState('')
  const [information, setInformation] = useState(messageInitial)
  const [enCours, setEnCours] = useState(false)
  // Email typed by someone whose account is not confirmed yet (Laravel answered "email_non_verifie")
  const [nonConfirme, setNonConfirme] = useState(null)
  const [renvoiLibre, setRenvoiLibre] = useState(renvoiInitial)

  async function connecter(evenement) {
    evenement.preventDefault()

    const champs = new FormData(evenement.currentTarget)
    const identifiants = new URLSearchParams(champs)

    setMessage('')
    setInformation('')
    setNonConfirme(null)
    setRenvoiLibre(false)
    setEnCours(true)

    try {
      const reponse = await fetch(`${urlApi}/login`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: identifiants,
      })

      if (reponse.status === 401 || reponse.status === 422) {
        setMessage('Vérifie ton adresse e-mail et ton mot de passe.')
        return
      }

      if (reponse.status === 403) {
        const refus = await reponse.json().catch(() => null)
        if (refus?.code === 'email_non_verifie') setNonConfirme(champs.get('email'))
        setMessage(refus?.message ?? 'Accès refusé.')
        return
      }

      if (reponse.status === 429) {
        setMessage('Trop de tentatives. Patientez une minute puis réessayez.')
        return
      }

      if (!reponse.ok) {
        setMessage(`Connexion impossible (HTTP ${reponse.status}).`)
        return
      }

      const resultat = await reponse.json()
      const { token, user, ...profil } = resultat ?? {}

      if (typeof token !== 'string' || token.trim() === '') {
        setMessage('Jeton de connexion manquant dans la réponse de Laravel.')
        return
      }

      connexionReussie({
        token,
        utilisateur: user ?? profil,
      })
    } catch {
      setMessage('Impossible de contacter Laravel. Vérifie le terminal du backend.')
    } finally {
      setEnCours(false)
    }
  }

  return (
    <main className="inscription-page connexion-page">
      <section className="inscription-carte connexion-carte">

        <div className="inscription-introduction">
          <span className="inscription-petit-titre">
            MediTrack
          </span>

          <h1>{t('Connexion à MediTrack')}</h1>

          <p>
            {t('Connectez-vous pour accéder à votre espace personnel.')}
          </p>
        </div>

        <form onSubmit={connecter} className="inscription-champs connexion-champs">

          <p>
            <label htmlFor="email">
              {t('Adresse e-mail')}
            </label>

            <input
              id="email"
              name="email"
              type="email"
              dir="ltr"
              autoComplete="username"
              placeholder="exemple@email.com"
              required
            />
          </p>

          <ChampMotDePasse id="mot-de-passe" name="password" libelle="Mot de passe" autoComplete="current-password" />

          {ouvrirMotDePasseOublie && (
            <button type="button" className="auth-lien-oubli" onClick={ouvrirMotDePasseOublie}>
              {t('Mot de passe oublié ?')}
            </button>
          )}

          <button
            type="submit"
            className="inscription-submit"
            disabled={enCours}
          >
            {t(enCours ? 'Connexion en cours…' : 'Se connecter')}
          </button>

        </form>

        {information && <p className="mt-alerte" data-ton={tonInitial} role="status">{t(information)}</p>}
        <p className="inscription-messages" role="status" aria-live="polite">
          {t(message)}
        </p>

        {/* Not confirmed yet, or the emailed link expired: get a new one without leaving the page */}
        {(nonConfirme || renvoiLibre) && <RenvoiConfirmation key={nonConfirme ?? 'libre'} email={nonConfirme ?? ''} />}

        <div className="inscription-liens">
          <button type="button" onClick={retournerAccueil}>
            {t('Retour à l’accueil')}
          </button>
        </div>

      </section>
    </main>
  )
}
