import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import BoutonDeconnexion from './BoutonDeconnexion.jsx'
import ClocheNotifications from './ClocheNotifications.jsx'
import './DensiteAccompagnement.css'
import { AvatarMediTrack, IconeMediTrack, LogoMediTrack } from './IdentiteMediTrack.jsx'
import { SelecteurLangue } from './LangueMediTrack.jsx'
import { useLangue } from './langue.js'
import './MiseEnPageEspace.css'

/*
 * Shared frame of the 3 spaces (patient, tutor, supervisor).
 *   - Header: (☰), logo, language, bell, round avatar with initials.
 *   - Navigation, adapted to the screen:
 *       computer (1100px+) : sidebar always visible, full labels and groups;
 *       tablet (720-1099px): narrow rail always visible (icon + short label),
 *                            ☰ opens the full panel with the descriptions;
 *       phone (< 720px)    : ☰ opens the panel.
 *     The panel closes with a click outside, its ✕ button or Escape;
 *     while it is open the page behind does not scroll (no double scrollbar).
 * Each space passes its OWN menu (and keeps its permissions):
 *   navigation : [{ id, titre, court, description?, icone, ouvrir, groupe? }]
 */

function useEcran(requete) {
  return useSyncExternalStore(
    (changement) => {
      const media = window.matchMedia(requete)
      media.addEventListener('change', changement)
      return () => media.removeEventListener('change', changement)
    },
    () => window.matchMedia(requete).matches,
    () => true
  )
}

