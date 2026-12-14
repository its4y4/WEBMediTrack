import BoutonDeconnexion from './BoutonDeconnexion.jsx'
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
  const notificationsSurLaPage = pageActive === 'tableauDeBord' && afficherLienNotifications
  const pages = [
    { id: 'tableauDeBord', titre: 'Tableau de bord', court: 'Accueil', ouvrir: ouvrirTableauDeBord },
    { id: 'traitements', titre: 'Mes traitements', court: 'Traitements', ouvrir: ouvrirTraitements },
    { id: 'medicaments', titre: 'Mes médicaments', court: 'Stock', ouvrir: ouvrirMedicaments },
    { id: 'historique', titre: 'Historique des prises', court: 'Historique', ouvrir: ouvrirHistorique },
    { id: 'profil', titre: 'Mon profil', court: 'Profil', ouvrir: ouvrirProfil },
  ]

  return (
    <div className="tableau-de-bord" id="haut-espace-patient">
      <header className="tableau-entete">
        <strong className="tableau-marque">MediTrack</strong>
        <div className="tableau-compte">
          <SelecteurLangue />
          <a
            href="#tableau-notifications"
            onClick={notificationsSurLaPage ? undefined : ouvrirNotifications}
          >
            {t('Notifications')}
          </a>

          <button
            className="tableau-bouton-profil"
            type="button"
            onClick={ouvrirProfil}
            aria-label={t('Ouvrir mon profil')}
          >
            <bdi>{utilisateur.name}</bdi>
          </button>

          <BoutonDeconnexion
            token={token}
            deconnexionReussie={deconnexionReussie}
          />
        </div>
      </header>

      <div className="tableau-disposition">
        <nav className="tableau-menu" aria-label={t('Navigation de l’espace patient')}>
          {pages.map(({ id, titre, court, ouvrir }) => {
            const libelle = (
              <>
                <span className="tableau-libelle-complet">{t(titre)}</span>
                <span className="tableau-libelle-court">{t(court)}</span>
              </>
            )

            return id === pageActive ? (
              <a key={id} href="#haut-espace-patient" aria-current="page">{libelle}</a>
            ) : (
              <button key={id} type="button" onClick={ouvrir}>{libelle}</button>
            )
          })}
        </nav>

        <div className="tableau-contenu">{children}</div>
      </div>
    </div>
  )
}
