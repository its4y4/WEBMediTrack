import { useEffect, useState } from 'react'
import { utiliserLangue } from './langue.js'
import { priseConfirmeeEnRetard } from './retardPrise.js'
import './SuiviPatients.css'

const urlPatients = 'http://127.0.0.1:8000/api/accompagnement/patients'

const statutsPrise = {
  pending: 'À confirmer',
  taken: 'Confirmée',
  missed: 'Oubliée',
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

function utiliserDonnees(chemin, token) {
  const [lecture, setLecture] = useState({ chargement: true })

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
          setLecture({ erreur })
          return
        }

        const resultat = await reponse.json()
        if (!controleur.signal.aborted) {
          setLecture({ donnees: resultat?.data })
        }
      } catch {
        if (!controleur.signal.aborted) {
          setLecture({ erreur: 'Impossible de joindre Laravel.' })
        }
      }
    }

    setLecture({ chargement: true })
    charger()
    return () => controleur.abort()
  }, [chemin, token])

  return lecture
}

function afficherDate(dateHeure) {
  return dateHeure.slice(0, 10).split('-').reverse().join('/')
}

export default function SuiviPatients({ token, role }) {
  const { t } = utiliserLangue()
  const [patientChoisi, setPatientChoisi] = useState(null)
  const { donnees, erreur, chargement } = utiliserDonnees(urlPatients, token)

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

      {patient && <FichePatient key={patient.id} patient={patient} token={token} />}
    </div>
  )
}

function FichePatient({ patient, token }) {
  const { t } = utiliserLangue()
  const { donnees, erreur, chargement } = utiliserDonnees(`${urlPatients}/${patient.id}`, token)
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
      {Array.isArray(donnees?.alertes) && <ListeAlertes alertes={donnees.alertes} />}
    </section>
  )
}


function ListePrises({ titre, prises, historique = false }) {
  const { t } = utiliserLangue()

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


function ListeAlertes({ alertes }) {
  const { t } = utiliserLangue()

  return (
    <section className="tableau-carte">
      <h3>{t('Alertes récentes')}</h3>
      {alertes.length === 0 ? <p>{t('Aucune alerte récente.')}</p> : (
        <ul className="accompagnement-elements">
          {alertes.map((alerte) => (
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
                <span>{t(statutsAlerte[alerte.status] ?? alerte.status)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
