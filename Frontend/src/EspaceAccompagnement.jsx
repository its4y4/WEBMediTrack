import { useEffect, useRef, useState } from 'react'

import BoutonDeconnexion from './BoutonDeconnexion.jsx'
import SuiviPatients from './SuiviPatients.jsx'
import InvitationsAccompagnement from './InvitationsAccompagnement.jsx'
import {
  AvatarMediTrack,
  IconeMediTrack,
  LogoMediTrack
} from './IdentiteMediTrack.jsx'
import { SelecteurLangue } from './LangueMediTrack.jsx'
import { useLangue } from './langue.js'
import './TableauDeBord.css'
import './EspaceAccompagnement.css'
import { urlApi } from './configApi.js'
import ClocheNotifications from './ClocheNotifications.jsx'

const titresParRole = {
  tutor: 'Espace tuteur',
  supervisor: 'Espace superviseur',
}

const navigationTuteur = [
  { id: 'accueil', titre: 'Accueil', icone: '⌂' },
  { id: 'patients', titre: 'Mes patients', icone: '♧' },
  { id: 'notifications', titre: 'Notifications', icone: '♢' },
  { id: 'profil', titre: 'Mon profil', icone: '○' },
]


function TuteurAccueil({ token, utilisateur, ouvrirPatients }) {
  const [donnees, setDonnees] = useState(null)
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    async function chargerDashboard() {
      try {
        setChargement(true)
        setErreur('')

        const reponse = await fetch(
          `${urlApi}/accompagnement/dashboard`,
          {
            headers: {
              Accept: 'application/json',
              Authorization: `Bearer ${token}`,
            },
          }
        )

        if (!reponse.ok) {
          throw new Error(
            reponse.status === 401
              ? 'Session expirée. Veuillez vous reconnecter.'
              : 'Impossible de charger le tableau de bord.'
          )
        }

        const resultat = await reponse.json()
        setDonnees(resultat.data)
      } catch (erreur) {
        setErreur(erreur.message)
      } finally {
        setChargement(false)
      }
    }

    if (token) {
      chargerDashboard()
    }
  }, [token])

  if (chargement) {
    return <p role="status">Chargement du tableau de bord...</p>
  }

  if (erreur) {
    return <p role="alert">{erreur}</p>
  }

  if (!donnees) return null

  const doses = donnees.doses
  const progression = doses.total > 0
    ? Math.round((doses.taken / doses.total) * 100)
    : 0

  const cartes = [
    {
      titre: 'Patients suivis',
      valeur: donnees.patients_count,
      icone: '♧',
    },
    {
      titre: "Prises aujourd'hui",
      valeur: doses.total,
      icone: '✚',
    },
    {
      titre: 'À confirmer',
      valeur: doses.pending,
      icone: '◷',
    },
    {
      titre: 'Alertes actives',
      valeur: donnees.active_alerts_count,
      icone: '♢',
    },
  ]

  return (
    <section className="tuteur-accueil">
      <div className="tuteur-bienvenue">
        <div className="tuteur-bienvenue-texte">
          <p className="tuteur-surtitre">ESPACE TUTEUR</p>
          <h2>Bonjour{utilisateur?.name ? `, ${utilisateur.name}` : ''} !</h2>
          <p>Voici le résumé de votre accompagnement aujourd'hui.</p>
        </div>

        <button
          type="button"
          className="tuteur-acces-patients"
          onClick={ouvrirPatients}
        >
          Consulter mes patients <span aria-hidden="true">→</span>
        </button>
      </div>

      <div className="tuteur-statistiques">
        {cartes.map((carte) => (
          <article className="tableau-carte tuteur-stat-carte" key={carte.titre}>
            <div className="tuteur-stat-entete">
              <span>{carte.titre}</span>
              <span aria-hidden="true">{carte.icone}</span>
            </div>
            <strong>{carte.valeur}</strong>
          </article>
        ))}
      </div>

      <div className="tuteur-contenu-grille">
        <section className="tableau-carte tuteur-progression">
          <h3>Suivi des prises</h3>
          <p className="tuteur-description">
            Progression des prises enregistrées aujourd'hui.
          </p>

          <div className="tuteur-progression-chiffres">
            <strong>{progression}%</strong>
            <span>{doses.taken} sur {doses.total} prises confirmées</span>
          </div>

          <div
            className="tuteur-barre-progression"
            role="progressbar"
            aria-valuenow={progression}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progression des prises confirmées"
          >
            <div style={{ width: `${progression}%` }} />
          </div>

          <div className="tuteur-repartition">
            <span>Confirmées : {doses.taken}</span>
            <span>Sans réponse : {doses.missed}</span>
            <span>Non prises : {doses.skipped}</span>
          </div>
        </section>

        <section className="tableau-carte tuteur-alertes">
          <div className="tuteur-section-entete">
            <h3>Alertes récentes</h3>
            <span>{donnees.active_alerts_count} actives</span>
          </div>

          {donnees.recent_alerts.length === 0 ? (
            <p className="tuteur-description">
              Aucune alerte récente.
            </p>
          ) : (
            <div className="tuteur-liste-alertes">
              {donnees.recent_alerts.map((alerte) => (
                <article className="tuteur-alerte" key={alerte.id}>
                  <div>
                    <strong>{alerte.patient_name}</strong>
                    <p>{alerte.message}</p>
                    <span>{alerte.medication_name || 'Médicament'}</span>
                  </div>
                  <span className={`tuteur-alerte-statut ${alerte.severity}`}>
                    {alerte.severity === 'critical'
                      ? 'Critique'
                      : alerte.severity === 'warning'
                        ? 'Attention'
                        : 'Information'}
                  </span>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </section>
  )
}

export default function EspaceAccompagnement({
  utilisateur,
  token,
  role,
  message,
  deconnexionReussie,
}) {
  const { t } = useLangue()
  const [page, setPage] = useState('accueil')
  const [versionPatients, setVersionPatients] = useState(0) // +1 after accept / leave -> reload the list
  const [menuOuvert, setMenuOuvert] = useState(false)
  const [profilOuvert, setProfilOuvert] = useState(false)

  const profilRef = useRef(null)
  const nom = utilisateur?.name?.trim() ?? ''

  useEffect(() => {
  function fermerMenusExterieurs(event) {
    if (
      profilRef.current &&
      !profilRef.current.contains(event.target)
    ) {
      setProfilOuvert(false)
    }
  }

  function fermerAvecEchap(event) {
    if (event.key === 'Escape') {
      setMenuOuvert(false)
      setProfilOuvert(false)
    }
  }

  document.addEventListener('pointerdown', fermerMenusExterieurs)
  document.addEventListener('keydown', fermerAvecEchap)

  return () => {
    document.removeEventListener('pointerdown', fermerMenusExterieurs)
    document.removeEventListener('keydown', fermerAvecEchap)
  }
}, [])

  function naviguerVers(pageChoisie) {
  setPage(pageChoisie)
  setMenuOuvert(false)
  setProfilOuvert(false)
  }

  function basculerMenu() {
    setMenuOuvert(previous => !previous)
    setProfilOuvert(false)
  }

  // Keep the supervisor workspace unchanged for now.
  if (role !== 'tutor') {
    return (
      <div className="tableau-de-bord">
        <header className="tableau-entete">
          <div className="tableau-entete-gauche">
            <button
              type="button"
              className={`tableau-bouton-menu ${menuOuvert ? 'actif' : ''}`}
              onClick={basculerMenu}
              aria-label={t(menuOuvert ? 'Fermer le menu' : 'Ouvrir le menu')}
              aria-expanded={menuOuvert}
              aria-controls="menu-tuteur"
            >
              <span className="tableau-hamburger" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </button>

            <LogoMediTrack />
          </div>

          <div className="tableau-compte">
            <div className="tableau-langue-entete">
              <SelecteurLangue />
            </div>

            <ClocheNotifications
              token={token}
              role={role}
              ouvrirPatients={() => document.querySelector('.accompagnement-fiche')?.scrollIntoView({ behavior: 'smooth' })}
            />

            <div className="tableau-profil-menu" ref={profilRef}>
              <button
                type="button"
                className="tableau-bouton-profil"
                onClick={() => {
                  setProfilOuvert(previous => !previous)
                  setMenuOuvert(false)
                }}
                aria-label={t('Ouvrir le menu du profil')}
                aria-expanded={profilOuvert}
                aria-haspopup="menu"
              >
                <AvatarMediTrack nom={nom} />
              </button>

              {profilOuvert && (
                <div className="tableau-menu-profil" role="menu">
                  <div className="tableau-menu-profil-identite">
                    <strong><bdi>{nom}</bdi></strong>
                    <span>{t('Compte tuteur')}</span>
                  </div>

                  <div className="tableau-menu-profil-separateur" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => naviguerVers('profil')}
                  >
                    <IconeMediTrack nom="profil" />
                    <span>{t('Mon profil')}</span>
                  </button>

                  <div className="tableau-menu-profil-deconnexion">
                    <BoutonDeconnexion
                      token={token}
                      deconnexionReussie={deconnexionReussie}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="tableau-contenu">
          <h1>{t(titresParRole[role] ?? 'Mon profil')}</h1>
          {message && <p role="status">{t(message)}</p>}
          {titresParRole[role] && (
            <SuiviPatients key={role} token={token} role={role} />
          )}
        </main>
      </div>
    )
  }

  return (
    <div className={`tableau-de-bord ${menuOuvert ? 'menu-ouvert' : ''}`}>
      <header className="tableau-entete">
        <div className="tableau-entete-gauche">
          <button
            type="button"
            className={`tableau-bouton-menu ${menuOuvert ? 'actif' : ''}`}
            aria-label={t(menuOuvert ? 'Fermer le menu' : 'Ouvrir le menu')}
            aria-expanded={menuOuvert}
            aria-controls="menu-tuteur"
            onClick={basculerMenu}
          >
            <span className="tableau-hamburger" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>

          <LogoMediTrack />
        </div>

        <div className="tableau-compte">
          <div className="tableau-langue-entete">
            <SelecteurLangue />
          </div>

          <ClocheNotifications token={token} role="tutor" ouvrirPatients={() => naviguerVers('patients')} />

          <div className="tableau-profil-menu" ref={profilRef}>
            <button
              type="button"
              className="tableau-bouton-profil"
              onClick={() => {
                setProfilOuvert(previous => !previous)
                setMenuOuvert(false)
              }}
              aria-label={t('Ouvrir le menu du profil')}
              aria-expanded={profilOuvert}
              aria-haspopup="menu"
            >
              <AvatarMediTrack nom={nom} />
            </button>

            {profilOuvert && (
              <div className="tableau-menu-profil" role="menu">
                <div className="tableau-menu-profil-identite">
                  <strong><bdi>{nom}</bdi></strong>
                  <span>{t('Compte tuteur')}</span>
                </div>

                <div className="tableau-menu-profil-separateur" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => naviguerVers('profil')}
                >
                  <IconeMediTrack nom="profil" />
                  <span>{t('Mon profil')}</span>
                </button>

                <div className="tableau-menu-profil-deconnexion">
                  <BoutonDeconnexion
                    token={token}
                    deconnexionReussie={deconnexionReussie}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

      </header>

      {menuOuvert && (
        <button
          type="button"
          className="tableau-overlay-menu"
          aria-label={t('Fermer le menu')}
          onClick={() => setMenuOuvert(false)}
        />
      )}

      <aside
        id="menu-tuteur"
        className={`tableau-barre-laterale ${menuOuvert ? 'est-ouvert' : ''}`}
        aria-label={t('Navigation principale')}
        aria-hidden={!menuOuvert}
        inert={!menuOuvert}
      >
        <p className="tableau-menu-titre">{t('Espace tuteur')}</p>

        <nav className="tableau-menu">
          {navigationTuteur.map((element) => (
            <button
              key={element.id}
              type="button"
              aria-current={page === element.id ? 'page' : undefined}
              onClick={() => naviguerVers(element.id)}
            >
              <span className="tuteur-menu-icone" aria-hidden="true">
                {element.icone}
              </span>
              <span>{t(element.titre)}</span>
            </button>
          ))}
        </nav>

        <div className="tableau-confidentialite">
          <strong>{t('Confidentialité')}</strong>
          <p>
            {t('Les informations de suivi sont accessibles selon les autorisations accordées par chaque patient.')}
          </p>
        </div>
      </aside>

      <main className="tableau-contenu">
        {message && <p role="status">{t(message)}</p>}

        {page === 'accueil' && (
          <TuteurAccueil
            token={token}
            utilisateur={utilisateur}
            ouvrirPatients={() => naviguerVers('patients')}
          />
        )}

        {page === 'patients' && (
          <section>
            <div className="tableau-titre">
              <div>
                <h1>{t('Mes patients')}</h1>
                <p>{t('Consultez les patients que vous êtes autorisé à accompagner.')}</p>
              </div>
            </div>
            <InvitationsAccompagnement
              token={token}
              changement={() => setVersionPatients((version) => version + 1)}
            />
            <SuiviPatients key={versionPatients} token={token} role="tutor" />
          </section>
        )}

        {page === 'notifications' && (
          <section className="tuteur-page-simple">
            <ClocheNotifications
              token={token}
              role="tutor"
              affichage="page"
              ouvrirPatients={() => naviguerVers('patients')}
            />
          </section>
        )}

        {page === 'profil' && (
          <section className="tuteur-page-simple">
            <h1>{t('Mon profil')}</h1>
            <div className="tableau-carte">
              <p><strong>{t('Nom')} :</strong> <bdi>{utilisateur?.name ?? '—'}</bdi></p>
              <p><strong>{t('Email')} :</strong> <bdi>{utilisateur?.email ?? '—'}</bdi></p>
              <p><strong>{t('Rôle')} :</strong> {t('Tuteur')}</p>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
