import { useState } from 'react'
import MiseEnPageEspace from './MiseEnPageEspace.jsx'
import SuiviPatients from './SuiviPatients.jsx'
import AccueilAccompagnement from './AccueilAccompagnement.jsx'
import BoutonDeconnexion from './BoutonDeconnexion.jsx'
import ParametresProfil from './ParametresProfil.jsx'
import { groupesDuCompte } from './groupesCompte.jsx'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'
import './TableauDeBord.css'
import './EspaceAccompagnement.css'
import './Accompagnement.css'

const titresParRole = {
  tutor: 'Espace tuteur',
  supervisor: 'Espace superviseur',
}

const comptesParRole = {
  tutor: 'Compte tuteur',
  supervisor: 'Compte superviseur',
}

export default function EspaceAccompagnement({
  utilisateur,
  token,
  role,
  message,
  deconnexionReussie,
  mettreAJourUtilisateur,
  compteSupprime,
}) {
  const { t } = useLangue()
  const [page, setPage] = useState('accueil')
  // File opened from the home page: { id, alerte?, vue?, n } ("n" reopens even the same file)
  const [cible, setCible] = useState({ id: null, n: 0 })

  const ouvrirPatients = () => {
    setCible((precedente) => ({ id: null, n: precedente.n + 1 }))
    setPage('patients')
  }
  const ouvrirPatient = (id, options = {}) => {
    setCible((precedente) => ({ id, alerte: options.alerte ?? null, vue: options.vue ?? null, n: precedente.n + 1 }))
    setPage('patients')
  }
  // Home page: "n" increases to scroll to the invitations (from a notification)
  const [versInvitations, setVersInvitations] = useState(0)

  // "Voir" in the bell: invitation -> the invitations on the home page;
  // alert / dose -> that patient's file (on the alert when there is one)
  const ouvrirNotification = (notification) => {
    if (notification.actions?.includes('view_invitation')) {
      setPage('accueil')
      setVersInvitations((valeur) => valeur + 1)
      return
    }
    if (notification.patient_id) {
      ouvrirPatient(notification.patient_id, { alerte: notification.alert_id ?? null })
      return
    }
    ouvrirPatients()
  }

  // Each role keeps its own menu. The supervisor has fewer pages, but the same
  // sidebar, so moving between the spaces stays predictable.
  const navigation = role
    ? [
        {
          id: 'accueil',
          titre: 'Accueil',
          court: 'Accueil',
          description: role === 'supervisor' ? 'Alertes à examiner et suivi du jour' : 'Vos patients et vos invitations',
          icone: 'accueil',
          ouvrir: () => setPage('accueil'),
        },
        {
          id: 'patients',
          titre: role === 'supervisor' ? 'Dossiers des patients' : 'Suivi des patients',
          court: role === 'supervisor' ? 'Dossiers' : 'Patients',
          description: role === 'supervisor' ? 'Prises, historique et alertes' : 'Prises du jour et historique',
          icone: 'patients',
          ouvrir: ouvrirPatients,
        },
        { id: 'profil', court: 'Profil', titre: 'Mon profil', description: 'Vos informations', icone: 'profil', ouvrir: () => setPage('profil') },
      ]
    : []

  return (
    <MiseEnPageEspace
      utilisateur={utilisateur}
      token={token}
      role={role}
      titreEspace={titresParRole[role] ?? 'MediTrack'}
      libelleCompte={comptesParRole[role] ?? 'Mon profil'}
      navigation={navigation}
      pageActive={page}
      ouvrirProfil={role ? () => setPage('profil') : undefined}
      ouvrirPatients={ouvrirPatients}
      ouvrirNotification={ouvrirNotification}
      deconnexionReussie={deconnexionReussie}
      piedNavigation={(
        <div className="tableau-confidentialite">
          <IconeMediTrack nom="confidentialite" />
          <strong>{t('Confidentialité')}</strong>
          <p>
            {t(role === 'supervisor'
              ? 'Vous ne voyez que les patients qui vous sont affectés.'
              : 'Les informations de suivi sont accessibles selon les autorisations accordées par chaque patient.')}
          </p>
        </div>
      )}
    >
      {message && <p className="mt-alerte" role="status">{t(message)}</p>}

      {role && page === 'accueil' && (
        <AccueilAccompagnement
          token={token}
          utilisateur={utilisateur}
          role={role}
          ouvrirPatient={ouvrirPatient}
          versInvitations={versInvitations}
        />
      )}

      {role && page === 'patients' && (
        <section className="accompagnement-page mt-zone-titres">
          <div className="acc-entete">
            <h1 className="acc-titre">{t(role === 'supervisor' ? 'Dossiers des patients' : 'Suivi des patients')}</h1>
            <p className="acc-resume">{t(role === 'supervisor'
              ? 'Consultez le suivi des patients qui vous sont affectés et examinez leurs alertes.'
              : 'Consultez les patients que vous êtes autorisé à accompagner.')}</p>
          </div>
          <SuiviPatients
            key={`${role}-${cible.n}`}
            token={token}
            role={role}
            patientInitial={cible.id}
            alerteCible={cible.alerte}
            vueInitiale={role === 'tutor' ? cible.vue : null}
          />
        </section>
      )}

      {role && page === 'profil' && (
        <div className="profil-page-v2 mt-zone">
          <header className="profil-entete-v2">
            <h1>{t('Mon profil')}</h1>
            <p>{t('Gérez votre compte, vos préférences et vos données.')}</p>
          </header>
          <ParametresProfil
            utilisateur={utilisateur}
            groupes={groupesDuCompte({ token, utilisateur, mettreAJourUtilisateur, compteSupprime })}
            pied={<div className="compte-deconnexion"><BoutonDeconnexion token={token} deconnexionReussie={deconnexionReussie} /></div>}
          />
        </div>
      )}
    </MiseEnPageEspace>
  )
}
