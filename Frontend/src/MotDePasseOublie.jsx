import { useState } from 'react'
import { appelerCompte } from './apiCompte.js'
import { useLangue } from './langue.js'

/*
 * "Mot de passe oublié ?" — asks Laravel to send a reset link by email.
 * The answer is the SAME whether the email has an account or not: the page never
 * reveals who uses MediTrack.
 */
export default function MotDePasseOublie({ ouvrirConnexion }) {
  const { t } = useLangue()
  const [etat, setEtat] = useState({ enCours: false, envoye: false, message: '' })

  async function envoyer(evenement) {
    evenement.preventDefault()
    const email = new FormData(evenement.currentTarget).get('email')
    setEtat({ enCours: true, envoye: false, message: '' })

    const resultat = await appelerCompte('/forgot-password', { corps: { email } })
    setEtat({ enCours: false, envoye: resultat.ok, message: resultat.message })
  }

  return (
    <main className="inscription-page connexion-page">
      <section className="inscription-carte connexion-carte">
        <div className="inscription-introduction">
          <span className="inscription-petit-titre">{t('Mot de passe oublié')}</span>
          <h1>{t('Réinitialiser votre mot de passe')}</h1>
          <p>{t('Indiquez l’adresse e-mail de votre compte. Nous vous enverrons un lien pour choisir un nouveau mot de passe.')}</p>
        </div>

        {etat.envoye ? (
          <div className="auth-confirmation" role="status">
            <p className="mt-alerte" data-ton="succes">{t(etat.message)}</p>
            <p className="auth-astuce">{t('Pensez à vérifier vos courriers indésirables. Vous n’avez rien reçu ? Vous pouvez refaire une demande dans une minute.')}</p>
            <button type="button" className="inscription-submit" onClick={ouvrirConnexion}>
              {t('Retour à la connexion')}
            </button>
          </div>
        ) : (
          <form onSubmit={envoyer} className="inscription-champs connexion-champs">
            <p>
              <label htmlFor="email-oubli">{t('Adresse e-mail')}</label>
              <input
                id="email-oubli"
                name="email"
                type="email"
                dir="ltr"
                autoComplete="email"
                placeholder="exemple@email.com"
                required
              />
            </p>

            <button type="submit" className="inscription-submit" disabled={etat.enCours}>
              {t(etat.enCours ? 'Envoi en cours…' : 'Recevoir le lien')}
            </button>

            {etat.message && (
              <p className="mt-alerte" data-ton="danger" role="alert">{t(etat.message)}</p>
            )}
          </form>
        )}

        {!etat.envoye && (
          <div className="inscription-liens">
            <button type="button" onClick={ouvrirConnexion}>{t('Retour à la connexion')}</button>
          </div>
        )}
      </section>
    </main>
  )
}
