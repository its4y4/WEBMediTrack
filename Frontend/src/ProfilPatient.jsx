import { useEffect, useState } from 'react'
import EspacePatient from './EspacePatient.jsx'
import { utiliserLangue } from './langue.js'

const roles = {
  patient: 'Patient',
  tutor: 'Tuteur',
  supervisor: 'Superviseur',
}

export default function ProfilPatient({ token, deconnexionReussie, ...espace }) {
  const { t } = utiliserLangue()
  const [resultat, setResultat] = useState({ message: 'Chargement de votre profil…' })

  useEffect(() => {
    const controleur = new AbortController()

    async function chargerProfil() {
      try {
        const reponse = await fetch('http://127.0.0.1:8000/api/me', {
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

  return (
    <EspacePatient
      {...espace}
      token={token}
      deconnexionReussie={deconnexionReussie}
      pageActive="profil"
    >
      <main>
        <div className="tableau-titre">
          <h1>{t('Mon profil')}</h1>
        </div>

        <section className="tableau-carte tableau-profil" aria-label={t('Informations du compte')}>
          {message && <p role="status">{t(message)} {code && <bdi>(HTTP {code})</bdi>}</p>}

          {reconnexion && (
            <button type="button" onClick={deconnexionReussie}>{t('Se reconnecter')}</button>
          )}

          {profil && (
            <dl>
              <div>
                <dt>{t('Nom complet')}</dt>
                <dd><bdi>{profil.name}</bdi></dd>
              </div>
              <div>
                <dt>{t('Adresse e-mail')}</dt>
                <dd><bdi dir="ltr">{profil.email}</bdi></dd>
              </div>
              <div>
                <dt>{t('Profil')}</dt>
                <dd>{t(libelleRole)}</dd>
              </div>
            </dl>
          )}
        </section>
      </main>
    </EspacePatient>
  )
}
