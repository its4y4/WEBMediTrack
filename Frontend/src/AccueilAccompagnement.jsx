import { useEffect, useRef, useState } from 'react'
import InvitationsAccompagnement from './InvitationsAccompagnement.jsx'
import { AvatarMediTrack, IconeMediTrack } from './IdentiteMediTrack.jsx'
import { appelerCareLinks } from './apiAccompagnants.js'
import { estRepondable, etatPrise, horlogeServeur, libellesEtat } from './etatPrise.js'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'
import './Accompagnement.css'

/*
 * Home of the tutor and of the supervisor:
 *   - both       : 4 tiles with TODAY's real numbers (patients, confirmed doses,
 *                  open alerts, doses waiting for an answer)
 *   - tutor      : 1. invitations (when there are some), 2. one card per patient
 *                  (today's progress, facts, next dose, the permissions the patient
 *                  granted, "stop accompanying"), 3. "Alertes prioritaires" for all
 *                  patients + "Planning du jour" (every patient's doses, by time);
 *   - supervisor : 1. the queue of open alerts ("Examiner" opens the file ON that
 *                  alert), 2. a compact overview where a row opens the file.
 * Patients are described with FACTS ("1 prise sans réponse", "Stock épuisé"),
 * never with a judgment such as "à surveiller": MediTrack makes no medical assessment.
 * Data: existing routes only — the patient list, each patient's file
 * (/accompagnement/patients/{id}, permissions applied by Laravel) and, for the
 * tutor, his own care links (/care-links) to stop an accompaniment.
 */

const urlPatients = `${urlApi}/accompagnement/patients`
const MAX_FICHES = 20

const typesAlerte = {
  missed_dose: 'Prise non confirmée',
  repeated_missed_doses: 'Oublis répétés',
  low_stock: 'Stock faible',
}
const gravites = { critical: 'Critique', warning: 'Avertissement', info: 'Information' }
const ordreGravite = { critical: 0, warning: 2, info: 4 }
// Order of the cards: patients who need an answer first (no label shown: see faitPrincipal)
const niveaux = { urgent: { ordre: 0 }, attention: { ordre: 1 }, ok: { ordre: 2 }, inconnu: { ordre: 3 } }
const droitsPossibles = [
  { cle: 'can_confirm_doses', libelle: 'Confirmer ses prises' },
  { cle: 'can_manage_medications', libelle: 'Ajouter et modifier ses médicaments' },
  { cle: 'can_manage_stock', libelle: 'Ajouter du stock (nouvelle boîte)' },
  { cle: 'can_manage_treatments', libelle: 'Saisir et modifier ses traitements' },
]

const estOuverte = (alerte) => alerte.status === 'new' || alerte.status === 'reviewed'

// The one fact shown on a patient's card or row, most important first
function faitPrincipal(patient) {
  if (patient.niveau === 'inconnu') return { niveau: 'inconnu', texte: 'Suivi indisponible' }
  if (patient.sansReponse.length > 0) {
    return { niveau: 'urgent', texte: '{nombre} prise(s) sans réponse', valeurs: { nombre: patient.sansReponse.length } }
  }
  if (patient.alertesOuvertes.some((alerte) => alerte.type === 'low_stock' && alerte.severity === 'critical')) {
    return { niveau: 'urgent', texte: 'Stock épuisé' }
  }
  if (patient.aConfirmer.length > 0) {
    return { niveau: 'attention', texte: '{nombre} prise(s) à confirmer', valeurs: { nombre: patient.aConfirmer.length } }
  }
  if (patient.alertesOuvertes.length > 0) {
    return { niveau: 'attention', texte: '{nombre} alerte(s) ouverte(s)', valeurs: { nombre: patient.alertesOuvertes.length } }
  }
  if (patient.total > 0 && patient.confirmees === patient.total) return { niveau: 'ok', texte: 'Toutes les prises confirmées' }
  if (patient.total === 0) return { niveau: 'ok', texte: 'Aucune prise prévue aujourd’hui' }
  return { niveau: 'ok', texte: 'Aucune alerte ouverte' }
}

