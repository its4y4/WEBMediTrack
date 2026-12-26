
import { useState } from 'react'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'
import RenvoiConfirmation from './RenvoiConfirmation.jsx'

const messagesValidation = {
  name: 'Saisissez votre nom complet.',
  email: 'Vérifiez votre adresse e-mail ou utilisez une adresse encore disponible.',
  password: 'Vérifiez votre mot de passe et sa confirmation. Le mot de passe doit contenir au moins 8 caractères.',
  role: 'Choisissez un type de compte valide.',
}

export default function Inscription({
  retournerAccueil,
  ouvrirConnexion,
}) {
  const { langue, t } = useLangue()
  const [enCours, setEnCours] = useState(false)
  const [messages, setMessages] = useState([])
  // Account created: { email, envoye } → "check your mailbox" screen (no automatic login any more)
  const [compteCree, setCompteCree] = useState(null)
  const [role, setRole] = useState('patient')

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
      const reponse = await fetch(`${urlApi}/register`, {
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
          role,
          language: langue,
        }),
      })

      const resultat = await reponse.json().catch(() => null)

      if (reponse.status === 422) {
        const erreurs = Object.keys(resultat?.errors ?? {})
          .map((champ) => messagesValidation[champ])
          .filter(Boolean)

        setMessages(
          erreurs.length > 0
            ? erreurs
            : ['Vérifiez les informations saisies.']
        )
        return
      }

      if (reponse.status === 429) {
        setMessages([
          'Trop de tentatives. Attendez un moment avant de réessayer.',
        ])
        return
      }

      if (!reponse.ok) {
        setMessages([`Inscription impossible (HTTP ${reponse.status}).`])
        return
      }

      // The account must confirm its email before it can log in
      setCompteCree({
        email: resultat?.email ?? champs.get('email').trim(),
        envoye: resultat?.email_sent !== false,
      })
      window.scrollTo(0, 0)
    } catch {
      setMessages([
        'Impossible de joindre Laravel. Vérifiez que le serveur est démarré.',
      ])
    } finally {
      setEnCours(false)
    }
  }

  if (compteCree) {
    return (
      <main className="accueil inscription-page">
        <section className="inscription-carte verification-carte" aria-labelledby="verification-titre">
          <div className="verification-icone" aria-hidden="true">✉</div>
          <h1 id="verification-titre">{t(compteCree.envoye ? 'Vérifiez votre boîte mail' : 'Votre compte est créé')}</h1>

          {compteCree.envoye ? (
            <>
              <p>
                {t('Nous avons envoyé un lien de confirmation à')}{' '}
                <strong><bdi dir="ltr">{compteCree.email}</bdi></strong>.
              </p>
              <p>{t('Cliquez sur ce lien pour activer votre compte, puis connectez-vous. Le lien est valable 24 heures.')}</p>
              <p className="verification-astuce">
                {t('Rien reçu après quelques minutes ? Regardez dans le dossier « Spam » ou « Promotions », ou demandez un nouveau lien.')}
              </p>
            </>
          ) : (
            <p className="mt-alerte" data-ton="attention" role="alert">
              {t('L’e-mail de confirmation n’a pas pu être envoyé. Demandez un nouveau lien ci-dessous.')}
            </p>
          )}

          <RenvoiConfirmation email={compteCree.email} />

          <div className="verification-actions">
            <button type="button" className="mt-btn mt-btn--primaire" onClick={ouvrirConnexion}>
              {t('Aller à la connexion')}
            </button>
            <button type="button" className="mt-btn mt-btn--discret" onClick={retournerAccueil}>
              {t('Retour à l’accueil')}
            </button>
          </div>
        </section>
      </main>
    )
  }

  return (
    <main className="accueil inscription-page">
      <section className="inscription-carte">
        <div className="inscription-introduction">
          <span className="inscription-petit-titre">
            {t('Bienvenue sur MediTrack')}
          </span>

          <h1>{t('Créer mon compte')}</h1>

          <p>
            {t('Choisissez votre profil pour commencer à utiliser MediTrack.')}
          </p>
        </div>

        <form onSubmit={inscrire}>
          <fieldset className="choix-role">
            <legend>{t('Je souhaite créer un compte en tant que :')}</legend>

            <div className="choix-role-cartes">
              <label
                className={`choix-role-carte ${role === 'patient' ? 'selectionne' : ''}`}
              >
                <input
                  type="radio"
                  name="role"
                  value="patient"
                  checked={role === 'patient'}
                  onChange={() => setRole('patient')}
                />

                <span className="choix-role-icone">♡</span>

                <span className="choix-role-texte">
                  <strong>{t('Patient')}</strong>
                  <small>
                    {t('Gérer mes traitements, mes médicaments et mes rappels.')}
                  </small>
                </span>

                <span className="choix-role-indicateur" />
              </label>

              <label
                className={`choix-role-carte ${role === 'tutor' ? 'selectionne' : ''}`}
              >
                <input
                  type="radio"
                  name="role"
                  value="tutor"
                  checked={role === 'tutor'}
                  onChange={() => setRole('tutor')}
                />

                <span className="choix-role-icone">♧</span>

                <span className="choix-role-texte">
                  <strong>{t('Tuteur')}</strong>
                  <small>
                    {t('Accompagner un patient avec son autorisation.')}
                  </small>
                </span>

                <span className="choix-role-indicateur" />
              </label>
            </div>
          </fieldset>

          <div className="inscription-champs">
            <p>
              <label htmlFor="inscription-nom">
                {t('Nom complet')}
              </label>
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
              <label htmlFor="inscription-email">
                {t('Adresse e-mail')}
              </label>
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
          </div>

          <p className="inscription-information">
            {t('Le profil Superviseur nécessite une autorisation et ne peut pas être créé directement ici.')}
          </p>

          <button
            className="inscription-submit"
            type="submit"
            disabled={enCours}
          >
            {t(enCours ? 'Création en cours…' : 'Créer mon compte')}
          </button>
        </form>

        <p className="inscription-messages" role="status">
          {messages.map((message) => t(message)).join(' ')}
        </p>

        <div className="inscription-liens">
          <button
            type="button"
            onClick={ouvrirConnexion}
            disabled={enCours}
          >
            {t('J’ai déjà un compte')}
          </button>

          <button
            type="button"
            onClick={retournerAccueil}
            disabled={enCours}
          >
            {t('Retour à l’accueil')}
          </button>
        </div>
      </section>
    </main>
  )
}
