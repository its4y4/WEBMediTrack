import { useState } from 'react'
import { utiliserLangue } from './langue.js'

const messagesValidation = {
  name: 'Saisissez votre nom complet.',
  email: 'Vérifiez votre adresse e-mail ou utilisez une adresse encore disponible.',
  password: 'Vérifiez votre mot de passe et sa confirmation. Le mot de passe doit contenir au moins 8 caractères.',
  role: 'Le serveur a refusé le profil patient.',
}

export default function Inscription({ retournerAccueil, ouvrirConnexion, inscriptionReussie }) {
  const { langue, t } = utiliserLangue()
  const [enCours, setEnCours] = useState(false)
  const [messages, setMessages] = useState([])

  async function inscrire(evenement) {
    evenement.preventDefault()
    if (enCours) return

    const champs = new FormData(evenement.currentTarget)
    const password = champs.get('password')
    const confirmation = champs.get('password_confirmation')

    if (password !== confirmation) {
      setMessages(['Les deux mots de passe doivent être identiques.'])
      return
    }

    setEnCours(true)
    setMessages([])

    try {
      const reponse = await fetch('http://127.0.0.1:8000/api/register', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: champs.get('name').trim(),
          email: champs.get('email').trim(),
          password,
          password_confirmation: confirmation,
          role: 'patient',
          language: langue,
        }),
      })

      const resultat = await reponse.json().catch(() => null)

      if (reponse.status === 422) {
        const messages = Object.keys(resultat?.errors ?? {})
          .map((champ) => messagesValidation[champ])
          .filter(Boolean)

        setMessages(messages.length > 0 ? messages : ['Vérifiez les informations saisies.'])
        return
      }

      if (reponse.status === 429) {
        setMessages(['Trop de tentatives. Attendez un moment avant de réessayer.'])
        return
      }

      if (!reponse.ok) {
        setMessages([`Inscription impossible (HTTP ${reponse.status}).`])
        return
      }

      if (!resultat?.token || !resultat?.user?.name) {
        setMessages(['La connexion automatique a échoué. Essayez de vous connecter avec le compte créé.'])
        return
      }

      inscriptionReussie({
        token: resultat.token,
        utilisateur: resultat.user,
      })
    } catch {
      setMessages(['Impossible de joindre Laravel. Vérifiez que le serveur est démarré.'])
    } finally {
      setEnCours(false)
    }
  }

  return (
    <main className="accueil">
      <h1>{t('Créer un compte patient')}</h1>

      <form onSubmit={inscrire}>
        <p>
          <label htmlFor="inscription-nom">{t('Nom complet')}</label>
          <input
            id="inscription-nom"
            name="name"
            type="text"
            dir="auto"
            autoComplete="name"
            maxLength={255}
            required
          />
        </p>

        <p>
          <label htmlFor="inscription-email">{t('Adresse e-mail')}</label>
          <input
            id="inscription-email"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            maxLength={255}
            required
          />
        </p>

        <p>
          <label htmlFor="inscription-mdp">
            {t('Mot de passe (8 caractères minimum)')}
          </label>
          <input
            id="inscription-mdp"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </p>

        <p>
          <label htmlFor="inscription-confirmation">
            {t('Confirmer le mot de passe')}
          </label>
          <input
            id="inscription-confirmation"
            name="password_confirmation"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </p>

        <button type="submit" disabled={enCours}>
          {t(enCours ? 'Création en cours…' : 'Créer mon compte')}
        </button>
      </form>

      <p role="status">{messages.map((message) => t(message)).join(' ')}</p>

      <div className="public-actions">
        <button
          className="public-bouton"
          type="button"
          onClick={ouvrirConnexion}
          disabled={enCours}
        >
          {t('J’ai déjà un compte')}
        </button>
        <button
          className="public-bouton"
          type="button"
          onClick={retournerAccueil}
          disabled={enCours}
        >
          {t('Retour à l’accueil')}
        </button>
      </div>
    </main>
  )
}