function Fait({ patient }) {
  const { t } = useLangue()
  const fait = faitPrincipal(patient)
  return <span className="acc-niveau" data-niveau={fait.niveau}>{t(fait.texte, fait.valeurs)}</span>
}

function resumerPatient(patient, fiche, horloge) {
  if (!fiche) return { ...patient, niveau: 'inconnu', alertesOuvertes: [], prises: [] }

  const planning = Array.isArray(fiche.planning) ? fiche.planning : null
  const alertes = Array.isArray(fiche.alertes) ? fiche.alertes : []
  const prises = planning ?? []
  const aConfirmer = prises.filter((prise) => prise.status === 'pending' && estRepondable(prise, horloge))
  const sansReponse = prises.filter((prise) => prise.status === 'missed')
  const alertesOuvertes = alertes.filter(estOuverte)
  const critique = alertesOuvertes.some((alerte) => alerte.severity === 'critical' && alerte.status === 'new')

  return {
    ...patient,
    prises,
    planningVisible: planning !== null,
    total: prises.length,
    confirmees: prises.filter((prise) => prise.status === 'taken').length,
    aConfirmer,
    sansReponse,
    prochaine: prises.find((prise) => etatPrise(prise, horloge) === 'upcoming'),
    alertesOuvertes,
    permissions: fiche.permissions ?? {},
    niveau: critique || sansReponse.length > 0
      ? 'urgent'
      : aConfirmer.length > 0 || alertesOuvertes.some((alerte) => alerte.status === 'new') ? 'attention' : 'ok',
  }
}

function useSuivi(token, role, version) {
  const [etat, setEtat] = useState({ cle: null })
  const cle = `${token}|${role}|${version}`

  useEffect(() => {
    const controleur = new AbortController()
    const options = {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: controleur.signal,
    }

    async function charger() {
      try {
        const [reponse, liens] = await Promise.all([
          fetch(urlPatients, options),
          role === 'tutor' ? appelerCareLinks(token) : Promise.resolve(null),
        ])
        if (!reponse.ok) {
          setEtat({ cle, erreur: reponse.status === 401 ? 'Session expirée. Veuillez vous reconnecter.' : 'Impossible de charger vos patients.' })
          return
        }
        const liste = (await reponse.json())?.data
        if (!Array.isArray(liste)) {
          setEtat({ cle, erreur: 'Impossible de charger vos patients.' })
          return
        }

        const patients = liste.slice(0, MAX_FICHES)
        const fiches = await Promise.all(patients.map(async (patient) => {
          try {
            const reponseFiche = await fetch(`${urlPatients}/${patient.id}`, options)
            return reponseFiche.ok ? (await reponseFiche.json())?.data ?? null : null
          } catch {
            return null
          }
        }))

        if (!controleur.signal.aborted) {
          setEtat({ cle, patients, fiches, liens: liens?.ok ? liens.donnees?.data?.links ?? [] : [] })
        }
      } catch {
        if (!controleur.signal.aborted) setEtat({ cle, erreur: 'Impossible d’obtenir une réponse de Laravel.' })
      }
    }

    charger()
    return () => controleur.abort()
  }, [token, role, cle])

  return etat.cle === cle ? etat : { chargement: true }
}

