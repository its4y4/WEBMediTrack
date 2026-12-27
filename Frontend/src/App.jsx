import { useEffect, useState } from 'react'
import Accueil from './Accueil.jsx'
import Connexion from './Connexion.jsx'
import Inscription from './Inscription.jsx'
import MotDePasseOublie from './MotDePasseOublie.jsx'
import ReinitialiserMotDePasse from './ReinitialiserMotDePasse.jsx'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import EspacePatient from './EspacePatient.jsx'
import TableauDeBord from './TableauDeBord.jsx'
import MesMedicaments from './MesMedicaments.jsx'
import MesTraitements from './MesTraitements.jsx'
import HistoriquePrises from './HistoriquePrises.jsx'
import PlanningPatient from './PlanningPatient.jsx'
import MesAccompagnants from './MesAccompagnants.jsx'
import ProfilPatient from './ProfilPatient.jsx'
import EspaceAccompagnement from './EspaceAccompagnement.jsx'
import { LogoMediTrack } from './IdentiteMediTrack.jsx'
import { FournisseurLangue, SelecteurLangue } from './LangueMediTrack.jsx'
import { useLangue } from './langue.js'
import './SuiviPatient.css'
import './PagesPubliques.css'
import './Authentification.css'
import { urlApi } from './configApi.js'
import { lirePreferencesPatient, modifierPreferencePatient } from './preferencesPatient.js'
import { FournisseurConfirmation } from './Confirmation.jsx'

const pagesSuivi = {
  planning: PlanningPatient,
  traitements: MesTraitements,
  historique: HistoriquePrises,
  accompagnants: MesAccompagnants,
}

// The token is kept in sessionStorage: it survives F5 (refresh),
// but is erased when the tab is closed (safer than localStorage on a shared computer).
const cleJeton = 'meditrack_token'

function lireJetonSauvegarde() {
  try {
    return window.sessionStorage.getItem(cleJeton)
  } catch {
    return null
  }
}

function sauvegarderJeton(token) {
  try {
    if (token) {
      window.sessionStorage.setItem(cleJeton, token)
    } else {
      window.sessionStorage.removeItem(cleJeton)
      window.sessionStorage.removeItem('meditrack-etat-push') // next user: no stale "activées"
    }
  } catch {
    // storage unavailable (private mode...): the session simply won't survive F5
  }
}

function lireRole(utilisateur) {
  return typeof utilisateur?.role === 'string' ? utilisateur.role.trim().toLowerCase() : ''
}

export default function App() {
  return (
    <FournisseurLangue>
      {/* In-page confirmation window, available everywhere (useConfirmer) */}
      <FournisseurConfirmation>
        <MediTrack />
      </FournisseurConfirmation>
    </FournisseurLangue>
  )
}

// Back from the confirmation link in the email: /?verification=ok|deja|expire|invalide
const retoursVerification = {
  ok: { texte: 'Votre adresse e-mail est confirmée. Vous pouvez maintenant vous connecter.', ton: 'succes' },
  deja: { texte: 'Cette adresse e-mail est déjà confirmée. Vous pouvez vous connecter.', ton: 'succes' },
  expire: { texte: 'Ce lien de confirmation a expiré. Demandez-en un nouveau ci-dessous.', ton: 'attention', renvoi: true },
  invalide: { texte: 'Ce lien de confirmation n’est pas valide. Demandez-en un nouveau ci-dessous.', ton: 'attention', renvoi: true },
}

