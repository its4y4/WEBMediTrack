import { useState } from 'react'
import { utiliserLangue } from './langue.js'

export default function Connexion({ retournerAccueil, connexionReussie }) {
  const { t } = utiliserLangue()
  const [message, setMessage] = useState('')
  const [enCours, setEnCours] = useState(false)

  async function connecter(evenement) {
    evenement.preventDefault()

    const champs = new FormData(evenement.currentTarget)
    const identifiants = new URLSearchParams(champs)
    setMessage('')
    setEnCours(true)

    try {
      const reponse = await fetch('http://127.0.0.1:8000/api/login', {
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
    <main className="accueil">
      <h1>{t('Connexion à MediTrack')}</h1>

      <form onSubmit={connecter}>
        <p>
          <label htmlFor="email">{t('Adresse e-mail')}</label>
          <br />
          <input
            id="email"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="username"
            required
          />
        </p>

        <p>
          <label htmlFor="mot-de-passe">{t('Mot de passe')}</label>
          <br />
          <input
            id="mot-de-passe"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </p>

        <button type="submit" disabled={enCours}>
          {t(enCours ? 'Connexion en cours…' : 'Se connecter')}
        </button>
      </form>

      <p role="status">{t(message)}</p>

      <button type="button" onClick={retournerAccueil}>
        {t('Retour à l’accueil')}
      </button>
    </main>
  )
}
