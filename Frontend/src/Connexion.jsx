
import { useState } from 'react'
import ChampMotDePasse from './ChampMotDePasse.jsx'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'

export default function Connexion({ retournerAccueil, connexionReussie, ouvrirMotDePasseOublie, messageInitial = '' }) {
  const { t } = useLangue()
  // messageInitial: e.g. after a password reset ("Vous pouvez maintenant vous connecter.")
  const [message, setMessage] = useState('')
  const [information, setInformation] = useState(messageInitial)
  const [enCours, setEnCours] = useState(false)

  async function connecter(evenement) {
    evenement.preventDefault()

    const champs = new FormData(evenement.currentTarget)
    const identifiants = new URLSearchParams(champs)

    setMessage('')
    setInformation('')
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

        {information && <p className="mt-alerte" data-ton="succes" role="status">{t(information)}</p>}
        <p className="inscription-messages" role="status" aria-live="polite">
          {t(message)}
        </p>

        <div className="inscription-liens">
          <button type="button" onClick={retournerAccueil}>
            {t('Retour à l’accueil')}
          </button>
        </div>

      </section>
    </main>
  )
}