function MediTrack() {
  const { t } = useLangue()
  const [retourVerification] = useState(
    () => retoursVerification[new URLSearchParams(window.location.search).get('verification')] ?? null
  )
  // Link from the "forgotten password" email: ?reinitialisation=TOKEN&email=…
  const [reinitialisation] = useState(() => {
    const parametres = new URLSearchParams(window.location.search)
    const jeton = parametres.get('reinitialisation')
    return jeton ? { jeton, email: parametres.get('email') ?? '' } : null
  })
  const [page, setPage] = useState(() => {
    if (reinitialisation) return 'reinitialiser'
    return retourVerification ? 'connexion' : 'accueil'
  })
  // Increases on every navigation: re-clicking the current menu entry brings back the page's main view
  const [visite, setVisite] = useState(0)
  // +1 when a display preference changes (e.g. the size): App reads it again, without changing page
  const [, setVersionPreferences] = useState(0)
  // Message shown above the login form: { texte, ton: 'succes'|'attention', renvoi: offer a new link }
  const [messageConnexion, setMessageConnexion] = useState(() => retourVerification ?? { texte: '', ton: 'succes' })

  // Tokens and results must not stay in the address bar (history, screenshots, shared links)
  useEffect(() => {
    if (!reinitialisation && !retourVerification) return
    window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [reinitialisation, retourVerification])
  // After F5: start again from the saved token; the user is re-read from Laravel (/me)
  const [session, setSession] = useState(() => {
    const token = lireJetonSauvegarde()
    return token ? { token, utilisateur: null } : null
  })
  const [lectureProfil, setLectureProfil] = useState(null)
  const token = session?.token
  const roleConnexion = lireRole(session?.utilisateur)

  // Keep the saved token in line with the session (login, logout, expiry)
  useEffect(() => {
    sauvegarderJeton(token)
  }, [token])

  useEffect(() => {
    if (!token || roleConnexion) return

    const controleur = new AbortController()

    async function lireProfil() {
      try {
        const reponse = await fetch(`${urlApi}/me`, {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          signal: controleur.signal,
        })

        if (reponse.status === 401) {
          // Saved token expired or deleted (e.g. after "migrate:fresh"): back to the login page
          if (!controleur.signal.aborted) {
            setSession(null)
            setPage('connexion')
          }
          return
        }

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

  // Tab title on the public pages (the spaces set theirs in MiseEnPageEspace)
  const titresPublics = {
    connexion: 'Connexion',
    inscription: 'Créer un compte',
    motDePasseOublie: 'Mot de passe oublié',
    reinitialiser: 'Nouveau mot de passe',
  }
  const titrePublic = titresPublics[page]
  useEffect(() => {
    if (session) return
    document.title = titrePublic ? `${t(titrePublic)} · MediTrack` : `MediTrack · ${t('Suivi de vos médicaments')}`
  }, [session, titrePublic, t])

  function ouvrirPage(destination) {
    if (window.location.hash) {
      const { pathname, search } = window.location
      window.history.replaceState(window.history.state, '', pathname + search)
    }

    setPage(destination)
    setVisite((nombre) => nombre + 1)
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

  // "Supprimer mon compte" succeeded: back to the login page with a clear message
  function compteSupprime() {
    setMessageConnexion({ texte: 'Votre compte a été supprimé. Un e-mail de confirmation vous a été envoyé.', ton: 'succes' })
    fermerSession()
  }

  // "Mon profil" saved: the new name / language are used everywhere right away
  function mettreAJourUtilisateur(utilisateurModifie) {
    setLectureProfil({ utilisateur: utilisateurModifie })
  }

  if (session && page !== 'reinitialiser') {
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
          mettreAJourUtilisateur={mettreAJourUtilisateur}
          compteSupprime={compteSupprime}
        />
      )
    }

    // Simplified mode: saved in this browser, stays on until the patient turns it off
    const modeSimplifie = lirePreferencesPatient(utilisateur.id).modeSimplifie
    const choisirModeSimplifie = (actif) => {
      modifierPreferencePatient(utilisateur.id, 'modeSimplifie', actif)
      ouvrirPage('tableauDeBord') // also re-renders App, which reads the new value
    }

    // Display size: 'grand' by default (older patients), 'standard' = the compact density
    const tailleAffichage = lirePreferencesPatient(utilisateur.id).tailleAffichage
    const choisirTailleAffichage = (taille) => {
      modifierPreferencePatient(utilisateur.id, 'tailleAffichage', taille)
      setVersionPreferences((nombre) => nombre + 1)
    }

    const espace = {
      utilisateur,
      token,
      modeSimplifie,
      choisirModeSimplifie,
      tailleAffichage,
      choisirTailleAffichage,
      ouvrirTableauDeBord: () => ouvrirPage('tableauDeBord'),
      ouvrirPlanning: () => ouvrirPage('planning'),
      ouvrirTraitements: () => ouvrirPage('traitements'),
      ouvrirMedicaments: () => ouvrirPage('medicaments'),
      ouvrirHistorique: () => ouvrirPage('historique'),
      ouvrirAccompagnants: () => ouvrirPage('accompagnants'),
      ouvrirProfil: () => ouvrirPage('profil'),
      mettreAJourUtilisateur,
      deconnexionReussie: fermerSession,
      compteSupprime,
    }

    const PageSuivi = pagesSuivi[page]

    if (PageSuivi) {
      return (
        <EspacePatient {...espace} pageActive={page}>
          <div className="suivi-patient">
            <PageSuivi
              key={visite}
              token={session.token}
              idPatient={utilisateur.id}
              retournerTableauDeBord={espace.ouvrirTableauDeBord}
            />
          </div>
        </EspacePatient>
      )
    }

    if (page === 'profil') {
      return <ProfilPatient {...espace} />
    }

    if (page === 'medicaments') {
      return <MesMedicaments key={visite} {...espace} />
    }

    return (
      <TableauDeBord
        {...espace}
      />
    )
  }

  const pagesCompte = ['connexion', 'inscription', 'motDePasseOublie', 'reinitialiser']
  const surAccueil = !pagesCompte.includes(page)
  const ouvrirConnexion = () => ouvrirPage('connexion')
  const ouvrirInscription = () => ouvrirPage('inscription')
  const ouvrirMotDePasseOublie = () => ouvrirPage('motDePasseOublie')
  const retournerAccueil = () => ouvrirPage('accueil')

  const formulaires = {
    inscription: (
      <Inscription retournerAccueil={retournerAccueil} ouvrirConnexion={ouvrirConnexion} />
    ),
    motDePasseOublie: <MotDePasseOublie ouvrirConnexion={ouvrirConnexion} />,
    reinitialiser: (
      <ReinitialiserMotDePasse
        jeton={reinitialisation?.jeton}
        email={reinitialisation?.email}
        ouvrirConnexion={() => {
          setMessageConnexion({ texte: 'Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.', ton: 'succes' })
          ouvrirConnexion()
        }}
        ouvrirMotDePasseOublie={ouvrirMotDePasseOublie}
      />
    ),
    connexion: (
      <Connexion
        key={messageConnexion.texte}
        retournerAccueil={retournerAccueil}
        connexionReussie={ouvrirSession}
        ouvrirMotDePasseOublie={ouvrirMotDePasseOublie}
        messageInitial={messageConnexion.texte}
        tonInitial={messageConnexion.ton}
        renvoiInitial={messageConnexion.renvoi === true}
      />
    ),
  }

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
        <div className="public-connexion auth">
          {/* Reassuring side panel (hidden on phones): what MediTrack is, in three lines */}
          <aside className="auth-panneau" aria-hidden="true">
            <p className="auth-panneau-titre">{t('Vos médicaments, tout simplement.')}</p>
            <ul>
              <li><IconeMediTrack nom="horloge" />{t('Vos prises du jour, au bon moment')}</li>
              <li><IconeMediTrack nom="stock" />{t('Votre stock surveillé pour vous')}</li>
              <li><IconeMediTrack nom="confidentialite" />{t('Vos données visibles uniquement par les personnes autorisées')}</li>
            </ul>
            <p className="auth-panneau-note">{t('MediTrack aide à suivre un traitement. Il ne remplace pas l’avis d’un professionnel de santé.')}</p>
          </aside>
          <div className="auth-formulaire">{formulaires[page]}</div>
        </div>
      )}
    </div>
  )
}
