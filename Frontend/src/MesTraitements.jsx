import { useEffect, useState } from 'react'
import { useLangue } from './langue.js'
import AjouterTraitement from './AjouterTraitement.jsx'
import ModifierTraitement from './ModifierTraitement.jsx'
import ModifierFinTraitement from './ModifierFinTraitement.jsx'
import AnnulerPlanification from './AnnulerPlanification.jsx'
import { urlApi } from './configApi.js'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import './Traitements.css'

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
  const chargement = message === 'Chargement des traitements…'
  const groupes = [
    { statut: 'Actif', titre: 'En cours' },
    { statut: 'À venir', titre: 'À venir' },
    { statut: 'Terminé', titre: 'Terminés' },
  ].map((groupe) => ({
    ...groupe,
    liste: traitements.filter((traitement) => afficherStatutTraitement(traitement) === groupe.statut),
  }))

  return (
    <main className="accueil traitements mt-zone">
      <header className="traitements-entete">
        <div>
          <h1>{t(titre)}</h1>
          <p>{t('Vos médicaments planifiés : horaires, durée et quantité à chaque prise.')}</p>
        </div>
        <div className="traitements-actions">
          <button type="button" className="mt-btn mt-btn--secondaire" onClick={retournerTableauDeBord}>
            {t(libelleRetour)}
          </button>
          <button
            type="button"
            className="mt-btn mt-btn--primaire"
            disabled={message === traitementsIndisponibles || chargement}
            onClick={() => setFormulaireOuvert(true)}
          >
            <IconeMediTrack nom="ajouter" />
            {t('Ajouter un traitement')}
          </button>
        </div>
      </header>

      {chargement && (
        <div className="traitements-grille" aria-hidden="true">
          <div className="mt-squelette traitements-squelette" />
          <div className="mt-squelette traitements-squelette" />
        </div>
      )}

      {messageListe && !chargement && (
        <div className="mt-vide" role="status">
          <IconeMediTrack nom="traitements" />
          <p>{t(messageListe)}</p>
        </div>
      )}

      {groupes.filter((groupe) => groupe.liste.length > 0).map((groupe) => {
        const contenu = (
          <ul className="traitements-grille">
            {groupe.liste.map((traitement) => (
              <li key={traitement.id} className="mt-carte traitement" data-statut={groupe.statut}>
                <div className="traitement-titre">
                  <h3>
                    <bdi>{traitement.medication_name}</bdi>
                    {traitement.dosage && <span> <bdi>{traitement.dosage}</bdi></span>}
                  </h3>
                  <span className="mt-badge" data-ton={groupe.statut === 'Actif' ? 'succes' : groupe.statut === 'À venir' ? 'info' : 'neutre'}>
                    {t(groupe.statut)}
                  </span>
                </div>

                {Array.isArray(traitement.intake_times) && traitement.intake_times.length > 0 ? (
                  <ul className="traitement-heures" aria-label={t('Horaires de prise')}>
                    {traitement.intake_times.map((heure) => (
                      <li key={heure}>
                        <IconeMediTrack nom="horloge" />
                        <bdi dir="ltr">{heure.slice(0, 5)}</bdi>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="traitement-note">{t('Aucun horaire enregistré.')}</p>
                )}

                <dl className="traitement-details">
                  <div>
                    <dt>{t('Fréquence')}</dt>
                    <dd>
                      {Number(traitement.interval_days) === 1
                        ? t('Tous les jours')
                        : `${t('Tous les')} ${Number(traitement.interval_days).toLocaleString(locale)} ${t('jours')}`}
                    </dd>
                  </div>
                  <div>
                    <dt>{t('Quantité par prise')}</dt>
                    <dd>
                      {Number(traitement.quantity_per_dose).toLocaleString(locale)}{' '}
                      {t(traitement.stock_unit)}
                    </dd>
                  </div>
                  <div>
                    <dt>{t('Période')}</dt>
                    <dd>
                      {traitement.start_date && (
                        <span>{t('Début le')} <bdi dir="ltr">{afficherDate(traitement.start_date)}</bdi></span>
                      )}
                      <span>
                        {traitement.end_date ? (
                          <>{t('Fin le')} <bdi dir="ltr">{afficherDate(traitement.end_date)}</bdi></>
                        ) : (
                          t('Sans date de fin')
                        )}
                      </span>
                    </dd>
                  </div>
                </dl>

                {traitement.instructions && (
                  <p className="traitement-note">
                    <strong>{t('Instructions')} :</strong> <bdi>{traitement.instructions}</bdi>
                  </p>
                )}

                {(() => {
                  // No dose answered yet → a wrong entry can be deleted.
                  // With answers → it is history: it can only be stopped (end date).
                  // (Older API without answered_doses: only upcoming treatments, as before.)
                  const supprimable = traitement.answered_doses === undefined
                    ? groupe.statut === 'À venir'
                    : traitement.answered_doses === 0
                  const actif = traitement.status === 'active'
                  if (!actif && !supprimable) return null

                  return (
                    <div className="traitement-gestion">
                      {actif && groupe.statut === 'À venir' && (
                        <button
                          type="button"
                          className="mt-btn mt-btn--secondaire mt-btn--petit"
                          onClick={() => setTraitementAModifier(traitement)}
                        >
                          {t('Modifier le traitement')}
                        </button>
                      )}

                      {actif && groupe.statut !== 'Terminé' && (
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

                      {supprimable ? (
                        <AnnulerPlanification
                          token={token}
                          traitement={traitement}
                          planificationAnnulee={() =>
                            setTraitements((liste) =>
                              liste.filter((element) => element.id !== traitement.id)
                            )
                          }
                        />
                      ) : (
                        <p className="traitement-aide">
                          {t('Des prises ont déjà reçu une réponse : ce traitement reste dans l’historique. Pour corriger une erreur, arrêtez-le avec une date de fin puis ajoutez le bon traitement.')}
                        </p>
                      )}
                    </div>
                  )
                })()}
              </li>
            ))}
          </ul>
        )

        return groupe.statut === 'Terminé' ? (
          <details key={groupe.statut} className="traitements-groupe traitements-termines">
            <summary>
              <h2>{t(groupe.titre)}</h2>
              <span className="mt-badge" data-ton="neutre">{groupe.liste.length}</span>
            </summary>
            {contenu}
          </details>
        ) : (
          <section key={groupe.statut} className="traitements-groupe">
            <h2>
              {t(groupe.titre)} <span className="mt-badge" data-ton="neutre">{groupe.liste.length}</span>
            </h2>
            {contenu}
          </section>
        )
      })}
    </main>
  )
}
