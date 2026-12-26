import { SectionExport, SectionSuppression } from './DonneesCompte.jsx'
import { SectionInformations, SectionMotDePasse, SectionNotifications } from './ProfilCompte.jsx'

/*
 * The sections of "Mon profil", grouped like a settings page (see ParametresProfil):
 *   Votre compte  : informations personnelles, mot de passe
 *   Préférences   : (patient: affichage) + notifications du navigateur
 *   Confidentialité (patient only): accès à vos informations
 *   Vos données   : télécharger mes données, supprimer mon compte
 */

/**
 * The groups of sections shared by the 3 roles.
 * preferences / confidentialite: extra sections of the patient page.
 */
export function groupesDuCompte({
  token,
  utilisateur,
  mettreAJourUtilisateur,
  compteSupprime,
  preferences = [],
  confidentialite = [],
}) {
  const role = String(utilisateur?.role ?? '').toLowerCase()

  return [
    {
      titre: 'Votre compte',
      sections: [
        {
          id: 'informations',
          titre: 'Informations personnelles',
          resume: 'Nom, téléphone et langue de l’application',
          icone: 'profil',
          contenu: <SectionInformations token={token} utilisateur={utilisateur} mettreAJourUtilisateur={mettreAJourUtilisateur} />,
        },
        {
          id: 'mot-de-passe',
          titre: 'Mot de passe',
          resume: 'Changer votre mot de passe',
          icone: 'confidentialite',
          contenu: <SectionMotDePasse token={token} />,
        },
      ],
    },
    {
      titre: 'Préférences',
      sections: [
        ...preferences,
        {
          id: 'notifications',
          titre: 'Notifications du navigateur',
          resume: 'Rappels même quand MediTrack est fermé',
          icone: 'notifications',
          contenu: <SectionNotifications token={token} utilisateur={utilisateur} />,
        },
      ],
    },
    ...(confidentialite.length > 0 ? [{ titre: 'Confidentialité', sections: confidentialite }] : []),
    {
      titre: 'Vos données',
      sections: [
        {
          id: 'export',
          titre: 'Télécharger mes données',
          resume: 'Un document PDF avec tout votre suivi',
          icone: 'telecharger',
          contenu: <SectionExport token={token} />,
        },
        {
          id: 'suppression',
          titre: 'Supprimer mon compte',
          resume: role === 'supervisor' ? 'Géré par l’administrateur' : 'Définitif : toutes vos données sont effacées',
          icone: 'corbeille',
          danger: true,
          contenu: <SectionSuppression token={token} utilisateur={utilisateur} role={role} compteSupprime={compteSupprime} />,
        },
      ],
    },
  ]
}
