import { useEffect, useState } from 'react'
import BoutonDeconnexion from './BoutonDeconnexion.jsx'
import EspacePatient from './EspacePatient.jsx'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import ProfilCompte from './ProfilCompte.jsx'
import { useLangue } from './langue.js'
import { enregistrerPreferencesPatient, lirePreferencesPatient } from './preferencesPatient.js'
import './ProfilPatient.css'
import { urlApi } from './configApi.js'

function PreferencesCompte({ idPatient }) {
  const { t } = useLangue()
  const [preferences, setPreferences] = useState(() => lirePreferencesPatient(idPatient))
  const [message, setMessage] = useState('')

  function choisirPreference(event) {
    const { name, checked } = event.target
    setPreferences((courantes) => ({ ...courantes, [name]: checked }))
    setMessage('')
  }

  function enregistrer(event) {
    event.preventDefault()

    if (!enregistrerPreferencesPatient(idPatient, {
      ...lirePreferencesPatient(idPatient), // keeps modeSimplifie, set elsewhere on this page
      afficherRappels: preferences.afficherRappels,
      afficherAlertesStock: preferences.afficherAlertesStock,
    })) {
      setMessage('Impossible d’enregistrer les préférences dans ce navigateur.')
      return
    }

    setMessage('Préférences enregistrées.')
  }

  return (
    <section className="mt-carte compte-carte" aria-labelledby="profil-preferences-titre">
      <h2 id="profil-preferences-titre" className="mt-carte-titre">{t('Affichage du tableau de bord')}</h2>
      <p className="compte-explication">{t('Ces réglages sont enregistrés dans ce navigateur.')}</p>

      <form className="compte-formulaire" onSubmit={enregistrer}>
        <label className="compte-case">
          <input
            type="checkbox"
            name="afficherRappels"
            checked={preferences.afficherRappels}
            onChange={choisirPreference}
          />
          <span>{t('Afficher les rappels de prise')}</span>
        </label>
        <label className="compte-case">
          <input
            type="checkbox"
            name="afficherAlertesStock"
            checked={preferences.afficherAlertesStock}
            onChange={choisirPreference}
          />
          <span>{t('Afficher les alertes de stock')}</span>
        </label>

        <button className="mt-btn mt-btn--secondaire" type="submit">
          {t('Enregistrer les préférences')}
        </button>
        {message && <p className="mt-alerte" data-ton="succes" role="status">{t(message)}</p>}
      </form>
    </section>
  )
}

export default function ProfilPatient({ token, deconnexionReussie, ...espace }) {
  const { t } = useLangue()
  const [resultat, setResultat] = useState({ message: 'Chargement de votre profil…' })

  useEffect(() => {
    const controleur = new AbortController()

    async function chargerProfil() {
      try {
        const reponse = await fetch(`${urlApi}/me`, {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          signal: controleur.signal,
        })

        if (controleur.signal.aborted) return

        if (reponse.status === 401) {
          setResultat({
            message: 'Votre session a expiré. Reconnectez-vous pour consulter votre profil.',
            reconnexion: true,
          })
          return
        }

        if (!reponse.ok) {
          setResultat({ message: 'Impossible de charger le profil.', code: reponse.status })
          return
        }

        const donnees = await reponse.json()
        if (controleur.signal.aborted) return

        const profil = donnees?.user
        if (typeof profil?.name !== 'string' || typeof profil?.email !== 'string') {
          setResultat({ message: 'Les informations du compte n’ont pas pu être lues.' })
          return
        }

        setResultat({ profil })
      } catch {
        if (!controleur.signal.aborted) {
          setResultat({ message: 'Impossible de joindre Laravel.' })
        }
      }
    }

    chargerProfil()
    return () => controleur.abort()
  }, [token])

  const { profil, message, code, reconnexion } = resultat
  const idPatient = profil?.id ?? espace.utilisateur?.id

  function utilisateurModifie(utilisateur) {
    setResultat({ profil: utilisateur })
    espace.mettreAJourUtilisateur?.(utilisateur) // header, menus… use the new name at once
  }

  return (
    <EspacePatient
      {...espace}
      token={token}
      deconnexionReussie={deconnexionReussie}
      pageActive="profil"
    >
      <div className="profil-page-v2 mt-zone">
        <header className="profil-entete-v2">
          <h1>{t('Mon profil')}</h1>
          <p>{t('Gérez vos informations, votre mot de passe et l’affichage de MediTrack.')}</p>
        </header>

        {message && (
          <p className="mt-alerte" data-ton={reconnexion || code ? 'danger' : undefined} role="status">
            {t(message)} {code && <bdi>(HTTP {code})</bdi>}
          </p>
        )}
        {reconnexion && (
          <button className="mt-btn mt-btn--primaire" type="button" onClick={deconnexionReussie}>{t('Se reconnecter')}</button>
        )}

        {profil && (
          <div className="profil-grille-v2">
            <ProfilCompte
              token={token}
              utilisateur={profil}
              mettreAJourUtilisateur={utilisateurModifie}
              compteSupprime={espace.compteSupprime}
            />

            <div className="compte">
              <PreferencesCompte key={idPatient} idPatient={idPatient} />

              <section className="mt-carte compte-carte" aria-labelledby="profil-acces-titre">
                <h2 id="profil-acces-titre" className="mt-carte-titre">{t('Confidentialité et accès')}</h2>
                <p className="compte-explication">{t('Seules les personnes autorisées peuvent accéder à vos informations.')}</p>
                <button className="mt-btn mt-btn--secondaire" type="button" onClick={espace.ouvrirAccompagnants}>
                  <IconeMediTrack nom="patients" />
                  {t('Gérer mes accompagnants')}
                </button>
              </section>

              <section className="mt-carte compte-carte" aria-labelledby="profil-mode-titre">
                <h2 id="profil-mode-titre" className="mt-carte-titre">{t('Mode simplifié')}</h2>
                <p className="compte-explication">{t('Un affichage plus lisible, centré sur les prises du jour.')}</p>
                {espace.modeSimplifie ? (
                  <>
                    <p className="mt-alerte" data-ton="succes" role="status">
                      {t('Activé : votre accueil reste en mode simplifié, même après une reconnexion.')}
                    </p>
                    <button className="mt-btn mt-btn--secondaire" type="button" onClick={() => espace.choisirModeSimplifie(false)}>
                      {t('Revenir à l’affichage normal')}
                    </button>
                  </>
                ) : (
                  <button className="mt-btn mt-btn--primaire" type="button" onClick={() => espace.choisirModeSimplifie(true)}>
                    {t('Activer le mode simplifié')}
                  </button>
                )}
              </section>

              <div className="compte-deconnexion">
                <BoutonDeconnexion token={token} deconnexionReussie={deconnexionReussie} />
              </div>
            </div>
          </div>
        )}
      </div>
    </EspacePatient>
  )
}
