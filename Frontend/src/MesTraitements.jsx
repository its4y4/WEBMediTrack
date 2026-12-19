import { useEffect, useState } from 'react'
import { useLangue } from './langue.js'
import AjouterTraitement from './AjouterTraitement.jsx'
import ModifierTraitement from './ModifierTraitement.jsx'
import ModifierFinTraitement from './ModifierFinTraitement.jsx'
import AnnulerPlanification from './AnnulerPlanification.jsx'
import { urlApi } from './configApi.js'

const traitementsIndisponibles = 'Les traitements sont indisponibles avec cette version de l’API.'

function afficherDate(date) {
  return date.split('-').reverse().join('/')
}

function afficherStatutTraitement(traitement) {
  const dateLocale = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Africa/Casablanca',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

  const aujourdHui = dateLocale.split('/').reverse().join('-')

  if (
    traitement.status === 'ended' ||
    (traitement.end_date && traitement.end_date.slice(0, 10) < aujourdHui)
  ) {
    return 'Terminé'
  }

  if (traitement.start_date && traitement.start_date.slice(0, 10) > aujourdHui) {
    return 'À venir'
  }

  return 'Actif'
}

// Also used in the tutor space (feature B, B7): the tutor passes the patient's id,
// a title and the label of the back button. Laravel checks can_manage_treatments.
export default function MesTraitements({
  token,
  idPatient,
  retournerTableauDeBord,
  titre = 'Mes traitements',
  libelleRetour = 'Retour au tableau de bord',
}) {
  const { locale, t } = useLangue()
  const [traitements, setTraitements] = useState([])
  const [message, setMessage] = useState('Chargement des traitements…')
  const [formulaireOuvert, setFormulaireOuvert] = useState(false)
  const [traitementAModifier, setTraitementAModifier] = useState(null)

  useEffect(() => {
    if (formulaireOuvert) return

    const controleur = new AbortController()

    async function chargerTraitements() {
      try {
        const filtrePatient = idPatient ? `?patient_id=${encodeURIComponent(idPatient)}` : ''
        const reponse = await fetch(`${urlApi}/schedules${filtrePatient}`, {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          signal: controleur.signal,
        })

        if (controleur.signal.aborted) return

        if (!reponse.ok) {
          setMessage([404, 405].includes(reponse.status)
            ? traitementsIndisponibles
            : `Chargement impossible (HTTP ${reponse.status}).`)
          return
        }

        const resultat = await reponse.json()
        if (controleur.signal.aborted) return

        if (!Array.isArray(resultat?.data)) {
          setMessage('La réponse de Laravel contient un format inattendu.')
          return
        }

        setTraitements(resultat.data)
        setMessage('')
      } catch {
        if (!controleur.signal.aborted) {
          setMessage('Impossible d’obtenir une réponse de Laravel.')
        }
      }
    }

    chargerTraitements()
    return () => controleur.abort()
  }, [token, idPatient, formulaireOuvert])

  if (formulaireOuvert) {
    return (
      <AjouterTraitement
        token={token}
        idPatient={idPatient}
        retournerListe={() => {
          setTraitements([])
          setMessage('Chargement des traitements…')
          setFormulaireOuvert(false)
        }}
      />
    )
  }

  if (traitementAModifier) {
    return (
      <ModifierTraitement
        token={token}
        traitement={traitementAModifier}
        retournerListe={() => setTraitementAModifier(null)}
        traitementModifie={(modification) => {
          setTraitements((liste) =>
            liste.map((element) =>
              element.id === traitementAModifier.id ? { ...element, ...modification } : element
            )
          )
          setTraitementAModifier(null)
        }}
      />
    )
  }

  const messageListe = message || (traitements.length === 0 ? 'Aucun traitement enregistré.' : '')

  return (
    <main className="accueil">
      <h1>{t(titre)}</h1>

      <button
        type="button"
        disabled={message === traitementsIndisponibles || message === 'Chargement des traitements…'}
        onClick={() => setFormulaireOuvert(true)}
      >
        {t('Ajouter un traitement')}
      </button>

      <button type="button" onClick={retournerTableauDeBord}>
        {t(libelleRetour)}
      </button>

      {messageListe && <p role="status">{t(messageListe)}</p>}

      {traitements.length > 0 && (
        <ul>
          {traitements.map((traitement) => (
            <li key={traitement.id}>
              <strong>{traitement.medication_name}</strong>
              {traitement.dosage && ` (${traitement.dosage})`}

              {traitement.start_date && (
                <p>{t('Début le')} <bdi dir="ltr">{afficherDate(traitement.start_date)}</bdi></p>
              )}

              {traitement.end_date && (
                <p>{t('Fin le')} <bdi dir="ltr">{afficherDate(traitement.end_date)}</bdi></p>
              )}

              <p>
                {Number(traitement.interval_days) === 1
                  ? t('Tous les jours')
                  : `${t('Tous les')} ${Number(traitement.interval_days).toLocaleString(locale)} ${t('jours')}`}
              </p>

              <p>
                {t('Quantité par prise')}{' '}
                {Number(traitement.quantity_per_dose).toLocaleString(locale)}{' '}
                {t(traitement.stock_unit)}
              </p>

              {Array.isArray(traitement.intake_times) &&
              traitement.intake_times.length > 0 ? (
                <p>
                  {t('Horaires de prise')}{' '}
                  <bdi dir="ltr">{traitement.intake_times.map((heure) => heure.slice(0, 5)).join(', ')}</bdi>
                </p>
              ) : (
                <p>{t('Aucun horaire enregistré.')}</p>
              )}

              {traitement.instructions && (
                <p>
                  {t('Instructions')} : <bdi>{traitement.instructions}</bdi>
                </p>
              )}

              <p>{t(afficherStatutTraitement(traitement))}</p>

              {traitement.status === 'active' &&
                afficherStatutTraitement(traitement) === 'À venir' && (
                  <>
                    <button type="button" onClick={() => setTraitementAModifier(traitement)}>
                      {t('Modifier le traitement')}
                    </button>

                    <AnnulerPlanification
                      token={token}
                      traitement={traitement}
                      planificationAnnulee={() =>
                        setTraitements((liste) =>
                          liste.filter((element) => element.id !== traitement.id)
                        )
                      }
                    />
                  </>
                )}

              {traitement.status === 'active' && (
                <ModifierFinTraitement
                  token={token}
                  traitement={traitement}
                  traitementModifie={(modification) =>
                    setTraitements((liste) =>
                      liste.map((element) =>
                        element.id === traitement.id
                          ? { ...element, end_date: modification.end_date }
                          : element
                      )
                    )
                  }
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
