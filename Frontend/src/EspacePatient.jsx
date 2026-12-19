
import { useEffect, useRef, useState } from 'react'

import BoutonDeconnexion from './BoutonDeconnexion.jsx'
import {
  AvatarMediTrack,
  IconeMediTrack,
  LogoMediTrack
} from './IdentiteMediTrack.jsx'
import { SelecteurLangue } from './LangueMediTrack.jsx'
import { useLangue } from './langue.js'
import './TableauDeBord.css'
import ClocheNotifications from './ClocheNotifications.jsx'

export default function EspacePatient({
  utilisateur,
  token,
  pageActive,
  ouvrirTableauDeBord,
  ouvrirTraitements,
  ouvrirMedicaments,
  ouvrirHistorique,
  ouvrirAccompagnants,
  ouvrirProfil,
  ouvrirNotifications,
  deconnexionReussie,
  children,
}) {
  const { t } = useLangue()

  const [menuOuvert, setMenuOuvert] = useState(false)
  const [profilOuvert, setProfilOuvert] = useState(false)

  const profilRef = useRef(null)
  const nom = utilisateur?.name?.trim() ?? ''

  const pages = [
    {
      id: 'tableauDeBord',
      titre: 'Tableau de bord',
      court: 'Accueil',
      icone: 'tableau',
      ouvrir: ouvrirTableauDeBord,
    },
    {
      id: 'traitements',
      titre: 'Mes traitements',
      court: 'Traitements',
      icone: 'traitements',
      ouvrir: ouvrirTraitements,
    },
    {
      id: 'medicaments',
      titre: 'Mes médicaments',
      court: 'Stock',
      icone: 'medicaments',
      ouvrir: ouvrirMedicaments,
    },
    {
      id: 'notifications',
      titre: 'Notifications',
      court: 'Alertes',
      icone: 'notifications',
      ouvrir: ouvrirNotifications,
    },
    {
      id: 'historique',
      titre: 'Historique des prises',
      court: 'Historique',
      icone: 'horloge',
      ouvrir: ouvrirHistorique,
    },
    {
      id: 'accompagnants',
      titre: 'Mes accompagnants',
      court: 'Accompagnants',
      icone: 'confidentialite',
      ouvrir: ouvrirAccompagnants,
    },
    {
      id: 'profil',
      titre: 'Mon profil',
      court: 'Profil',
      icone: 'profil',
      ouvrir: ouvrirProfil,
    },
  ]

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

  function naviguer(ouvrir) {
    if (ouvrir) ouvrir()
    setMenuOuvert(false)
    setProfilOuvert(false)
  }

  function basculerMenu() {
    setMenuOuvert(previous => !previous)
    setProfilOuvert(false)
  }

  return (
    <div
      className={`tableau-de-bord ${menuOuvert ? 'menu-ouvert' : ''}`}
      id="haut-espace-patient"
    >
      {/* HEADER */}
      <header className="tableau-entete">
        <div className="tableau-entete-gauche">
          <button
            type="button"
            className={`tableau-bouton-menu ${menuOuvert ? 'actif' : ''}`}
            onClick={basculerMenu}
            aria-label={menuOuvert ? t('Fermer le menu') : t('Ouvrir le menu')}
            aria-expanded={menuOuvert}
            aria-controls="menu-lateral-patient"
          >
            <span className="tableau-hamburger" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>

          <LogoMediTrack />
        </div>

        {/* RIGHT SIDE ACTIONS */}
        <div className="tableau-compte">
          <div className="tableau-langue-entete">
            <SelecteurLangue />
          </div>

          <ClocheNotifications token={token} role="patient" />

          {/* PROFILE MENU */}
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
                  <span>{t('Compte patient')}</span>
                </div>

                <div className="tableau-menu-profil-separateur" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => naviguer(ouvrirProfil)}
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

      {/* SIDEBAR OVERLAY */}
      {menuOuvert && (
        <button
          type="button"
          className="tableau-overlay-menu"
          aria-label={t('Fermer le menu')}
          onClick={() => setMenuOuvert(false)}
          tabIndex={-1}
        />
      )}

      {/* MAIN LAYOUT */}
      <div className="tableau-disposition">
        <aside
          id="menu-lateral-patient"
          className={`tableau-barre-laterale ${menuOuvert ? 'est-ouvert' : ''}`}
          aria-hidden={!menuOuvert}
          inert={!menuOuvert}
        >
          <p className="tableau-menu-titre">
            {t('Espace patient')}
          </p>

          <nav
            className="tableau-menu"
            aria-label={t('Navigation de l’espace patient')}
          >
            {pages.map(({ id, titre, court, icone, ouvrir }) => {
              const actif = id === pageActive

              const libelle = (
                <>
                  <IconeMediTrack nom={icone} />

                  <span className="tableau-libelle-complet">
                    {t(titre)}
                  </span>

                  <span className="tableau-libelle-court">
                    {t(court)}
                  </span>
                </>
              )

              if (actif) {
                return (
                  <a
                    key={id}
                    href="#haut-espace-patient"
                    aria-current="page"
                    onClick={() => setMenuOuvert(false)}
                  >
                    {libelle}
                  </a>
                )
              }

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => naviguer(ouvrir)}
                >
                  {libelle}
                </button>
              )
            })}
          </nav>

          <div className="tableau-confidentialite">
            <IconeMediTrack nom="confidentialite" />
            <strong>
              {t('Votre santé, votre confidentialité')}
            </strong>
            <p>
              {t('Seules les personnes autorisées peuvent accéder à vos informations.')}
            </p>
          </div>
        </aside>

        {/* PAGE CONTENT: NEVER RESIZED BY THE SIDEBAR */}
        <main className="tableau-contenu">
          {children}
        </main>
      </div>
    </div>
  )
}
