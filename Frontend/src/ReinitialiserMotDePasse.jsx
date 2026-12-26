import { useState } from 'react'
import ChampMotDePasse from './ChampMotDePasse.jsx'
import { appelerCompte } from './apiCompte.js'
import { useLangue } from './langue.js'

/*
 * Page opened from the email link (…/?reinitialisation=TOKEN&email=…).
 * App.jsx reads the token, then removes it from the address bar.
 * Laravel checks the token (hashed in the database, 60 minutes, one use only).
 */
export default function ReinitialiserMotDePasse({ jeton, email, ouvrirConnexion, ouvrirMotDePasseOublie }) {
  const { t } = useLangue()
  const [etat, setEtat] = useState({ enCours: false, reussi: false, message: '', erreurs: {} })
  const lienIncomplet = !jeton || !email

  async function enregistrer(evenement) {
    evenement.preventDefault()
    const champs = new FormData(evenement.currentTarget)
    const password = champs.get('password')
    const confirmation = champs.get('password_confirmation')

    if (password !== confirmation) {
      setEtat({ enCours: false, reussi: false, message: '', erreurs: { password_confirmation: ['Les deux mots de passe ne sont pas identiques.'] } })
      return
    }

    setEtat({ enCours: true, reussi: false, message: '', erreurs: {} })
    const resultat = await appelerCompte('/reset-password', {
      corps: { token: jeton, email, password, password_confirmation: confirmation },
    })
    setEtat({ enCours: false, reussi: resultat.ok, message: resultat.message, erreurs: resultat.erreurs })
  }

  const lienInvalide = Boolean(etat.erreurs.token) || lienIncomplet

  return (
    <main className="inscription-page connexion-page">
      <section className="inscription-carte connexion-carte">
        <div className="inscription-introduction">
          <span className="inscription-petit-titre">{t('Nouveau mot de passe')}</span>
          <h1>{t('Choisissez un nouveau mot de passe')}</h1>
          {email && <p>{t('Compte :')} <bdi dir="ltr">{email}</bdi></p>}
        </div>

        {etat.reussi ? (
          <div className="auth-confirmation" role="status">
            <p className="mt-alerte" data-ton="succes">{t(etat.message)}</p>
            <button type="button" className="inscription-submit" onClick={ouvrirConnexion}>
              {t('Se connecter')}
            </button>
          </div>
        ) : lienInvalide ? (
          <div className="auth-confirmation" role="alert">
            <p className="mt-alerte" data-ton="danger">
              {t('Ce lien de réinitialisation est invalide ou a expiré.')}
            </p>
            <p className="auth-astuce">{t('Les liens sont valables 60 minutes et ne servent qu’une fois. Demandez-en un nouveau.')}</p>
            <button type="button" className="inscription-submit" onClick={ouvrirMotDePasseOublie}>
              {t('Demander un nouveau lien')}
            </button>
          </div>
        ) : (
          <form onSubmit={enregistrer} className="inscription-champs connexion-champs">
            <ChampMotDePasse
              id="nouveau-mot-de-passe"
              name="password"
              libelle="Nouveau mot de passe"
              autoComplete="new-password"
              minLength={8}
              aide="Au moins 8 caractères."
              erreur={etat.erreurs.password?.[0]}
            />
            <ChampMotDePasse
              id="confirmation-mot-de-passe"
              name="password_confirmation"
              libelle="Confirmer le nouveau mot de passe"
              autoComplete="new-password"
              minLength={8}
              erreur={etat.erreurs.password_confirmation?.[0]}
            />

            <button type="submit" className="inscription-submit" disabled={etat.enCours}>
              {t(etat.enCours ? 'Enregistrement…' : 'Enregistrer le mot de passe')}
            </button>

            {etat.message && !etat.erreurs.password && (
              <p className="mt-alerte" data-ton="danger" role="alert">{t(etat.message)}</p>
            )}
          </form>
        )}

        {!etat.reussi && (
          <div className="inscription-liens">
            <button type="button" onClick={ouvrirConnexion}>{t('Retour à la connexion')}</button>
          </div>
        )}
      </section>
    </main>
  )
}
