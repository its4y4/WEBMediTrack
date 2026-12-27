import { useEffect, useState } from 'react'
import DossierRapide, { Fait } from './DossierRapide.jsx'
import { gravites, typesAlerte } from './faitsPatient.js'
import { AvatarMediTrack, IconeMediTrack } from './IdentiteMediTrack.jsx'
import { appelerCareLinks } from './apiAccompagnants.js'
import { estRepondable, etatPrise, horlogeServeur } from './etatPrise.js'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'
import './Accompagnement.css'

/*
 * Home of the tutor and of the supervisor, laid out so everything is visible at once:
 *   - 3 tiles with TODAY's real numbers (a progress ring, coloured icons)
 *   - tutor      : left  = "Personnes accompagnées" (a searchable list, one row per
 *                          person, coloured avatars); right = "Alertes prioritaires"
 *   - supervisor : left  = the searchable list; right = the queue of open alerts
 * "Voir le dossier" opens a small file in a window (DossierRapide): today's doses,
 * open alerts, low stock and, for the tutor, the permissions granted + "stop".
 * People are described with FACTS ("1 prise sans réponse", "Stock épuisé"),
 * never with a judgment: MediTrack makes no medical assessment.
 * Invitations have their own page (menu "Invitations"); here only a short banner.
 */

const urlPatients = `${urlApi}/accompagnement/patients`
// Full files loaded for the first 50 people; beyond, the row uses the list's own counters
const MAX_FICHES = 50

const ordreGravite = { critical: 0, warning: 2, info: 4 }
// Order of the cards: patients who need an answer first (no label shown: see faitPrincipal)
const niveaux = { urgent: { ordre: 0 }, attention: { ordre: 1 }, ok: { ordre: 2 }, inconnu: { ordre: 3 } }
const estOuverte = (alerte) => alerte.status === 'new' || alerte.status === 'reviewed'

