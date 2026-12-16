import { useEffect, useState } from 'react'
import Accueil from './Accueil.jsx'
import Connexion from './Connexion.jsx'
import Inscription from './Inscription.jsx'
import EspacePatient from './EspacePatient.jsx'
import TableauDeBord from './TableauDeBord.jsx'
import MesMedicaments from './MesMedicaments.jsx'
import MesTraitements from './MesTraitements.jsx'
import HistoriquePrises from './HistoriquePrises.jsx'
import ProfilPatient from './ProfilPatient.jsx'
import EspaceAccompagnement from './EspaceAccompagnement.jsx'
import { LogoMediTrack } from './IdentiteMediTrack.jsx'
import { FournisseurLangue, SelecteurLangue } from './LangueMediTrack.jsx'
import { utiliserLangue } from './langue.js'
import './SuiviPatient.css'
import './PagesPubliques.css'

const pagesSuivi = {
  traitements: MesTraitements,
  historique: HistoriquePrises,
}

function lireRole(utilisateur) {
  return typeof utilisateur?.role === 'string' ? utilisateur.role.trim().toLowerCase() : ''
}

export default function App() {
  return (
    <FournisseurLangue>
      <MediTrack />
    </FournisseurLangue>
  )
}

function MediTrack() {
  const { t } = utiliserLangue()
  const [page, setPage] = useState('accueil')
  const [session, setSession] = useState(null)
  const [lectureProfil, setLectureProfil] = useState(null)
  const token = session?.token
  const roleConnexion = lireRole(session?.utilisateur)

  useEffect(() => {
    if (!token || roleConnexion) return

    const controleur = new AbortController()

    async function lireProfil() {
      try {
        const reponse = await fetch('http://127.0.0.1:8000/api/me', {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          signal: controleur.signal,
        })

        if (!reponse.ok) {
          if (!controleur.signal.aborted) {
            setLectureProfil({ message: 'Impossible de charger le profil.' })
          }
          return
        }

        const { user } = await reponse.json()
        if (controleur.signal.aborted) return

        setLectureProfil(
          lireRole(user)
            ? { utilisateur: user }
            : { message: 'Les informations du compte n’ont pas pu être lues.' }
        )
      } catch {
        if (!controleur.signal.aborted) {
          setLectureProfil({ message: 'Impossible de joindre Laravel.' })
        }
      }
    }

    lireProfil()
    return () => controleur.abort()
  }, [token, roleConnexion])

  function ouvrirPage(destination) {
    if (window.location.hash) {
      const { pathname, search } = window.location
      window.history.replaceState(window.history.state, '', pathname + search)
    }

    setPage(destination)
    window.scrollTo(0, 0)
  }

  function ouvrirSession(nouvelleSession) {
    setLectureProfil(null)
    setSession(nouvelleSession)
    ouvrirPage('tableauDeBord')
  }

  function fermerSession() {
    setLectureProfil(null)
    setSession(null)
    ouvrirPage('connexion')
  }

  if (session) {
    const utilisateur = lectureProfil?.utilisateur ?? session.utilisateur
    const role = lireRole(utilisateur)

    if (role !== 'patient') {
      const roleAccompagnement = role === 'tutor' || role === 'supervisor' ? role : null
      const message = roleAccompagnement
        ? null
        : lectureProfil?.message ?? (role || !token
          ? 'Ce profil n’a pas d’espace accessible.'
          : 'Chargement de votre espace…')

      return (
        <EspaceAccompagnement
          utilisateur={utilisateur}
          token={token}
          role={roleAccompagnement}
          message={message}
          deconnexionReussie={fermerSession}
        />
      )
    }

    const espace = {
      utilisateur,
      token,
      ouvrirTableauDeBord: () => ouvrirPage('tableauDeBord'),
      ouvrirTraitements: () => ouvrirPage('traitements'),
      ouvrirMedicaments: () => ouvrirPage('medicaments'),
      ouvrirHistorique: () => ouvrirPage('historique'),
      ouvrirProfil: () => ouvrirPage('profil'),
      ouvrirNotifications: (event) => {
        event.preventDefault()
        ouvrirPage('notifications')
      },
      deconnexionReussie: fermerSession,
    }

    const PageSuivi = pagesSuivi[page]

    if (PageSuivi) {
      return (
        <EspacePatient {...espace} pageActive={page}>
          <div className="suivi-patient">
            <PageSuivi
              token={session.token}
              idPatient={utilisateur.id}
              retournerTableauDeBord={espace.ouvrirTableauDeBord}
            />
          </div>
        </EspacePatient>
      )
    }

    if (page === 'profil') {
      return <ProfilPatient {...espace} ouvrirModeSimplifie={() => ouvrirPage('tableauSimplifie')} />
    }

    if (page === 'medicaments') {
      return <MesMedicaments {...espace} />
    }

    return (
      <TableauDeBord
        {...espace}
        modeSimplifie={page === 'tableauSimplifie'}
        ouvrirSurNotifications={page === 'notifications'}
      />
    )
  }

  const surInscription = page === 'inscription'
  const surAccueil = page !== 'connexion' && !surInscription
  const ouvrirConnexion = () => ouvrirPage('connexion')
  const ouvrirInscription = () => ouvrirPage('inscription')
  const retournerAccueil = () => ouvrirPage('accueil')

  return (
    <div className="meditrack-public" id="accueil">
      <header className="public-entete">
        <div className="public-entete-logo">
          <LogoMediTrack />
        </div>

        {surAccueil && (
          <nav className="public-navigation" aria-label={t('Navigation principale')}>
            <a href="#accueil">{t('Accueil')}</a>
            <a href="#fonctionnalites">{t('Fonctionnalités')}</a>
            <a href="#a-propos">{t('À propos')}</a>
            <a href="#faq">{t('FAQ')}</a>
          </nav>
        )}

        <div className="public-entete-actions">
          {surAccueil && (
            <button
              className="public-bouton"
              type="button"
              onClick={ouvrirConnexion}
            >
              {t('Se connecter')}
            </button>
          )}

          <SelecteurLangue />
        </div>
      </header>

      {surAccueil ? (
        <Accueil
          ouvrirConnexion={ouvrirConnexion}
          ouvrirInscription={ouvrirInscription}
        />
      ) : (
        <div className="public-connexion">
          {surInscription ? (
            <Inscription
              retournerAccueil={retournerAccueil}
              ouvrirConnexion={ouvrirConnexion}
              inscriptionReussie={ouvrirSession}
            />
          ) : (
            <Connexion
              retournerAccueil={retournerAccueil}
              connexionReussie={ouvrirSession}
            />
          )}
        </div>
      )}
    </div>
  )
}
