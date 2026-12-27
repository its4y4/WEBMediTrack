import MiseEnPageEspace from './MiseEnPageEspace.jsx'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'
import './TableauDeBord.css'

// Frame of the patient space: the shared layout + the patient's own menu.
// The props are unchanged, so App.jsx, MesMedicaments and ProfilPatient work as before.
export default function EspacePatient({
  utilisateur,
  token,
  pageActive,
  ouvrirTableauDeBord,
  ouvrirPlanning,
  ouvrirTraitements,
  ouvrirMedicaments,
  ouvrirHistorique,
  ouvrirAccompagnants,
  ouvrirProfil,
  deconnexionReussie,
  tailleAffichage = 'grand',
  children,
}) {
  const { t } = useLangue()

  // Grouped by what the patient is looking for; a short description under each link
  const pages = [
    { id: 'tableauDeBord', court: 'Accueil', groupe: 'Aujourd’hui', titre: 'Accueil', description: 'Ce que vous avez à faire aujourd’hui', icone: 'accueil', ouvrir: ouvrirTableauDeBord },
    { id: 'planning', court: 'Planning', groupe: 'Aujourd’hui', titre: 'Mon planning', description: 'Vos prises de la semaine', icone: 'calendrier', ouvrir: ouvrirPlanning },
    { id: 'traitements', court: 'Traitements', groupe: 'Mon traitement', titre: 'Mes traitements', description: 'Horaires et durées', icone: 'traitements', ouvrir: ouvrirTraitements },
    { id: 'medicaments', court: 'Stock', groupe: 'Mon traitement', titre: 'Mes médicaments', description: 'Liste et stock', icone: 'medicaments', ouvrir: ouvrirMedicaments },
    { id: 'historique', court: 'Historique', groupe: 'Mon traitement', titre: 'Historique des prises', description: 'Ce qui a été confirmé', icone: 'historique', ouvrir: ouvrirHistorique },
    { id: 'accompagnants', court: 'Proches', groupe: 'Mon compte', titre: 'Mes accompagnants', description: 'Proches autorisés', icone: 'patients', ouvrir: ouvrirAccompagnants },
    { id: 'profil', court: 'Profil', groupe: 'Mon compte', titre: 'Mon profil', description: 'Informations et préférences', icone: 'profil', ouvrir: ouvrirProfil },
  ].filter((page) => page.ouvrir)

  return (
    <MiseEnPageEspace
      utilisateur={utilisateur}
      token={token}
      role="patient"
      // "Standard" size: the same compact density as the tutor (DensiteAccompagnement.css)
      densite={tailleAffichage === 'standard' ? 'compacte' : undefined}
      titreEspace="Espace patient"
      libelleCompte="Compte patient"
      navigation={pages}
      pageActive={pageActive}
      ouvrirProfil={ouvrirProfil}
      // Low-stock notification -> "Voir" opens Mes médicaments
      ouvrirNotification={(notification) => {
        if (notification.kind === 'low_stock') ouvrirMedicaments?.()
      }}
      deconnexionReussie={deconnexionReussie}
      piedNavigation={(
        <div className="tableau-confidentialite">
          <IconeMediTrack nom="confidentialite" />
          <strong>{t('Votre santé, votre confidentialité')}</strong>
          <p>{t('Seules les personnes autorisées peuvent accéder à vos informations.')}</p>
        </div>
      )}
    >
      {children}
    </MiseEnPageEspace>
  )
}
