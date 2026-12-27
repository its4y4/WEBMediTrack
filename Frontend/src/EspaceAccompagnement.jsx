import { useCallback, useEffect, useState } from 'react'
import MiseEnPageEspace from './MiseEnPageEspace.jsx'
import SuiviPatients from './SuiviPatients.jsx'
import AccueilAccompagnement from './AccueilAccompagnement.jsx'
import InvitationsAccompagnement from './InvitationsAccompagnement.jsx'
import { appelerCareLinks } from './apiAccompagnants.js'
import BoutonDeconnexion from './BoutonDeconnexion.jsx'
import ParametresProfil from './ParametresProfil.jsx'
import { groupesDuCompte } from './groupesCompte.jsx'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'
import './TableauDeBord.css'
import './EspaceAccompagnement.css'
import './Accompagnement.css'
import './DensiteAccompagnement.css'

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
  // Tutor: invitations waiting for an answer (badge in the menu + banner on the home page)
  const [invitationsEnAttente, setInvitationsEnAttente] = useState(0)
  const compterInvitations = useCallback(async () => {
    if (role !== 'tutor') return
    const resultat = await appelerCareLinks(token)
    if (resultat.ok && Array.isArray(resultat.donnees?.data?.links)) {
      setInvitationsEnAttente(resultat.donnees.data.links.filter((lien) => lien.status === 'pending').length)
    }
  }, [token, role])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    compterInvitations()
    window.addEventListener('meditrack:invitation-answered', compterInvitations)
    window.addEventListener('meditrack:push-received', compterInvitations)
    return () => {
      window.removeEventListener('meditrack:invitation-answered', compterInvitations)
      window.removeEventListener('meditrack:push-received', compterInvitations)
    }
  }, [compterInvitations])

  // "Voir" in the bell: an invitation -> the Invitations page (the sender is not
  // followed yet); an alert or a dose -> that person's file (on the alert if any)
  const ouvrirNotification = (notification) => {
    const invitation = notification.kind === 'care_link_invited' || notification.actions?.includes('view_invitation')
    if (invitation && role === 'tutor') {
      setPage('invitations')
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
          description: role === 'supervisor' ? 'Alertes à examiner et suivi du jour' : 'Votre suivi du jour',
          icone: 'accueil',
          ouvrir: () => setPage('accueil'),
        },
        {
          id: 'patients',
          // A tutor is usually a relative, not a professional: "personnes accompagnées"
          titre: role === 'supervisor' ? 'Dossiers des patients' : 'Personnes accompagnées',
          court: role === 'supervisor' ? 'Dossiers' : 'Proches',
          description: role === 'supervisor' ? 'Prises, historique et alertes' : 'Prises du jour et historique',
          icone: 'patients',
          ouvrir: ouvrirPatients,
        },
        ...(role === 'tutor' ? [{
          id: 'invitations',
          titre: 'Invitations',
          court: 'Invitations',
          description: 'Accepter ou refuser',
          icone: 'notifications',
          badge: invitationsEnAttente,
          ouvrir: () => setPage('invitations'),
        }] : []),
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
          invitationsEnAttente={invitationsEnAttente}
          ouvrirInvitations={() => setPage('invitations')}
        />
      )}

      {role && page === 'patients' && (
        <section className="accompagnement-page mt-zone-titres">
          <div className="acc-entete">
            <h1 className="acc-titre">{t(role === 'supervisor' ? 'Dossiers des patients' : 'Personnes accompagnées')}</h1>
            <p className="acc-resume">{t(role === 'supervisor'
              ? 'Consultez le suivi des patients qui vous sont affectés et examinez leurs alertes.'
              : 'Consultez le suivi des personnes qui vous ont invité à les accompagner.')}</p>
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

      {role === 'tutor' && page === 'invitations' && (
        <section className="accompagnement-page mt-zone-titres">
          <div className="acc-entete">
            <h1 className="acc-titre">{t('Invitations')}</h1>
            <p className="acc-resume">{t('Les personnes qui vous invitent à les accompagner. Vous voyez ce qu’elles vous autorisent à faire avant de répondre.')}</p>
          </div>
          <InvitationsAccompagnement
            token={token}
            afficherGestion={false}
            afficherVide
            changement={() => {
              compterInvitations()
              window.dispatchEvent(new Event('meditrack:invitation-answered'))
            }}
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
