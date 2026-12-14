import BoutonDeconnexion from './BoutonDeconnexion.jsx'
import { AvatarMediTrack, IconeMediTrack, LogoMediTrack } from './IdentiteMediTrack.jsx'
import { SelecteurLangue } from './LangueMediTrack.jsx'
import { utiliserLangue } from './langue.js'
import './TableauDeBord.css'

export default function EspacePatient({
  utilisateur,
  token,
  pageActive,
  ouvrirTableauDeBord,
  ouvrirTraitements,
  ouvrirMedicaments,
  ouvrirHistorique,
  ouvrirProfil,
  ouvrirNotifications,
  deconnexionReussie,
  afficherLienNotifications,
  children,
}) {
  const { t } = utiliserLangue()
  const notificationsSurLaPage = afficherLienNotifications
    && ['tableauDeBord', 'notifications'].includes(pageActive)
  const nom = utilisateur.name?.trim() ?? ''
  const pages = [
    { id: 'tableauDeBord', titre: 'Tableau de bord', court: 'Accueil', icone: 'tableau', ouvrir: ouvrirTableauDeBord },
    { id: 'traitements', titre: 'Mes traitements', court: 'Traitements', icone: 'traitements', ouvrir: ouvrirTraitements },
    { id: 'medicaments', titre: 'Mes médicaments', court: 'Stock', icone: 'medicaments', ouvrir: ouvrirMedicaments },
    { id: 'notifications', titre: 'Notifications', court: 'Alertes', icone: 'notifications' },
    { id: 'historique', titre: 'Historique des prises', icone: 'horloge', ouvrir: ouvrirHistorique },
    { id: 'profil', titre: 'Mon profil', court: 'Profil', icone: 'profil', ouvrir: ouvrirProfil },
  ]

  function naviguerDepuisCompte(event, ouvrir) {
    event.currentTarget.closest('details').open = false
    ouvrir()
  }

  return (
    <div className="tableau-de-bord" id="haut-espace-patient">
      <header className="tableau-entete">
        <LogoMediTrack />
        <div className="tableau-compte">
          <a
            className="tableau-notifications-lien"
            href="#tableau-notifications"
            onClick={notificationsSurLaPage ? undefined : ouvrirNotifications}
          >
            <IconeMediTrack nom="notifications" />
            {t('Notifications')}
          </a>

          <details className="tableau-menu-compte">
            <summary aria-label={t('Menu du compte')}>
              <AvatarMediTrack nom={nom} />
              <span className="tableau-identite-compte">
                <bdi>{nom}</bdi>
                <span>{t('Compte patient')}</span>
              </span>
            </summary>
            <div className="tableau-options-compte">
              <button type="button" onClick={(event) => naviguerDepuisCompte(event, ouvrirProfil)}>
                {t('Mon profil')}
              </button>
              <button type="button" onClick={(event) => naviguerDepuisCompte(event, ouvrirHistorique)}>
                {t('Historique des prises')}
              </button>
              <SelecteurLangue />
              <BoutonDeconnexion token={token} deconnexionReussie={deconnexionReussie} />
            </div>
          </details>
        </div>
      </header>

      <div className="tableau-disposition">
        <aside className="tableau-barre-laterale">
          <p className="tableau-menu-titre">{t('Espace patient')}</p>
          <nav className="tableau-menu" aria-label={t('Navigation de l’espace patient')}>
            {pages.map(({ id, titre, court, icone, ouvrir }) => {
              const actif = id === pageActive
              const classe = id === 'historique' ? 'tableau-lien-historique' : undefined
              const libelle = (
                <>
                  <IconeMediTrack nom={icone} />
                  <span className="tableau-libelle-complet">{t(titre)}</span>
                  {court && <span className="tableau-libelle-court">{t(court)}</span>}
                </>
              )

              if (id === 'notifications') {
                return (
                  <a
                    key={id}
                    href="#tableau-notifications"
                    onClick={notificationsSurLaPage ? undefined : ouvrirNotifications}
                    aria-current={actif ? 'page' : undefined}
                  >
                    {libelle}
                  </a>
                )
              }

              return actif ? (
                <a key={id} className={classe} href="#haut-espace-patient" aria-current="page">{libelle}</a>
              ) : (
                <button key={id} className={classe} type="button" onClick={ouvrir}>{libelle}</button>
              )
            })}
          </nav>
          <div className="tableau-confidentialite">
            <IconeMediTrack nom="confidentialite" />
            <strong>{t('Votre santé, votre confidentialité')}</strong>
            <p>{t('Seules les personnes autorisées peuvent accéder à vos informations.')}</p>
          </div>
        </aside>

        <div className="tableau-contenu">{children}</div>
      </div>
    </div>
  )
}
