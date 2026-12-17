import { useEffect, useState } from 'react'
import { useLangue } from './langue.js'
import { priseConfirmeeEnRetard } from './retardPrise.js'
import './SuiviPatients.css'
import { urlApi } from './configApi.js'

const urlPatients = `${urlApi}/accompagnement/patients`

const statutsPrise = {
  pending: 'À confirmer',
  taken: 'Confirmée',
  missed: 'Sans réponse',
  skipped: 'Non prise',
}

const typesAlerte = {
  missed_dose: 'Prise oubliée',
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

export default function SuiviPatients({ token, role }) {
  const { t } = useLangue()
  const [patientChoisi, setPatientChoisi] = useState(null)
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

      {patient && <FichePatient key={patient.id} patient={patient} token={token} role={role} />}
    </div>
  )
}

function FichePatient({ patient, token, role }) {
  const { t } = useLangue()
  const { donnees, erreur, chargement } = useDonnees(`${urlPatients}/${patient.id}`, token)
  const sectionsVisibles = donnees && [
    donnees.planning, donnees.historique, donnees.alertes,
  ].some(Array.isArray)

  return (
    <section className="accompagnement-fiche" aria-labelledby="accompagnement-fiche-titre">
      <h2 id="accompagnement-fiche-titre"><bdi>{patient.name}</bdi></h2>
      {chargement && <p role="status">{t('Chargement du suivi…')}</p>}
      {erreur && <p role="alert">{t(erreur)}</p>}
      {!chargement && !erreur && !donnees && (
        <p role="alert">{t('Impossible de charger le suivi des patients.')}</p>
      )}
      {donnees && !sectionsVisibles && <p>{t('Aucune donnée de suivi autorisée pour ce patient.')}</p>}

      {Array.isArray(donnees?.planning) && (
        <ListePrises titre="Prises du jour" prises={donnees.planning} />
      )}
      {Array.isArray(donnees?.historique) && (
        <ListePrises titre="Historique des prises" prises={donnees.historique} historique />
      )}
      {Array.isArray(donnees?.alertes) && (
        <ListeAlertes alertes={donnees.alertes} token={token} peutExaminer={role === 'supervisor'} />
      )}
    </section>
  )
}


function ListePrises({ titre, prises, historique = false }) {
  const { t } = useLangue()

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
              const statut = priseConfirmeeEnRetard(prise)
                ? 'Confirmée en retard'
                : statutsPrise[prise.status ?? 'pending']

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
                  <span
                    className="tableau-statut"
                    data-statut={
                      priseConfirmeeEnRetard(prise)
                        ? 'late'
                        : prise.status ?? 'pending'
                    }
                  >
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
                {groupe.prises.map((prise) => {
                  const statut = priseConfirmeeEnRetard(prise)
                    ? 'Confirmée en retard'
                    : statutsPrise[prise.status ?? 'pending']

                  return (
                    <li key={prise.id}>
                      <bdi dir="ltr">{prise.intake_time.slice(0, 5)}</bdi>
                        <span
                          className="tableau-statut"
                          data-statut={priseConfirmeeEnRetard(prise)
                            ? 'late'
                            : prise.status ?? 'pending'}
                        >
                          {t(statut ?? prise.status)}
                        </span>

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


function ListeAlertes({ alertes, token, peutExaminer }) {
  const { t } = useLangue()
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

            return (
              <li key={alerte.id}>
                <div>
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