function resumerPatient(patient, fiche, horloge) {
  if (fiche === undefined) {
    // Not loaded (beyond MAX_FICHES): today's counters from the list itself
    const total = patient.today?.total ?? 0
    const confirmees = patient.today?.taken ?? 0
    const alertesOuvertes = Array.from({ length: patient.new_alerts ?? 0 }, (_, index) => ({ id: `n${index}`, status: 'new' }))
    return {
      ...patient, prises: [], planningVisible: false, total, confirmees, aConfirmer: [], sansReponse: [],
      alertesOuvertes, stockFaible: [], permissions: {}, niveau: alertesOuvertes.length > 0 ? 'attention' : 'ok',
    }
  }
  if (!fiche) return { ...patient, niveau: 'inconnu', alertesOuvertes: [], prises: [], aConfirmer: [], sansReponse: [], stockFaible: [], total: 0, confirmees: 0 }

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
    stockFaible: Array.isArray(fiche.resume?.stock_faible) ? fiche.resume.stock_faible : [],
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

        const patients = liste
        const fiches = await Promise.all(patients.map(async (patient, index) => {
          if (index >= MAX_FICHES) return undefined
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

export default function AccueilAccompagnement({ token, utilisateur, role, ouvrirPatient, invitationsEnAttente = 0, ouvrirInvitations }) {
  const { t, locale } = useLangue()
  const [version, setVersion] = useState(0)
  const [maintenant] = useState(() => Date.now())
  const horloge = horlogeServeur(maintenant)
  const etat = useSuivi(token, role, version)
  const superviseur = role === 'supervisor'
  const [dossier, setDossier] = useState(null) // id of the person whose quick file is open
  const [toutesAlertes, setToutesAlertes] = useState(false) // the right column shows 4 alerts, then "Afficher tout"

  // An invitation answered from the bell: a new person may appear
  useEffect(() => {
    const recharger = () => setVersion((valeur) => valeur + 1)
    window.addEventListener('meditrack:invitation-answered', recharger)
    return () => window.removeEventListener('meditrack:invitation-answered', recharger)
  }, [])

  const patients = (etat.patients ?? [])
    .map((patient, index) => resumerPatient(patient, etat.fiches[index], horloge))
    .sort((a, b) => niveaux[a.niveau].ordre - niveaux[b.niveau].ordre || a.name.localeCompare(b.name))

  const dateHeure = (valeur) => valeur
    ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
      .format(new Date(`${String(valeur).replace(' ', 'T').replace(/Z?$/, 'Z')}`))
    : ''

  // Open alerts of all people, most serious first, then new before reviewed, then most recent
  const alertes = patients
    .flatMap((patient) => patient.alertesOuvertes.filter((alerte) => alerte.type).map((alerte) => ({ ...alerte, patient })))
    .sort((a, b) => (ordreGravite[a.severity] ?? 5) - (ordreGravite[b.severity] ?? 5)
      || (a.status === 'new' ? 0 : 1) - (b.status === 'new' ? 0 : 1)
      || String(b.created_at).localeCompare(String(a.created_at)))

  // Tutor: alerts + doses that need an answer (an unanswered dose already covered
  // by an open "missed dose" alert of the same person is not listed twice)
  const aTraiter = superviseur ? [] : [
    ...alertes.map((alerte) => ({
      cle: `alerte-${alerte.id}`,
      ordre: ordreGravite[alerte.severity] ?? 5,
      gravite: alerte.severity,
      patient: alerte.patient,
      type: typesAlerte[alerte.type] ?? alerte.type,
      icone: alerte.type === 'low_stock' ? 'stock' : 'horloge',
      medicament: alerte.medication_name,
      date: alerte.created_at,
      ouvrir: () => ouvrirPatient(alerte.patient.id, { alerte: alerte.id }),
    })),
    ...patients.flatMap((patient) => {
      const dejaSignale = patient.alertesOuvertes.some((alerte) => alerte.type === 'missed_dose')
      return [
        ...(dejaSignale ? [] : patient.sansReponse).map((prise) => ({
          cle: `prise-${prise.id}`, ordre: 1, gravite: 'warning', patient,
          type: 'Prise sans réponse', etiquette: 'Sans réponse', icone: 'horloge', medicament: prise.medication_name, date: prise.scheduled_at,
          ouvrir: () => ouvrirPatient(patient.id),
        })),
        ...patient.aConfirmer.map((prise) => ({
          cle: `prise-${prise.id}`, ordre: 3, gravite: 'info', patient,
          type: 'Prise à confirmer', etiquette: 'À confirmer', icone: 'calendrier', medicament: prise.medication_name, date: prise.scheduled_at,
          ouvrir: () => ouvrirPatient(patient.id),
        })),
      ]
    }),
  ].sort((a, b) => a.ordre - b.ordre || String(b.date).localeCompare(String(a.date)))

  const aVoir = patients.filter((patient) => patient.niveau === 'urgent' || patient.niveau === 'attention')
  const resume = etat.chargement || etat.erreur || patients.length === 0
    ? ''
    : superviseur
      ? t('{alertes} alerte(s) ouverte(s) · {patients} patient(s) suivi(s)', { alertes: alertes.length, patients: patients.length })
      : aVoir.length > 0
        ? t('{nombre} personne(s) ont une prise ou une alerte à voir aujourd’hui.', { nombre: aVoir.length })
        : t('Rien à traiter pour le moment.')

  // Today's numbers (only from the files Laravel sent: nothing estimated)
  const avecPlanning = patients.filter((patient) => patient.planningVisible)
  const totalPrises = avecPlanning.reduce((somme, patient) => somme + patient.total, 0)
  const prisesConfirmees = avecPlanning.reduce((somme, patient) => somme + patient.confirmees, 0)
  const enAttente = avecPlanning.reduce((somme, patient) => somme + patient.aConfirmer.length + patient.sansReponse.length, 0)
  // 3 tiles (the number of people is already on the list): style "A + C"
  //   - confirmed doses: a progress ring
  //   - alerts / waiting doses: a coloured icon, or a green tick when there is nothing
  const tuiles = [
    {
      id: 'prises', anneau: totalPrises > 0 ? Math.round((prisesConfirmees / totalPrises) * 100) : null,
      valeur: totalPrises > 0 ? `${prisesConfirmees}/${totalPrises}` : '—', libelle: 'Prises confirmées aujourd’hui',
    },
    alertes.length > 0
      ? { id: 'alertes', icone: 'alerte', ton: 'attention', valeur: alertes.length, libelle: 'Alertes ouvertes' }
      : { id: 'alertes', icone: 'confirmee', ton: 'succes', valeur: 0, libelle: 'Aucune alerte ouverte' },
    enAttente > 0
      ? { id: 'attente', icone: 'horloge', ton: 'danger', valeur: enAttente, libelle: 'Prises en attente de réponse' }
      : { id: 'attente', icone: 'confirmee', ton: 'succes', valeur: 0, libelle: 'En attente · tout est à jour' },
  ]

  const patientDossier = patients.find((patient) => patient.id === dossier)
  const lienDe = (patient) => etat.liens?.find((lien) => lien.status === 'active'
    && (lien.patient?.id === patient.id || (lien.patient?.id == null && lien.patient?.name === patient.name)))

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
          <strong>{t(superviseur ? 'Aucun patient ne vous est affecté pour le moment.' : 'Vous n’accompagnez personne pour le moment.')}</strong>
          <p>{t(superviseur
            ? 'Les affectations sont faites par l’administrateur de MediTrack.'
            : 'Une personne doit vous inviter depuis son espace « Mes accompagnants ». Ses invitations apparaissent dans « Invitations ».')}</p>
        </div>
      )}
    </>
  )

  const tableau = (
    <TablePersonnes
      patients={patients}
      superviseur={superviseur}
      ouvrirDossier={setDossier}
    />
  )

  return (
    <div className="acc mt-zone" data-role={role}>
      <header className="acc-entete">
        <p className="acc-surtitre">{t(superviseur ? 'Espace superviseur' : 'Espace tuteur')}</p>
        <h1 className="acc-titre">{t('Bonjour,')} <bdi>{utilisateur?.name ?? ''}</bdi></h1>
        {resume && <p className="acc-resume">{resume}</p>}
      </header>

      {!superviseur && invitationsEnAttente > 0 && (
        <div className="acc-banniere" role="status">
          <IconeMediTrack nom="notifications" />
          <p>{t('{nombre} invitation(s) en attente de votre réponse.', { nombre: invitationsEnAttente })}</p>
          <button className="mt-btn mt-btn--primaire mt-btn--petit" type="button" onClick={ouvrirInvitations}>
            {t('Voir les invitations')}
          </button>
        </div>
      )}

      {chargementOuErreur}

      {!etat.chargement && !etat.erreur && patients.length > 0 && (
        <>
          <ul className="acc-tuiles" aria-label={t('Aujourd’hui')}>
            {tuiles.map((tuile) => (
              <li key={tuile.id} className="acc-tuile" data-ton={tuile.ton}>
                {tuile.anneau !== undefined ? (
                  <Anneau pourcentage={tuile.anneau ?? 0} />
                ) : (
                  <span className="acc-tuile-icone"><IconeMediTrack nom={tuile.icone} /></span>
                )}
                <div>
                  <strong>{tuile.valeur}</strong>
                  <span>{t(tuile.libelle)}</span>
                </div>
              </li>
            ))}
          </ul>

          {superviseur ? (
            <div className="acc-grille">
              {/* ---------- SUPERVISOR: people | alert queue (same layout as the tutor) ---------- */}
              {tableau}
              <section className="mt-carte acc-bloc" aria-labelledby="acc-file-titre">
                <div className="acc-bloc-entete">
                  <h2 id="acc-file-titre" className="mt-carte-titre">{t('Alertes ouvertes')}</h2>
                  <span className="acc-compteur" data-vide={alertes.length === 0}>{alertes.length}</span>
                </div>
                {alertes.length === 0 ? (
                  <Rassurant texte="Aucune alerte ouverte : rien à examiner pour le moment." />
                ) : (
                  <ul className="acc-file acc-file--compacte">
                    {alertes.map((alerte) => (
                      <li key={alerte.id} data-gravite={alerte.severity}>
                        <span className="acc-pastille" data-gravite={alerte.severity} title={t(gravites[alerte.severity] ?? alerte.severity)}>
                          <IconeMediTrack nom={alerte.type === 'low_stock' ? 'stock' : 'horloge'} />
                        </span>
                        <div className="acc-file-texte">
                          <p className="acc-file-titre">
                            <strong><bdi>{alerte.patient.name}</bdi></strong>
                            <span> · {t(typesAlerte[alerte.type] ?? alerte.type)}</span>
                          </p>
                          {alerte.medication_name && <p><bdi>{alerte.medication_name}</bdi></p>}
                          <p className="acc-file-meta">
                            <time>{dateHeure(alerte.created_at)}</time>
                            <span className="acc-statut" data-statut={alerte.status}>{t(alerte.status === 'new' ? 'Nouvelle' : 'Examinée')}</span>
                          </p>
                        </div>
                        <button className="mt-btn mt-btn--primaire mt-btn--petit" type="button" onClick={() => ouvrirPatient(alerte.patient.id, { alerte: alerte.id })}>
                          {t('Examiner')}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          ) : (
            <div className="acc-grille">
              {/* ---------- TUTOR: people | priority alerts ---------- */}
              {tableau}

              <section className="mt-carte acc-bloc" aria-labelledby="acc-traiter-titre">
                <div className="acc-bloc-entete">
                  <h2 id="acc-traiter-titre" className="mt-carte-titre">{t('Alertes prioritaires')}</h2>
                  <span className="acc-compteur" data-vide={aTraiter.length === 0}>{aTraiter.length}</span>
                </div>
                {aTraiter.length === 0 ? (
                  <Rassurant texte="Aucune alerte : tout va bien aujourd’hui." />
                ) : (
                  <ul className="acc-file acc-file--compacte">
                    {(toutesAlertes ? aTraiter : aTraiter.slice(0, 4)).map((element) => (
                      <li key={element.cle} data-gravite={element.gravite}>
                        <span className="acc-pastille" data-gravite={element.gravite} title={t(element.etiquette ?? gravites[element.gravite])}>
                          <IconeMediTrack nom={element.icone} />
                        </span>
                        <div className="acc-file-texte">
                          <p className="acc-file-titre">
                            <strong><bdi>{element.patient.name}</bdi></strong>
                            <span> · {t(element.type)}</span>
                          </p>
                          <p className="acc-file-meta">
                            {element.medicament && <bdi>{element.medicament}</bdi>}
                            {element.medicament && ' · '}
                            <time>{dateHeure(element.date)}</time>
                          </p>
                        </div>
                        <button className="mt-btn mt-btn--secondaire mt-btn--petit" type="button" onClick={element.ouvrir}>
                          {t('Voir')}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {aTraiter.length > 4 && (
                  <button className="acc-plus" type="button" aria-expanded={toutesAlertes} onClick={() => setToutesAlertes((valeur) => !valeur)}>
                    {toutesAlertes ? t('Afficher moins') : t('Afficher tout ({nombre})', { nombre: aTraiter.length })}
                  </button>
                )}
              </section>
            </div>
          )}
        </>
      )}

      {patientDossier && (
        <DossierRapide
          patient={patientDossier}
          role={role}
          horloge={horloge}
          lien={superviseur ? null : lienDe(patientDossier)}
          token={token}
          fermer={() => setDossier(null)}
          ouvrirPatient={ouvrirPatient}
          recharger={() => setVersion((valeur) => valeur + 1)}
          dateHeure={dateHeure}
        />
      )}
    </div>
  )
}

/*
 * One row per person, with a search box and a quick filter: with 3 people or 30,
 * the person is found in a second and nothing takes more room than needed.
 */
function TablePersonnes({ patients, superviseur, ouvrirDossier }) {
  const { t } = useLangue()
  const [recherche, setRecherche] = useState('')
  const [filtre, setFiltre] = useState('toutes') // 'toutes' | 'a-voir'
  const texte = recherche.trim().toLocaleLowerCase()
  const visibles = patients.filter((patient) => (!texte || patient.name.toLocaleLowerCase().includes(texte))
    && (filtre === 'toutes' || patient.niveau === 'urgent' || patient.niveau === 'attention'))
  const titre = superviseur ? 'Patients suivis' : 'Personnes accompagnées'

  return (
    <section className="mt-carte acc-bloc acc-personnes" aria-labelledby="acc-personnes-titre">
      <div className="acc-bloc-entete">
        <h2 id="acc-personnes-titre" className="mt-carte-titre">{t(titre)}</h2>
        <span className="acc-compteur" data-vide>{patients.length}</span>
      </div>

      <div className="acc-outils">
        <label className="acc-recherche">
          <span className="mt-visuellement-cache">{t('Rechercher par nom')}</span>
          <IconeMediTrack nom="recherche" />
          <input
            type="search"
            value={recherche}
            onChange={(event) => setRecherche(event.target.value)}
            placeholder={t('Rechercher par nom…')}
          />
        </label>
        <div className="acc-filtres" role="group" aria-label={t('Filtrer')}>
          {[['toutes', 'Toutes'], ['a-voir', 'À voir aujourd’hui']].map(([valeur, libelle]) => (
            <button key={valeur} type="button" aria-pressed={filtre === valeur} onClick={() => setFiltre(valeur)}>
              {t(libelle)}
            </button>
          ))}
        </div>
      </div>

      <ul className="acc-lignes">
        {visibles.map((patient) => (
          <li key={patient.id} className="acc-ligne">
            <span className="acc-personne">
              <AvatarMediTrack nom={patient.name} colore />
              <span className="acc-personne-texte">
                <span className="acc-personne-nom">
                  <strong><bdi>{patient.name}</bdi></strong>
                  <Fait patient={patient} />
                </span>
                <small>
                  {patient.prochaine
                    ? <>{t('Prochaine prise')} : <time>{patient.prochaine.scheduled_at.slice(11, 16)}</time> · <bdi>{patient.prochaine.medication_name}</bdi></>
                    : t('Aucune autre prise aujourd’hui')}
                </small>
              </span>
            </span>
            <span className="acc-ligne-jour" aria-label={t('Aujourd’hui')}>
              {patient.total > 0 ? (
                <>
                  <span>{t('{pris}/{total} prises', { pris: patient.confirmees, total: patient.total })}</span>
                  <span className="mt-progression" aria-hidden="true">
                    <span style={{ width: `${Math.round((patient.confirmees / patient.total) * 100)}%` }} />
                  </span>
                </>
              ) : <span className="acc-table-vide">—</span>}
            </span>
            <button className="mt-btn mt-btn--secondaire mt-btn--petit acc-ligne-bouton" type="button" onClick={() => ouvrirDossier(patient.id)}>
              {t('Voir le dossier')}
            </button>
          </li>
        ))}
      </ul>
      {visibles.length === 0 && <p className="acc-rassurant">{t('Aucune personne ne correspond à cette recherche.')}</p>}
    </section>
  )
}

// The progress ring of the "prises confirmées" tile
function Anneau({ pourcentage }) {
  const rayon = 20
  const circonference = 2 * Math.PI * rayon
  return (
    <svg className="acc-anneau" viewBox="0 0 50 50" aria-hidden="true">
      <circle cx="25" cy="25" r={rayon} className="acc-anneau-fond" />
      <circle
        cx="25" cy="25" r={rayon} className="acc-anneau-valeur"
        strokeDasharray={`${(pourcentage / 100) * circonference} ${circonference}`}
        transform="rotate(-90 25 25)"
      />
    </svg>
  )
}

// A friendly empty state: a green tick in a circle + one sentence
function Rassurant({ texte }) {
  const { t } = useLangue()
  return (
    <p className="acc-vide-ami">
      <span className="acc-pastille" data-gravite="ok"><IconeMediTrack nom="confirmee" /></span>
      <span>{t(texte)}</span>
    </p>
  )
}