export default function AccueilAccompagnement({ token, utilisateur, role, ouvrirPatient, versInvitations = 0 }) {
  const { t, locale } = useLangue()
  const [version, setVersion] = useState(0)
  const [maintenant] = useState(() => Date.now())
  const horloge = horlogeServeur(maintenant)
  const etat = useSuivi(token, role, version)
  const superviseur = role === 'supervisor'
  const zoneInvitations = useRef(null)

  // An invitation answered from the bell: reload invitations and patients
  useEffect(() => {
    const recharger = () => setVersion((valeur) => valeur + 1)
    window.addEventListener('meditrack:invitation-answered', recharger)
    return () => window.removeEventListener('meditrack:invitation-answered', recharger)
  }, [])

  // "Voir" on an invitation notification: bring the invitations into view
  useEffect(() => {
    if (versInvitations > 0) {
      zoneInvitations.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      zoneInvitations.current?.querySelector('h2')?.focus?.()
    }
  }, [versInvitations])

  const patients = (etat.patients ?? [])
    .map((patient, index) => resumerPatient(patient, etat.fiches[index], horloge))
    .sort((a, b) => niveaux[a.niveau].ordre - niveaux[b.niveau].ordre || a.name.localeCompare(b.name))

  const dateHeure = (valeur) => valeur
    ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
      .format(new Date(`${String(valeur).replace(' ', 'T').replace(/Z?$/, 'Z')}`))
    : ''

  // Open alerts of all patients, most serious first, then new before reviewed, then most recent
  const alertes = patients
    .flatMap((patient) => patient.alertesOuvertes.map((alerte) => ({ ...alerte, patient })))
    .sort((a, b) => (ordreGravite[a.severity] ?? 5) - (ordreGravite[b.severity] ?? 5)
      || (a.status === 'new' ? 0 : 1) - (b.status === 'new' ? 0 : 1)
      || String(b.created_at).localeCompare(String(a.created_at)))

  // Tutor: alerts + doses that need an answer (an unanswered dose already covered
  // by an open "missed dose" alert of the same patient is not listed twice)
  const aTraiter = superviseur ? [] : [
    ...alertes.map((alerte) => ({
      cle: `alerte-${alerte.id}`,
      ordre: ordreGravite[alerte.severity] ?? 5,
      gravite: alerte.severity,
      patient: alerte.patient,
      type: typesAlerte[alerte.type] ?? alerte.type,
      description: alerte.message !== typesAlerte[alerte.type] ? alerte.message : null,
      medicament: alerte.medication_name,
      date: alerte.created_at,
      ouvrir: () => ouvrirPatient(alerte.patient.id, { alerte: alerte.id }),
    })),
    ...patients.flatMap((patient) => {
      const dejaSignale = patient.alertesOuvertes.some((alerte) => alerte.type === 'missed_dose')
      return [
        ...(dejaSignale ? [] : patient.sansReponse).map((prise) => ({
          cle: `prise-${prise.id}`, ordre: 1, gravite: 'warning', patient,
          type: 'Prise sans réponse', etiquette: 'Sans réponse', medicament: prise.medication_name, date: prise.scheduled_at,
          ouvrir: () => ouvrirPatient(patient.id),
        })),
        ...patient.aConfirmer.map((prise) => ({
          cle: `prise-${prise.id}`, ordre: 3, gravite: 'info', patient,
          type: 'Prise à confirmer', etiquette: 'À confirmer', medicament: prise.medication_name, date: prise.scheduled_at,
          note: patient.permissions?.can_confirm_doses ? 'Vous pouvez la confirmer.' : 'Consultation uniquement.',
          ouvrir: () => ouvrirPatient(patient.id),
        })),
      ]
    }),
  ].sort((a, b) => a.ordre - b.ordre || String(b.date).localeCompare(String(a.date)))

  const aSurveiller = patients.filter((patient) => patient.niveau === 'urgent' || patient.niveau === 'attention')
  const resume = etat.chargement || etat.erreur || patients.length === 0
    ? ''
    : superviseur
      ? t('{alertes} alerte(s) ouverte(s) · {patients} patient(s) suivi(s)', { alertes: alertes.length, patients: patients.length })
      : aSurveiller.length > 0
        ? t('{nombre} patient(s) demandent votre attention aujourd’hui.', { nombre: aSurveiller.length })
        : t('Tout est en ordre pour vos patients aujourd’hui.')

  // Today's numbers (only from the files Laravel sent: nothing estimated)
  const avecPlanning = patients.filter((patient) => patient.planningVisible)
  const totalPrises = avecPlanning.reduce((somme, patient) => somme + patient.total, 0)
  const prisesConfirmees = avecPlanning.reduce((somme, patient) => somme + patient.confirmees, 0)
  const enAttente = avecPlanning.reduce((somme, patient) => somme + patient.aConfirmer.length + patient.sansReponse.length, 0)
  const tuiles = [
    { id: 'patients', icone: 'patients', valeur: patients.length, libelle: superviseur ? 'Patients suivis' : 'Patients accompagnés' },
    {
      id: 'prises', icone: 'confirmee', valeur: `${prisesConfirmees}/${totalPrises}`, libelle: 'Prises confirmées aujourd’hui',
      progression: totalPrises > 0 ? Math.round((prisesConfirmees / totalPrises) * 100) : null,
    },
    { id: 'alertes', icone: 'alerte', valeur: alertes.length, libelle: 'Alertes ouvertes', ton: alertes.length > 0 ? 'attention' : undefined },
    { id: 'attente', icone: 'horloge', valeur: enAttente, libelle: 'Prises en attente de réponse', ton: enAttente > 0 ? 'danger' : undefined },
  ]

  // Every patient's doses of the day, by time
  const planningDuJour = avecPlanning
    .flatMap((patient) => patient.prises.map((prise) => ({ ...prise, patient })))
    .sort((a, b) => String(a.scheduled_at).localeCompare(String(b.scheduled_at)))

  const chargementOuErreur = (
    <>
      {etat.chargement && (
        <div className="acc-chargement" role="status">
          <span className="mt-visuellement-cache">{t('Chargement de vos patients…')}</span>
          <span className="mt-squelette" aria-hidden="true" />
          <span className="mt-squelette" aria-hidden="true" />
        </div>
      )}
      {etat.erreur && <p className="mt-alerte" data-ton="danger" role="alert">{t(etat.erreur)}</p>}
      {!etat.chargement && !etat.erreur && patients.length === 0 && (
        <div className="mt-vide">
          <IconeMediTrack nom="patients" />
          <strong>{t(superviseur ? 'Aucun patient ne vous est affecté pour le moment.' : 'Vous n’accompagnez aucun patient pour le moment.')}</strong>
          <p>{t(superviseur
            ? 'Les affectations sont faites par l’administrateur de MediTrack.'
            : 'Un patient doit vous inviter depuis son espace « Mes accompagnants ».')}</p>
        </div>
      )}
    </>
  )

  return (
    <div className="acc mt-zone" data-role={role}>
      <header className="acc-entete">
        <p className="acc-surtitre">{t(superviseur ? 'Espace superviseur' : 'Espace tuteur')}</p>
        <h1 className="acc-titre">{t('Bonjour,')} <bdi>{utilisateur?.name ?? ''}</bdi></h1>
        {resume && <p className="acc-resume">{resume}</p>}
      </header>

      {!superviseur && (
        <div ref={zoneInvitations} className="acc-invitations" tabIndex={-1}>
          <InvitationsAccompagnement
            key={version}
            token={token}
            afficherGestion={false}
            changement={() => setVersion((valeur) => valeur + 1)}
          />
        </div>
      )}

      {chargementOuErreur}

      {!etat.chargement && !etat.erreur && patients.length > 0 && (
        <ul className="acc-tuiles" aria-label={t('Aujourd’hui')}>
          {tuiles.map((tuile) => (
            <li key={tuile.id} className="acc-tuile" data-ton={tuile.ton}>
              <span className="acc-tuile-icone"><IconeMediTrack nom={tuile.icone} /></span>
              <div>
                <strong>{tuile.valeur}</strong>
                <span>{t(tuile.libelle)}</span>
                {tuile.progression !== null && tuile.progression !== undefined && (
                  <span className="mt-progression" aria-hidden="true"><span style={{ width: `${tuile.progression}%` }} /></span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {!etat.chargement && !etat.erreur && patients.length > 0 && (
        superviseur ? (
          <div className="acc-colonnes">
            {/* ---------- SUPERVISOR A. Alert queue ---------- */}
            <section className="mt-carte acc-bloc" aria-labelledby="acc-file-titre">
              <div className="acc-bloc-entete">
                <h2 id="acc-file-titre" className="mt-carte-titre">{t('Alertes ouvertes')}</h2>
                <span className="acc-compteur" data-vide={alertes.length === 0}>{alertes.length}</span>
              </div>
              {alertes.length === 0 ? (
                <p className="acc-rassurant"><IconeMediTrack nom="confirmee" />{t('Aucune alerte ouverte.')}</p>
              ) : (
                <ul className="acc-file">
                  {alertes.map((alerte) => (
                    <li key={alerte.id} data-gravite={alerte.severity}>
                      <span className="acc-gravite" data-gravite={alerte.severity}>{t(gravites[alerte.severity] ?? alerte.severity)}</span>
                      <div className="acc-file-texte">
                        <p className="acc-file-titre">
                          <strong><bdi>{alerte.patient.name}</bdi></strong>
                          <span> · {t(typesAlerte[alerte.type] ?? alerte.type)}</span>
                        </p>
                        <p>
                          {alerte.message !== typesAlerte[alerte.type] && <>{t(alerte.message)}{alerte.medication_name && ' · '}</>}
                          {alerte.medication_name && <bdi>{alerte.medication_name}</bdi>}
                        </p>
                        <p className="acc-file-meta">
                          <time>{dateHeure(alerte.created_at)}</time>
                          <span className="acc-statut" data-statut={alerte.status}>{t(alerte.status === 'new' ? 'Nouvelle' : 'Examinée')}</span>
                        </p>
                      </div>
                      <button className="mt-btn mt-btn--primaire" type="button" onClick={() => ouvrirPatient(alerte.patient.id, { alerte: alerte.id })}>
                        {t('Examiner')}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* ---------- SUPERVISOR B. Patients monitored (a row opens the general file) ---------- */}
            <section className="mt-carte acc-bloc" aria-labelledby="acc-suivi-titre">
              <h2 id="acc-suivi-titre" className="mt-carte-titre">{t('Patients suivis')}</h2>
              <ul className="acc-suivi">
                {patients.map((patient) => (
                  <li key={patient.id}>
                    <button type="button" onClick={() => ouvrirPatient(patient.id)} data-niveau={patient.niveau}>
                      <span className="acc-suivi-nom">
                        <bdi>{patient.name}</bdi>
                        <Fait patient={patient} />
                      </span>
                      {patient.planningVisible && patient.total > 0 && (
                        <span className="acc-suivi-progression">
                          <span>{t('{confirmees} sur {total} prises confirmées', { confirmees: patient.confirmees, total: patient.total })}</span>
                          <span className="mt-progression" aria-hidden="true">
                            <span style={{ width: `${Math.round((patient.confirmees / patient.total) * 100)}%` }} />
                          </span>
                        </span>
                      )}
                      <span className="acc-suivi-chiffres">
                        <span data-alerte={(patient.sansReponse?.length ?? 0) > 0}>{t('Sans réponse')} : <strong>{patient.sansReponse?.length ?? '—'}</strong></span>
                        <span data-alerte={patient.alertesOuvertes.length > 0}>{t('Alertes ouvertes')} : <strong>{patient.alertesOuvertes.length}</strong></span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        ) : (
          <>
            {/* ---------- TUTOR A. My patients (first) ---------- */}
            <section aria-labelledby="acc-cartes-titre">
              <h2 id="acc-cartes-titre" className="acc-section-titre">{t('Mes patients')}</h2>
              <ul className="acc-cartes">
                {patients.map((patient) => (
                  <CartePatient
                    key={patient.id}
                    patient={patient}
                    lien={etat.liens?.find((lien) => lien.status === 'active'
                      && (lien.patient?.id === patient.id || (lien.patient?.id == null && lien.patient?.name === patient.name)))}
                    token={token}
                    ouvrirPatient={ouvrirPatient}
                    recharger={() => setVersion((valeur) => valeur + 1)}
                  />
                ))}
              </ul>
            </section>

            <div className="acc-colonnes acc-colonnes--tuteur">
              {/* ---------- TUTOR B. Priority alerts (all patients) ---------- */}
              <section className="mt-carte acc-bloc" aria-labelledby="acc-traiter-titre">
                <div className="acc-bloc-entete">
                  <h2 id="acc-traiter-titre" className="mt-carte-titre">{t('Alertes prioritaires')}</h2>
                  <span className="acc-compteur" data-vide={aTraiter.length === 0}>{aTraiter.length}</span>
                </div>
                {aTraiter.length === 0 ? (
                  <p className="acc-rassurant"><IconeMediTrack nom="confirmee" />{t('Rien à traiter pour le moment.')}</p>
                ) : (
                  <ul className="acc-file">
                    {aTraiter.map((element) => (
                      <li key={element.cle} data-gravite={element.gravite}>
                        <span className="acc-gravite" data-gravite={element.gravite}>{t(element.etiquette ?? gravites[element.gravite])}</span>
                        <div className="acc-file-texte">
                          <p className="acc-file-titre">
                            <strong><bdi>{element.patient.name}</bdi></strong>
                            <span> · {t(element.type)}</span>
                          </p>
                          <p>
                            {element.description && t(element.description)}
                            {element.description && element.medicament && ' · '}
                            {element.medicament && <bdi>{element.medicament}</bdi>}
                            {element.note && <span className="acc-file-note"> — {t(element.note)}</span>}
                          </p>
                          <p className="acc-file-meta"><time>{dateHeure(element.date)}</time></p>
                        </div>
                        <button className="mt-btn mt-btn--secondaire mt-btn--petit" type="button" onClick={element.ouvrir}>
                          {t('Voir')}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* ---------- TUTOR C. Today's schedule (all patients, by time) ---------- */}
              <section className="mt-carte acc-bloc" aria-labelledby="acc-planning-titre">
                <div className="acc-bloc-entete">
                  <h2 id="acc-planning-titre" className="mt-carte-titre">{t('Planning du jour')}</h2>
                  <span className="acc-compteur" data-vide={planningDuJour.length === 0}>{planningDuJour.length}</span>
                </div>
                {planningDuJour.length === 0 ? (
                  <p className="acc-rassurant"><IconeMediTrack nom="calendrier" />{t('Aucune prise prévue aujourd’hui.')}</p>
                ) : (
                  <ul className="acc-planning">
                    {planningDuJour.map((prise) => {
                      const etatDose = etatPrise(prise, horloge)
                      return (
                        <li key={`${prise.patient.id}-${prise.id}`}>
                          <button type="button" onClick={() => ouvrirPatient(prise.patient.id)}>
                            <time className="acc-planning-heure">{String(prise.scheduled_at).slice(11, 16)}</time>
                            <span className="acc-planning-texte">
                              <strong><bdi>{prise.patient.name}</bdi></strong>
                              <span><bdi>{prise.medication_name}</bdi></span>
                            </span>
                            <span className="acc-planning-etat" data-etat={etatDose}>{t(libellesEtat[etatDose] ?? etatDose)}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            </div>
          </>
        )
      )}
    </div>
  )
}

function CartePatient({ patient, lien, token, ouvrirPatient, recharger }) {
  const { t } = useLangue()
  const [confirmerFin, setConfirmerFin] = useState(false)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  const droits = droitsPossibles.filter(({ cle }) => patient.permissions?.[cle] === true)

  async function arreter() {
    setEnCours(true)
    setErreur('')
    // Same call as before (POST /care-links/{id}/revoke); Laravel checks it is the tutor's own link
    const resultat = await appelerCareLinks(token, 'POST', `/${lien.id}/revoke`)
    setEnCours(false)
    if (!resultat.ok) {
      setErreur(resultat.message)
      return
    }
    recharger()
  }

  return (
    <li className="mt-carte acc-carte" data-niveau={patient.niveau}>
      <div className="acc-carte-haut">
        <AvatarMediTrack nom={patient.name} />
        <div>
          <h3><bdi>{patient.name}</bdi></h3>
          <Fait patient={patient} />
        </div>
      </div>

      {patient.niveau !== 'inconnu' && (
        <>
          {patient.planningVisible && patient.total > 0 && (
            <div className="acc-carte-progression">
              <p>{t('Aujourd’hui')} : <strong>{t('{confirmees} sur {total} prises confirmées', { confirmees: patient.confirmees, total: patient.total })}</strong></p>
              <span className="mt-progression" aria-hidden="true">
                <span style={{ width: `${Math.round((patient.confirmees / patient.total) * 100)}%` }} />
              </span>
            </div>
          )}

          <ul className="acc-faits">
            {patient.sansReponse.length > 0 && (
              <li data-ton="danger"><IconeMediTrack nom="alerte" />{t('{nombre} prise(s) sans réponse', { nombre: patient.sansReponse.length })}</li>
            )}
            {patient.aConfirmer.length > 0 && (
              <li data-ton="attention"><IconeMediTrack nom="horloge" />{t('{nombre} prise(s) à confirmer', { nombre: patient.aConfirmer.length })}</li>
            )}
            <li data-ton={patient.alertesOuvertes.length > 0 ? 'attention' : undefined}>
              <IconeMediTrack nom="notifications" />
              {t('{nombre} alerte(s) ouverte(s)', { nombre: patient.alertesOuvertes.length })}
            </li>
            {patient.prochaine && (
              <li>
                <IconeMediTrack nom="calendrier" />
                {t('Prochaine prise à {heure} : {nom}.', {
                  heure: patient.prochaine.scheduled_at.slice(11, 16),
                  nom: patient.prochaine.medication_name,
                })}
              </li>
            )}
          </ul>
        </>
      )}

      <div className="acc-carte-actions">
        <button className="mt-btn mt-btn--primaire" type="button" onClick={() => ouvrirPatient(patient.id)}>
          {t('Ouvrir le dossier')}
          <IconeMediTrack nom="fleche" />
        </button>
        {/* Only the actions the patient really allowed */}
        {patient.permissions?.can_manage_treatments && (
          <button className="mt-btn mt-btn--secondaire mt-btn--petit" type="button" onClick={() => ouvrirPatient(patient.id, { vue: 'traitements' })}>
            {t('Gérer ses traitements')}
          </button>
        )}
        {patient.permissions?.can_manage_medications && (
          <button className="mt-btn mt-btn--secondaire mt-btn--petit" type="button" onClick={() => ouvrirPatient(patient.id, { vue: 'medicaments' })}>
            {t('Gérer ses médicaments')}
          </button>
        )}
        {!patient.permissions?.can_manage_medications && patient.permissions?.can_manage_stock && (
          <button className="mt-btn mt-btn--secondaire mt-btn--petit" type="button" onClick={() => ouvrirPatient(patient.id, { vue: 'medicaments' })}>
            {t('Ajouter du stock')}
          </button>
        )}
      </div>

      {/* Permissions: compact, expandable; "stop" stays available without dominating */}
      <details className="acc-droits">
        <summary>
          <IconeMediTrack nom="confidentialite" />
          <span>
            {droits.length > 0
              ? t('{nombre} autorisation(s) accordée(s)', { nombre: droits.length })
              : t('Consultation uniquement')}
          </span>
        </summary>
        {droits.length > 0 ? (
          <ul>{droits.map(({ cle, libelle }) => <li key={cle}><IconeMediTrack nom="confirmee" />{t(libelle)}</li>)}</ul>
        ) : (
          <p>{t('Le patient ne vous a accordé aucune action : vous pouvez consulter son suivi.')}</p>
        )}
        <p className="acc-droits-note">{t('Seul le patient peut modifier ces autorisations.')}</p>

        {lien && (
          <div className="acc-fin">
            {!confirmerFin ? (
              <button className="acc-fin-lien" type="button" onClick={() => setConfirmerFin(true)}>
                {t('Arrêter l’accompagnement')}
              </button>
            ) : (
              <div className="acc-fin-confirmation" role="group" aria-label={t('Confirmation')}>
                <p>{t('Vous ne pourrez plus suivre {nom}. Confirmer ?', { nom: patient.name })}</p>
                <button className="mt-btn mt-btn--danger mt-btn--petit" type="button" disabled={enCours} onClick={arreter}>
                  {t('Oui, arrêter')}
                </button>
                <button className="mt-btn mt-btn--secondaire mt-btn--petit" type="button" disabled={enCours} onClick={() => setConfirmerFin(false)}>
                  {t('Annuler')}
                </button>
              </div>
            )}
            {erreur && <p className="mt-alerte" data-ton="danger" role="alert">{t(erreur)}</p>}
          </div>
        )}
      </details>
    </li>
  )
}
