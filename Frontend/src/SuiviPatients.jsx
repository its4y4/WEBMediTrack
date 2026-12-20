import { useEffect, useRef, useState } from 'react'
import { useLangue } from './langue.js'
import { priseConfirmeeEnRetard } from './retardPrise.js'
import { estRepondable, etatPrise, horlogeServeur, libellesEtat } from './etatPrise.js'
import './SuiviPatients.css'
import { urlApi } from './configApi.js'
import GestionPatientTuteur from './GestionPatientTuteur.jsx'

const urlPatients = `${urlApi}/accompagnement/patients`

const typesAlerte = {
  missed_dose: 'Prise non confirmée', // no answer: we do not know if it was forgotten
  repeated_missed_doses: 'Oublis répétés',
  low_stock: 'Stock faible',
}

const gravitesAlerte = {
  info: 'Information',
  warning: 'Avertissement',
  critical: 'Critique',
}

const statutsAlerte = {
  new: 'Nouvelle',
  reviewed: 'Examinée',
  resolved: 'Résolue',
}

function useDonnees(chemin, token) {
  // "cle" identifies the request: a result is shown only if it belongs to the CURRENT request
  const cle = `${chemin}|${token}`
  const [lecture, setLecture] = useState({ cle: null })

  useEffect(() => {
    const controleur = new AbortController()

    async function charger() {
      try {
        const reponse = await fetch(chemin, {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          signal: controleur.signal,
        })
        if (controleur.signal.aborted) return

        if (!reponse.ok) {
          const erreur = {
            401: 'Votre session a expiré. Reconnectez-vous.',
            403: 'Accès à cet espace refusé.',
            404: 'Les informations demandées ne sont plus accessibles.',
          }[reponse.status] ?? 'Impossible de charger le suivi des patients.'
          setLecture({ cle, erreur })
          return
        }

        const resultat = await reponse.json()
        if (!controleur.signal.aborted) {
          setLecture({ cle, donnees: resultat?.data })
        }
      } catch {
        if (!controleur.signal.aborted) {
          setLecture({ cle, erreur: 'Impossible de joindre Laravel.' })
        }
      }
    }

    charger()
    return () => controleur.abort()
  }, [chemin, token, cle])

  // A result from a previous request (another patient...) is never shown: we are loading
  return lecture.cle === cle ? lecture : { chargement: true }
}

function afficherDate(dateHeure) {
  return dateHeure.slice(0, 10).split('-').reverse().join('/')
}