export default function MiseEnPageEspace({
  utilisateur,
  token,
  role,
  titreEspace,
  libelleCompte,
  navigation = [],
  pageActive,
  ouvrirProfil,
  ouvrirPatients,
  ouvrirNotification,
  densite,
  deconnexionReussie,
  piedNavigation = null,
  children,
}) {
  const { t } = useLangue()
  const [menuOuvert, setMenuOuvert] = useState(false)
  const [profilOuvert, setProfilOuvert] = useState(false)
  const profilRef = useRef(null)
  const boutonMenuRef = useRef(null)
  const panneauRef = useRef(null)
  const nom = utilisateur?.name?.trim() ?? ''
  const avecNavigation = navigation.length > 0
  const bureau = useEcran('(min-width: 1100px)')
  const tablette = useEcran('(min-width: 720px)')
  const mode = bureau ? 'complet' : tablette ? 'rail' : 'tiroir'
  const panneauOuvert = menuOuvert && mode !== 'complet'

  // Browser tab title: "Mes traitements · MediTrack" (helps with many tabs and screen readers)
  const titrePage = navigation.find(({ id }) => id === pageActive)?.titre
    ?? (pageActive === 'profil' ? 'Mon profil' : null)
  useEffect(() => {
    document.title = titrePage ? `${t(titrePage)} · MediTrack` : 'MediTrack'
  }, [titrePage, t])

  function fermerMenu({ rendreFocus = true } = {}) {
    setMenuOuvert(false)
    if (rendreFocus) boutonMenuRef.current?.focus()
  }

  // Escape closes the open panel / menu; a click outside closes the profile menu
  useEffect(() => {
    function fermerProfilExterieur(event) {
      if (profilRef.current && !profilRef.current.contains(event.target)) {
        setProfilOuvert(false)
      }
    }

    function fermerAvecEchap(event) {
      if (event.key !== 'Escape') return
      setProfilOuvert(false)
      setMenuOuvert((ouvert) => {
        if (ouvert) boutonMenuRef.current?.focus()
        return false
      })
    }

    document.addEventListener('pointerdown', fermerProfilExterieur)
    document.addEventListener('keydown', fermerAvecEchap)
    return () => {
      document.removeEventListener('pointerdown', fermerProfilExterieur)
      document.removeEventListener('keydown', fermerAvecEchap)
    }
  }, [])

  // While the panel is open: the page behind stays still, the focus goes into the panel
  useEffect(() => {
    if (!panneauOuvert) return undefined

    const ancienDebordement = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panneauRef.current?.querySelector('[aria-current="page"], .mt-nav-element')?.focus()

    return () => {
      document.body.style.overflow = ancienDebordement
    }
  }, [panneauOuvert])

  // One link of the menu, drawn as: 'panneau' (title + description), 'barre' (title), 'rail' (icon + short label)
  function lien({ id, titre, court, description, icone, ouvrir, badge = 0 }, forme) {
    const actif = id === pageActive
    return (
      <button
        type="button"
        className="mt-nav-element"
        aria-current={actif ? 'page' : undefined}
        aria-label={forme === 'rail' ? t(titre) : undefined}
        onClick={() => naviguer(ouvrir)}
      >
        <span className="mt-nav-icone"><IconeMediTrack nom={icone} /></span>
        {forme === 'rail' ? (
          <span className="mt-nav-court" aria-hidden="true">{t(court ?? titre)}</span>
        ) : (
          <span className="mt-nav-textes">
            <span className="mt-nav-libelle">{t(titre)}</span>
            {forme === 'panneau' && description && <span className="mt-nav-description">{t(description)}</span>}
          </span>
        )}
        {badge > 0 && (
          <span className="mt-nav-badge" aria-label={t('{nombre} en attente', { nombre: badge })}>{badge}</span>
        )}
        {/* In the panel the words "Vous êtes ici" are added; in the sidebar the filled item is enough (aria-current) */}
        {actif && forme === 'panneau' && <span className="mt-nav-ici">{t('Vous êtes ici')}</span>}
      </button>
    )
  }

  // Small group headings ("Mon traitement"…) above the first link of each group
  const listeLiens = (forme) => navigation.map((element, index) => {
    const titreGroupe = forme !== 'rail' && element.groupe
      && (index === 0 || navigation[index - 1].groupe !== element.groupe) ? element.groupe : null
    return (
      <div key={element.id} className="mt-nav-bloc">
        {titreGroupe && <p className="mt-nav-groupe">{t(titreGroupe)}</p>}
        {lien(element, forme)}
      </div>
    )
  })

  function naviguer(ouvrir) {
    fermerMenu({ rendreFocus: false })
    setProfilOuvert(false)
    ouvrir?.()
    // New page: start reading from the top
    window.scrollTo({ top: 0 })
    document.getElementById('contenu-principal')?.focus({ preventScroll: true })
  }

  return (
    <div className="mt-app tableau-de-bord" data-role={role ?? 'aucun'} data-densite={densite} data-navigation={avecNavigation ? mode : 'aucune'}>
      <a className="mt-lien-evitement" href="#contenu-principal">{t('Aller au contenu principal')}</a>

      <header className="mt-entete">
        <div className="mt-entete-gauche">
          {avecNavigation && mode !== 'complet' && (
            <button
              ref={boutonMenuRef}
              type="button"
              className="mt-bouton-menu"
              onClick={() => {
                setMenuOuvert(true)
                setProfilOuvert(false)
              }}
              aria-label={t('Ouvrir le menu')}
              aria-expanded={panneauOuvert}
              aria-controls="mt-navigation"
            >
              <span className="mt-hamburger" aria-hidden="true">
                <span /><span /><span />
              </span>
            </button>
          )}
          <LogoMediTrack />
        </div>

        <div className="mt-entete-actions">
          <div className="mt-entete-langue">
            <SelecteurLangue />
          </div>

          <ClocheNotifications
            token={token}
            role={role}
            ouvrirPatients={ouvrirPatients}
            ouvrirNotification={ouvrirNotification}
            idUtilisateur={utilisateur?.id}
          />

          <div className="mt-profil" ref={profilRef}>
            <button
              type="button"
              className="mt-profil-bouton"
              onClick={() => {
                setProfilOuvert((ouvert) => !ouvert)
                setMenuOuvert(false)
              }}
              aria-label={t('Ouvrir le menu du profil')}
              aria-expanded={profilOuvert}
              aria-haspopup="menu"
            >
              <AvatarMediTrack nom={nom} />
            </button>

            {profilOuvert && (
              <div className="mt-profil-menu" role="menu">
                <div className="mt-profil-identite">
                  <AvatarMediTrack nom={nom} />
                  <div>
                    <strong><bdi>{nom}</bdi></strong>
                    <span>{t(libelleCompte)}</span>
                  </div>
                </div>
                {ouvrirProfil && (
                  <button type="button" role="menuitem" onClick={() => naviguer(ouvrirProfil)}>
                    <IconeMediTrack nom="profil" />
                    <span>{t('Mon profil')}</span>
                  </button>
                )}
                <div className="mt-profil-deconnexion">
                  <BoutonDeconnexion token={token} deconnexionReussie={deconnexionReussie} />
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="mt-corps">
        {/* Always-visible navigation: sidebar (computer) or rail (tablet) */}
        {avecNavigation && mode !== 'tiroir' && (
          <aside className="mt-barre" data-forme={mode === 'complet' ? 'barre' : 'rail'} aria-label={t(titreEspace)}>
            {mode === 'complet' && <p className="mt-barre-titre">{t(titreEspace)}</p>}
            <nav className="mt-nav">{listeLiens(mode === 'complet' ? 'barre' : 'rail')}</nav>
            {mode === 'complet' && piedNavigation && <div className="mt-barre-pied">{piedNavigation}</div>}
          </aside>
        )}

        <main id="contenu-principal" className="mt-contenu tableau-contenu" tabIndex={-1}>
          {children}
        </main>
      </div>

      {/* Panel opened by ☰ (tablet and phone) */}
      {avecNavigation && mode !== 'complet' && (
        <>
          <div
            className="mt-voile"
            data-visible={panneauOuvert}
            aria-hidden="true"
            onClick={() => fermerMenu()}
          />

          <aside
            id="mt-navigation"
            ref={panneauRef}
            className="mt-panneau"
            data-ouvert={panneauOuvert}
            aria-hidden={!panneauOuvert}
            aria-label={t(titreEspace)}
            inert={!panneauOuvert}
          >
            <div className="mt-panneau-haut">
              <div className="mt-panneau-identite">
                <AvatarMediTrack nom={nom} />
                <div>
                  <strong><bdi>{nom}</bdi></strong>
                  <span>{t(titreEspace)}</span>
                </div>
              </div>
              <button
                type="button"
                className="mt-panneau-fermer"
                onClick={() => fermerMenu()}
                aria-label={t('Fermer le menu')}
              >
                <IconeMediTrack nom="fermer" />
              </button>
            </div>

            <nav className="mt-nav">{listeLiens('panneau')}</nav>

            {piedNavigation && <div className="mt-panneau-pied">{piedNavigation}</div>}
          </aside>
        </>
      )}
    </div>
  )
}
