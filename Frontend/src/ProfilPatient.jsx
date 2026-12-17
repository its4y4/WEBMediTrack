import { useEffect, useState } from 'react'
import BoutonDeconnexion from './BoutonDeconnexion.jsx'
import EspacePatient from './EspacePatient.jsx'
import { AvatarMediTrack, IconeMediTrack } from './IdentiteMediTrack.jsx'
import { SelecteurLangue } from './LangueMediTrack.jsx'
import { useLangue } from './langue.js'
import { enregistrerPreferencesPatient, lirePreferencesPatient } from './preferencesPatient.js'
import './ProfilPatient.css'
import { urlApi } from './configApi.js'

const roles = {
  patient: 'Compte patient',
  tutor: 'Tuteur',
  supervisor: 'Superviseur',
}

function PreferencesCompte({ idPatient }) {
  const { langue, changerLangue, t } = useLangue()
  const [preferences, setPreferences] = useState(() => lirePreferencesPatient(idPatient))
  const [langueChoisie, setLangueChoisie] = useState(null)
  const [message, setMessage] = useState('')

  function choisirPreference(event) {
    const { name, checked } = event.target
    setPreferences((courantes) => ({ ...courantes, [name]: checked }))
    setMessage('')
  }

  function enregistrer(event) {
    event.preventDefault()

    if (!enregistrerPreferencesPatient(idPatient, preferences)) {
      setMessage('Impossible d’enregistrer les préférences dans ce navigateur.')
      return
    }

    if (langueChoisie) changerLangue(langueChoisie)
    setLangueChoisie(null)
    setMessage('Préférences enregistrées.')
  }

  return (
    <section className="tableau-carte profil-carte" aria-labelledby="profil-preferences-titre">
      <h2 id="profil-preferences-titre">{t('Préférences du compte')}</h2>

      <form className="profil-champs" onSubmit={enregistrer}>
        <label className="profil-champ" htmlFor="profil-langue">
          {t('Langue de l’interface')}
          <SelecteurLangue
            id="profil-langue"
            valeur={langueChoisie ?? langue}
            surChangement={(valeur) => {
              setLangueChoisie(valeur)
              setMessage('')
            }}
          />
        </label>

        <div className="profil-options">
          <label>
            <input
              type="checkbox"
              name="afficherRappels"
              checked={preferences.afficherRappels}
              onChange={choisirPreference}
            />
            {t('Afficher les rappels de prise')}
          </label>
          <label>
            <input
              type="checkbox"
              name="afficherAlertesStock"
              checked={preferences.afficherAlertesStock}
              onChange={choisirPreference}
            />
            {t('Afficher les alertes de stock')}
          </label>
        </div>

        <button className="tableau-action-principale" type="submit">
          {t('Enregistrer les préférences')}
        </button>
        {message && <p className="profil-note" role="status">{t(message)}</p>}
      </form>
    </section>
  )
}

export default function ProfilPatient({ token, deconnexionReussie, ouvrirModeSimplifie, ...espace }) {
  const { locale, t } = useLangue()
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
  const role = typeof profil?.role === 'string' ? profil.role.trim().toLowerCase() : ''
  const libelleRole = Object.hasOwn(roles, role) ? roles[role] : role || 'Non renseigné'
  const idPatient = profil?.id ?? espace.utilisateur?.id
  const maintenant = new Date()
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'full' }).format(maintenant)
  const heure = new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(maintenant)

  return (
    <EspacePatient
      {...espace}
      token={token}
      deconnexionReussie={deconnexionReussie}
      pageActive="profil"
    >
      <main className="profil-page">
        <div className="tableau-titre profil-entete">
          <div>
            <h1>{t('Profil')}</h1>
            <p>{t('Gérez vos informations, vos préférences et la confidentialité de votre compte.')}</p>
          </div>
          <p className="tableau-date">
            <strong>{date}</strong>
            <span>
              <bdi>{heure}</bdi>
              {profil && <> · <bdi>{profil.name}</bdi></>}
            </span>
          </p>
        </div>

        <div className="profil-information">
          <IconeMediTrack nom="confidentialite" />
          <span>{t('Vos préférences d’affichage sont enregistrées dans ce navigateur.')}</span>
        </div>

        <div className="profil-grille">
          <div className="profil-colonne">
            <section className="tableau-carte profil-carte" aria-labelledby="profil-informations-titre">
              {profil && (
                <div className="profil-identite">
                  <AvatarMediTrack nom={profil.name} />
                  <div>
                    <strong><bdi>{profil.name}</bdi></strong>
                    <p>{t(libelleRole)}</p>
                  </div>
                </div>
              )}

              <h2 id="profil-informations-titre">{t('Mes informations')}</h2>
              {message && <p role="status">{t(message)} {code && <bdi>(HTTP {code})</bdi>}</p>}

              {reconnexion && (
                <button type="button" onClick={deconnexionReussie}>{t('Se reconnecter')}</button>
              )}

              {profil && (
                <div className="profil-champs">
                  <label className="profil-champ">
                    {t('Nom complet')}
                    <input type="text" value={profil.name} readOnly dir="auto" />
                  </label>
                  <label className="profil-champ">
                    {t('Adresse e-mail')}
                    <input type="email" value={profil.email} readOnly dir="ltr" />
                  </label>
                  <p className="profil-note">{t('Vos informations personnelles sont en lecture seule.')}</p>
                  <button className="tableau-action-principale" type="button" disabled>
                    {t('Enregistrer les informations')}
                  </button>
                </div>
              )}
            </section>

            {!reconnexion && <PreferencesCompte key={idPatient} idPatient={idPatient} />}
          </div>

          {!reconnexion && (
            <div className="profil-colonne profil-colonne-laterale">
              <section className="tableau-carte profil-carte" aria-labelledby="profil-acces-titre">
                <IconeMediTrack nom="confidentialite" />
                <h2 id="profil-acces-titre">{t('Confidentialité et accès')}</h2>
                <p>{t('Seules les personnes autorisées peuvent accéder à vos informations.')}</p>
                <p className="profil-note">{t('La gestion des accès aidant doit être activée sur le serveur.')}</p>
                <button type="button" disabled>{t('Gérer les accès de mon aidant')}</button>
              </section>

              <section className="tableau-carte profil-carte" aria-labelledby="profil-securite-titre">
                <h2 id="profil-securite-titre">{t('Sécurité du compte')}</h2>
                <p className="profil-note">{t('Le changement de mot de passe doit être activé sur le serveur.')}</p>
                <button type="button" disabled>{t('Modifier le mot de passe')}</button>
              </section>

              <section className="tableau-carte profil-carte" aria-labelledby="profil-mode-titre">
                <h2 id="profil-mode-titre">{t('Mode simplifié')}</h2>
                <p>{t('Un affichage plus lisible, centré sur les prises du jour.')}</p>
                <button type="button" onClick={ouvrirModeSimplifie}>{t('Accéder au mode simplifié')}</button>
              </section>

              <div className="profil-deconnexion">
                <BoutonDeconnexion token={token} deconnexionReussie={deconnexionReussie} />
              </div>
            </div>
          )}
        </div>
      </main>
    </EspacePatient>
  )
}