export default function SuiviPatients({ token, role, patientInitial = null, alerteCible = null, vueInitiale = null }) {
  const { t } = useLangue()
  // patientInitial: opened directly from the home page ("Ouvrir le suivi", "Examiner")
  const [patientChoisi, setPatientChoisi] = useState(patientInitial)
  const { donnees, erreur, chargement } = useDonnees(urlPatients, token)

  const listeValide = Array.isArray(donnees)
  const patient = listeValide && (donnees.find(({ id }) => id === patientChoisi) ?? donnees[0])

  return (
    <div className="accompagnement-grille">
      <section className="tableau-carte" aria-labelledby="accompagnement-patients">
        <h2 id="accompagnement-patients">{t(role === 'tutor' ? 'Patients autorisés' : 'Patients affectés')}</h2>

        {chargement && <p role="status">{t('Chargement des patients…')}</p>}
        {erreur && <p role="alert">{t(erreur)}</p>}
        {!chargement && !erreur && !listeValide && (
          <p role="alert">{t('Les informations du compte n’ont pas pu être lues.')}</p>
        )}

        {listeValide && donnees.length === 0 && <p>{t('Aucun patient à afficher.')}</p>}

        {patient && (
          <ul className="accompagnement-patients">
            {donnees.map(({ id, name }) => (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={patient.id === id}
                  onClick={() => setPatientChoisi(id)}
                >
                  <bdi>{name}</bdi>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {patient && (
        <FichePatient
          key={patient.id}
          patient={patient}
          token={token}
          role={role}
          // Opened from the home page: an alert to show, or a management view (tutor, if permitted)
          alerteCible={patient.id === patientInitial ? alerteCible : null}
          vueInitiale={patient.id === patientInitial ? vueInitiale : null}
        />
      )}
    </div>
  )
}

function FichePatient({ patient, token, role, alerteCible = null, vueInitiale = null }) {
  const { t } = useLangue()
  const [gestion, setGestion] = useState(vueInitiale) // null | 'traitements' | 'medicaments' (tutor, B7)
  const [version, setVersion] = useState(0) // +1 when coming back: reload the follow-up
  const { donnees, erreur, chargement } = useDonnees(`${urlPatients}/${patient.id}?v=${version}`, token)
  const sectionsVisibles = donnees && [
    donnees.planning, donnees.historique, donnees.alertes,
  ].some(Array.isArray)

  // The buttons only appear with the permission; Laravel checks it again on every call
  const peutGererTraitements = role === 'tutor' && donnees?.permissions?.can_manage_treatments === true
  const peutGererMedicaments = role === 'tutor' && donnees?.permissions?.can_manage_medications === true

  if (gestion) {
    return (
      <section className="accompagnement-fiche" aria-labelledby="accompagnement-fiche-titre">
        <h2 id="accompagnement-fiche-titre"><bdi>{patient.name}</bdi></h2>
        <GestionPatientTuteur
          token={token}
          patient={patient}
          vue={gestion}
          retour={() => {
            setGestion(null)
            setVersion((valeur) => valeur + 1)
          }}
        />
      </section>
    )
  }

  return (
    <section className="accompagnement-fiche" aria-labelledby="accompagnement-fiche-titre">
      <h2 id="accompagnement-fiche-titre"><bdi>{patient.name}</bdi></h2>

      {(peutGererTraitements || peutGererMedicaments) && (
        <div className="accompagnement-gestion">
          {peutGererTraitements && (
            <button type="button" onClick={() => setGestion('traitements')}>
              {t('Gérer ses traitements')}
            </button>
          )}
          {peutGererMedicaments && (
            <button type="button" onClick={() => setGestion('medicaments')}>
              {t('Gérer ses médicaments')}
            </button>
          )}
        </div>
      )}
      {chargement && <p role="status">{t('Chargement du suivi…')}</p>}
      {erreur && <p role="alert">{t(erreur)}</p>}
      {!chargement && !erreur && !donnees && (
        <p role="alert">{t('Impossible de charger le suivi des patients.')}</p>
      )}
      {donnees && !sectionsVisibles && <p>{t('Aucune donnée de suivi autorisée pour ce patient.')}</p>}

      {Array.isArray(donnees?.planning) && (
        <ListePrises
          titre="Prises du jour"
          prises={donnees.planning}
          token={token}
          nomPatient={patient.name}
          peutConfirmer={role === 'tutor' && donnees.permissions?.can_confirm_doses === true}
        />
      )}
      {Array.isArray(donnees?.historique) && (
        <ListePrises titre="Historique des prises" prises={donnees.historique} historique />
      )}
      {Array.isArray(donnees?.alertes) && (
        <ListeAlertes alertes={donnees.alertes} token={token} peutExaminer={role === 'supervisor'} alerteCible={alerteCible} />
      )}
    </section>
  )
}


function ListePrises({ titre, prises, historique = false, token, nomPatient, peutConfirmer = false }) {
  const { t } = useLangue()
  // Answers given here by the tutor (the list itself comes from the server)
  const [reponses, setReponses] = useState({})
  const [enCours, setEnCours] = useState(null)
  const [message, setMessage] = useState('')
  // Same rule as the patient's screens (etatPrise.js): the clock decides when the buttons appear
  const [maintenant, setMaintenant] = useState(() => Date.now())
  const horloge = horlogeServeur(maintenant)

  useEffect(() => {
    const minuterie = window.setInterval(() => setMaintenant(Date.now()), 30_000)
    return () => window.clearInterval(minuterie)
  }, [])

  // POST /api/doses : allowed for a tutor with "can_confirm_doses" (checked again by Laravel)
  async function repondre(prise, statut) {
    const question = statut === 'taken'
      ? 'Confirmer que {nom} a pris {medicament} de {heure} ?'
      : 'Confirmer que {nom} n’a pas pris {medicament} de {heure} ?'
    const valeurs = {
      nom: nomPatient,
      medicament: prise.medication_name,
      heure: prise.intake_time.slice(0, 5),
    }

    // A tutor answers on someone else's behalf: ask before recording
    if (!window.confirm(t(question, valeurs))) return

    setEnCours(prise.id)
    setMessage('')

    try {
      const reponse = await fetch(`${urlApi}/doses`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ dose_record_id: prise.id, status: statut }),
      })
      const resultat = await reponse.json().catch(() => ({}))

      if (!reponse.ok) {
        setMessage(resultat.message ?? 'Enregistrement impossible.')
        return
      }

      setReponses((liste) => ({
        ...liste,
        [prise.id]: { status: resultat.status, confirmed_at: resultat.confirmed_at },
      }))

      if (statut === 'taken' && resultat?.stock?.needs_correction) {
        setMessage('Prise enregistrée. Le stock enregistré était insuffisant : pensez à le mettre à jour dans « Mes médicaments ».')
      }
    } catch {
      setMessage('Impossible de joindre Laravel.')
    } finally {
      setEnCours(null)
    }
  }

  // Keep the history chronological and unchanged.
  if (historique) {
    return (
      <section className="tableau-carte">
        <h3>{t(titre)}</h3>
        {prises.length === 0 ? (
          <p>{t('Aucune prise enregistrée.')}</p>
        ) : (
          <ul className="accompagnement-elements">
            {prises.map((prise) => {
              const heure = prise.scheduled_at.slice(11, 16)
              const etat = priseConfirmeeEnRetard(prise) ? 'late' : etatPrise(prise, horloge)
              const statut = etat === 'late' ? 'Confirmée en retard' : libellesEtat[etat]

              return (
                <li key={prise.id}>
                  <div>
                    <strong><bdi>{prise.medication_name}</bdi></strong>
                    {prise.dosage && <> <bdi>({prise.dosage})</bdi></>}
                    <div className="accompagnement-detail">
                      <bdi>{afficherDate(prise.scheduled_at)}</bdi>
                      {t('à')} <bdi dir="ltr">{heure}</bdi>
                    </div>
                  </div>
                  <span className="mt-badge" data-statut={etat}>
                    {t(statut ?? prise.status)}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    )
  }

  // Group today's doses by medication name and dosage.
  const groupes = Object.values(
    prises.reduce((acc, prise) => {
      const cle = `${prise.medication_name}-${prise.dosage ?? ''}`

      if (!acc[cle]) {
        acc[cle] = {
          nom: prise.medication_name,
          dosage: prise.dosage,
          prises: [],
        }
      }

      acc[cle].prises.push(prise)
      return acc
    }, {})
  )

  return (
    <section className="tableau-carte">
      <h3>{t(titre)}</h3>
      {message && <p role="status">{t(message)}</p>}

      {groupes.length === 0 ? (
        <p>{t('Aucune prise enregistrée.')}</p>
      ) : (
        <ul className="accompagnement-groupes">
          {groupes.map((groupe, index) => (
            <li key={`${groupe.nom}-${groupe.dosage}-${index}`}>
              <div className="accompagnement-medicament">
                <strong><bdi>{groupe.nom}</bdi></strong>
                {groupe.dosage && <span><bdi>{groupe.dosage}</bdi></span>}
              </div>

              <ul className="accompagnement-doses">
                {groupe.prises.map((priseServeur) => {
                  const prise = { ...priseServeur, ...reponses[priseServeur.id] }
                  // Buttons only once the scheduled time has arrived (Laravel refuses earlier answers too)
                  const repondable = estRepondable(prise, horloge)
                  const etat = priseConfirmeeEnRetard(prise) ? 'late' : etatPrise(prise, horloge)
                  const statut = etat === 'late' ? 'Confirmée en retard' : libellesEtat[etat]

                  return (
                    <li key={prise.id}>
                      <bdi dir="ltr">{prise.intake_time.slice(0, 5)}</bdi>
                        <span className="mt-badge" data-statut={etat}>
                          {t(statut ?? prise.status)}
                        </span>

                      {peutConfirmer && repondable && (
                        <div className="accompagnement-actions-prise">
                          <button
                            type="button"
                            className="mt-btn mt-btn--primaire"
                            disabled={enCours === prise.id}
                            onClick={() => repondre(prise, 'taken')}
                          >
                            {t('Confirmer la prise')}
                          </button>
                          <button
                            type="button"
                            className="mt-btn mt-btn--secondaire"
                            disabled={enCours === prise.id}
                            onClick={() => repondre(prise, 'skipped')}
                          >
                            {t('Non prise')}
                          </button>
                        </div>
                      )}

                      {peutConfirmer && etat === 'upcoming' && (
                        <p className="accompagnement-attente">
                          {t('Vous pourrez confirmer cette prise à partir de {heure}.', { heure: prise.scheduled_at.slice(11, 16) })}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}


function ListeAlertes({ alertes, token, peutExaminer, alerteCible = null }) {
  const { t } = useLangue()
  const cibleRef = useRef(null)

  // Opened with "Examiner": bring the chosen alert into view and give it the focus
  useEffect(() => {
    if (alerteCible == null || !cibleRef.current) return
    cibleRef.current.scrollIntoView({ block: 'center' })
    cibleRef.current.focus({ preventScroll: true })
  }, [alerteCible])
  // Status changes made here (the list itself comes from the server)
  const [statutsModifies, setStatutsModifies] = useState({})
  const [enCours, setEnCours] = useState(null)
  const [erreur, setErreur] = useState('')

  // PATCH /api/alerts/{id}/review : only the assigned supervisor (checked again by Laravel)
  async function examiner(alerte, statut) {
    setEnCours(alerte.id)
    setErreur('')

    try {
      const reponse = await fetch(`${urlApi}/alerts/${alerte.id}/review`, {
        method: 'PATCH',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: statut }),
      })

      if (!reponse.ok) {
        const resultat = await reponse.json().catch(() => ({}))
        setErreur(resultat.message ?? 'Impossible de mettre à jour l’alerte.')
        return
      }

      setStatutsModifies((statuts) => ({ ...statuts, [alerte.id]: statut }))
    } catch {
      setErreur('Impossible de joindre Laravel.')
    } finally {
      setEnCours(null)
    }
  }

  return (
    <section className="tableau-carte">
      <h3>{t('Alertes récentes')}</h3>
      {erreur && <p role="alert">{t(erreur)}</p>}
      {alertes.length === 0 ? <p>{t('Aucune alerte récente.')}</p> : (
        <ul className="accompagnement-elements">
          {alertes.map((alerte) => {
            const statut = statutsModifies[alerte.id] ?? alerte.status

            const cible = alerte.id === alerteCible

            return (
              <li
                key={alerte.id}
                ref={cible ? cibleRef : undefined}
                tabIndex={cible ? -1 : undefined}
                data-cible={cible || undefined}
              >
                <div>
                  {cible && <span className="accompagnement-cible">{t('Alerte sélectionnée')}</span>}
                  <strong>{t(typesAlerte[alerte.type] ?? alerte.type)}</strong>
                  {alerte.medication_name && <div><bdi>{alerte.medication_name}</bdi></div>}
                  {alerte.created_at && <div className="accompagnement-detail"><bdi>{afficherDate(alerte.created_at)}</bdi></div>}
                </div>
                <div className="accompagnement-detail">
                  <span className="accompagnement-gravite" data-gravite={alerte.severity}>
                    {t(gravitesAlerte[alerte.severity] ?? alerte.severity)}
                  </span>
                  <span>{t(statutsAlerte[statut] ?? statut)}</span>
                </div>

                {peutExaminer && statut !== 'resolved' && (
                  <div className="accompagnement-actions-alerte">
                    {statut === 'new' && (
                      <button type="button" disabled={enCours === alerte.id} onClick={() => examiner(alerte, 'reviewed')}>
                        {t('Marquer comme examinée')}
                      </button>
                    )}
                    <button type="button" disabled={enCours === alerte.id} onClick={() => examiner(alerte, 'resolved')}>
                      {t('Marquer comme résolue')}
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
