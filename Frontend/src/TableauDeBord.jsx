import { useEffect, useRef, useState } from 'react'
import { useLangue } from './langue.js'
import StockMedicaments from './StockMedicaments.jsx'
import IndicateurObservance from './IndicateurObservance.jsx'
import RappelsPrises from './RappelsPrises.jsx'
import EspacePatient from './EspacePatient.jsx'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { lirePreferencesPatient } from './preferencesPatient.js'
import { completerHeuresConfirmation, priseConfirmeeEnRetard } from './retardPrise.js'
import { urlApi } from './configApi.js'

const statuts = {
  pending: 'À confirmer',
  taken: 'Confirmée',
  skipped: 'Non prise',
  missed: 'Sans réponse', // no answer at all (set by the system, never by a button)
}

const urlPlanning = `${urlApi}/schedules/today`
const intervalleActualisation = 30_000

// A dose can still be answered: not answered yet ("pending"),
// or without answer earlier today ("missed", Laravel accepts an answer the same day)
const estOuverte = (prise) => prise.status === 'pending' || prise.status === 'missed'

// Its time has passed: it must be "regularised" (confirmed or reported as not taken)
const aRegulariser = (prise) => Boolean(prise.can_mark_missed) || prise.status === 'missed'

function ActionsPrise({ prise, enCours, enregistrer, t }) {
  return (
    <div className="tableau-actions-prise">
      <button
        className="tableau-action-principale"
        type="button"
        disabled={enCours}
        onClick={() => enregistrer(prise, 'taken')}
      >
        {t('Confirmer la prise')}
      </button>

      {aRegulariser(prise) && (
        <button type="button" disabled={enCours} onClick={() => enregistrer(prise, 'skipped')}>
          {t('J’ai oublié')}
        </button>
      )}
    </div>
  )
}

export default function TableauDeBord({
  utilisateur,
  token,
  modeSimplifie = false,
  ouvrirSurNotifications,
  ...espace
}) {
  const { locale, t } = useLangue()
  const [prises, setPrises] = useState(null)
  const [messageChargement, setMessageChargement] = useState('Chargement des prises…')
  const [messageEnregistrement, setMessageEnregistrement] = useState('')
  const [confirmationEnCours, setConfirmationEnCours] = useState(false)
  const [versionStock, setVersionStock] = useState(0)
  const [alertesStock, setAlertesStock] = useState(null)
  const [versionObservance, setVersionObservance] = useState(0)
  const [observance, setObservance] = useState(null)
  const [maintenant, setMaintenant] = useState(() => Date.now())
  const [preferences] = useState(() => lirePreferencesPatient(utilisateur.id))
  const suiviPlanning = useRef(null)
  const lecturePlanning = useRef(null)
  // Increased when a dose is answered elsewhere (the bell): reloads today's doses right away
  const [versionPlanning, setVersionPlanning] = useState(0)

  useEffect(() => {
    function priseRepondueAilleurs() {
      setVersionPlanning((version) => version + 1)
      setVersionObservance((version) => version + 1)
      setVersionStock((version) => version + 1)
    }

    window.addEventListener('meditrack:dose-answered', priseRepondueAilleurs)
    return () => window.removeEventListener('meditrack:dose-answered', priseRepondueAilleurs)
  }, [])

  useEffect(() => {
    const minuterie = window.setInterval(() => {
      setMaintenant(Date.now())
    }, intervalleActualisation)

    return () => window.clearInterval(minuterie)
  }, [])

  useEffect(() => {
    if (confirmationEnCours) return

    if (!suiviPlanning.current || suiviPlanning.current.token !== token) {
      suiviPlanning.current = { token, jourGenere: null, heuresConfirmees: new Map() }
    }

    const suivi = suiviPlanning.current
    const controleur = new AbortController()
    lecturePlanning.current = controleur
    let minuteur
    let planningDisponible = true

    async function actualiserPlanning() {
      // Le jour du planning est calculé en UTC par Laravel.
      const jour = new Date().toISOString().slice(0, 10)
      const generer = suivi.jourGenere !== jour

      try {
        const reponse = await fetch(generer ? `${urlPlanning}/generate` : urlPlanning, {
          method: generer ? 'POST' : 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          cache: 'no-store',
          signal: controleur.signal,
        })

        if (controleur.signal.aborted) return

        if (!reponse.ok) {
          planningDisponible = ![404, 405].includes(reponse.status)
          if (!planningDisponible) setPrises(null)
          setMessageChargement(planningDisponible
            ? `Impossible de charger les prises (HTTP ${reponse.status}).`
            : 'Les prises du jour sont indisponibles avec cette version de l’API.')
          return
        }

        const resultat = await reponse.json()
        if (controleur.signal.aborted) return

        if (!Array.isArray(resultat?.data)) {
          setMessageChargement('Le format des prises renvoyées par Laravel est inattendu.')
          return
        }

        const prisesRecues = resultat.data.map((prise) => {
          const confirmation = suivi.heuresConfirmees.get(String(prise.id))
          return prise.status === 'taken' && !prise.confirmed_at && confirmation
            ? { ...prise, confirmed_at: confirmation }
            : prise
        })
        const liste = await completerHeuresConfirmation(prisesRecues, token, controleur.signal)
        if (controleur.signal.aborted) return

        suivi.jourGenere = jour
        suivi.heuresConfirmees = new Map(
          liste
            .filter((prise) => prise.status === 'taken' && prise.confirmed_at)
            .map((prise) => [String(prise.id), prise.confirmed_at])
        )
        setPrises(liste)
        setMessageChargement(liste.length === 0 ? 'Aucune prise enregistrée pour aujourd’hui.' : '')
      } catch {
        if (!controleur.signal.aborted) {
          setMessageChargement('Impossible d’obtenir une réponse de Laravel.')
        }
      } finally {
        if (!controleur.signal.aborted && planningDisponible) {
          minuteur = window.setTimeout(actualiserPlanning, intervalleActualisation)
        }
      }
    }

    actualiserPlanning()
    return () => {
      controleur.abort()
      window.clearTimeout(minuteur)
    }
  }, [token, confirmationEnCours, versionPlanning])

  async function enregistrerPrise(prise, statut) {
    if (confirmationEnCours) return

    const suivi = suiviPlanning.current
    lecturePlanning.current?.abort()
    setConfirmationEnCours(true)
    setMessageEnregistrement('')

    try {
      const reponse = await fetch(`${urlApi}/doses`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          dose_record_id: prise.id,
          status: statut,
        }),
      })

      if (!reponse.ok) {
        const resultat = reponse.status === 409 ? await reponse.json() : {}
        setMessageEnregistrement(
          resultat.message ?? `Enregistrement impossible (HTTP ${reponse.status}).`
        )
        return
      }

      const resultatPrise = await reponse.json().catch(() => ({}))

      // The dose is always recorded; if the recorded stock was too low, invite the user to update it
      if (statut === 'taken' && resultatPrise?.stock?.needs_correction) {
        setMessageEnregistrement(
          'Prise enregistrée. Le stock enregistré était insuffisant : pensez à le mettre à jour dans « Mes médicaments ».'
        )
      }

      const [priseEnregistree] = await completerHeuresConfirmation(
        [{ ...prise, status: statut, can_mark_missed: false }],
        token
      )

      if (priseEnregistree.confirmed_at) {
        suivi.heuresConfirmees.set(String(prise.id), priseEnregistree.confirmed_at)
      }

      setPrises((liste) =>
        liste.map((element) => element.id === prise.id ? priseEnregistree : element)
      )
      setVersionObservance((version) => version + 1)

      if (statut === 'taken') {
        setVersionStock((version) => version + 1)
      }
    } catch {
      setMessageEnregistrement('Impossible d’obtenir une réponse de Laravel.')
    } finally {
      setConfirmationEnCours(false)
    }
  }

  const prisesDuJour = prises ?? []
  const prisesConfirmees = prisesDuJour.filter((prise) => prise.status === 'taken')
  const prisesRestantes = prisesDuJour.filter(estOuverte)
  const prisesDues = prisesRestantes.filter(aRegulariser)
  const prochainePrise = prisesRestantes.find((prise) => !aRegulariser(prise))
  const priseEnAvant = modeSimplifie ? null : prisesDues[0] ?? prochainePrise
  const message = messageEnregistrement || messageChargement

  const nombreAlertes = alertesStock?.length ?? 0
  const afficherRappels = preferences.afficherRappels && prisesDuJour.length > 0
  const afficherAlertesStock = preferences.afficherAlertesStock && nombreAlertes > 0
  const afficherNotifications = afficherRappels || afficherAlertesStock
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: 'full',
  }).format(new Date(maintenant))
  const heure = new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(new Date(maintenant))
  const tauxObservance = observance?.rate == null
    ? '—'
    : new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
      .format(observance.rate / 100)
  const prenom = utilisateur.name?.trim().split(/\s+/)[0]

  const montrerNotifications = !modeSimplifie && (afficherNotifications || ouvrirSurNotifications)

  useEffect(() => {
    if (ouvrirSurNotifications) {
      document.getElementById('tableau-notifications')?.focus()
    }
  }, [ouvrirSurNotifications])

  return (
    <EspacePatient
      {...espace}
      utilisateur={utilisateur}
      token={token}
      pageActive={ouvrirSurNotifications ? 'notifications' : 'tableauDeBord'}
      afficherLienNotifications={montrerNotifications}
    >
      <main className="tableau-jour" data-mode-simplifie={modeSimplifie}>
        <div className="tableau-titre">
          {modeSimplifie ? (
            <>
              <h1>{t('Mode simplifié')}</h1>
              <button type="button" onClick={espace.ouvrirTableauDeBord}>
                {t('Revenir au tableau de bord complet')}
              </button>
            </>
          ) : (
            <>
              <div>
                <h1>{t('Bonjour,')} <bdi>{prenom}</bdi></h1>
                <p>{t('Voici les prises enregistrées dans votre traitement pour aujourd’hui.')}</p>
              </div>
              <p className="tableau-date">
                <strong>{date}</strong>
                <span><bdi>{heure}</bdi> · <bdi>{utilisateur.name}</bdi></span>
              </p>
            </>
          )}
        </div>

        {priseEnAvant && (
          <section
            className="tableau-carte tableau-prise-en-avant"
            data-a-regulariser={aRegulariser(priseEnAvant)}
            aria-labelledby="titre-prise-en-avant"
          >
            <div className="tableau-ligne-prise">
              <p className="tableau-prochaine">
                {t(aRegulariser(priseEnAvant) ? 'Prise à régulariser' : 'Prochaine prise prévue')}
              </p>
              <span className="tableau-statut" data-statut={aRegulariser(priseEnAvant) ? 'due' : 'pending'}>
                {t(aRegulariser(priseEnAvant) ? 'À confirmer' : 'À venir')}
              </span>
            </div>
            <div className="tableau-prise-en-avant-detail">
              <h2 id="titre-prise-en-avant">
                <bdi>{priseEnAvant.medication_name}</bdi>
                {priseEnAvant.dosage && <> <bdi>{priseEnAvant.dosage}</bdi></>}
              </h2>
              <time dir="ltr">{priseEnAvant.scheduled_at.slice(11, 16)}</time>
            </div>
            <ActionsPrise
              prise={priseEnAvant}
              enCours={confirmationEnCours}
              enregistrer={enregistrerPrise}
              t={t}
            />
            {message && <p role="status">{t(message)}</p>}
          </section>
        )}

        {!modeSimplifie && (
          <dl className="tableau-resume" aria-label={t('Résumé de la journée')}>
            <div>
              <dt>{t('Prises confirmées aujourd’hui')} <IconeMediTrack nom="confirmee" /></dt>
              <dd>{prises === null ? '—' : t('{confirmees} sur {total}', {
                confirmees: prisesConfirmees.length,
                total: prisesDuJour.length,
              })}</dd>
            </div>
            <div>
              <dt>{t('Prises à confirmer')} <IconeMediTrack nom="horloge" /></dt>
              <dd>{prises === null ? '—' : prisesRestantes.length}</dd>
              {prochainePrise && (
                <dd className="tableau-resume-detail">
                  <bdi>{prochainePrise.medication_name}</bdi> · <bdi>{prochainePrise.scheduled_at.slice(11, 16)}</bdi>
                </dd>
              )}
            </div>
            <div>
              <dt>{t('Médicaments à stock faible')} <IconeMediTrack nom="stock" /></dt>
              <dd>{alertesStock === null ? '—' : nombreAlertes}</dd>
              {nombreAlertes > 0 && <dd className="tableau-resume-detail"><bdi>{alertesStock[0].name}</bdi></dd>}
            </div>
            <div>
              <dt>{t('Observance sur 7 jours')} <IconeMediTrack nom="confirmee" /></dt>
              <dd>{tauxObservance}</dd>
              {observance?.total > 0 && (
                <dd className="tableau-resume-detail">
                  {t('{confirmees} prise(s) confirmée(s) sur {total} renseignée(s)', {
                    confirmees: observance.confirmed,
                    total: observance.total,
                  })}
                </dd>
              )}
            </div>
          </dl>
        )}

        <div className="tableau-grille">
          <section className="tableau-chronologie" aria-labelledby="titre-prises">
            <div className="tableau-chronologie-titre">
              <h2 id="titre-prises">{t('Prises du jour')}</h2>
              <button type="button" onClick={espace.ouvrirHistorique}>
                <IconeMediTrack nom="horloge" /> {t('Historique des prises')}
              </button>
            </div>

            {message && !priseEnAvant && <p role="status">{t(message)}</p>}

            {prisesDuJour.length > 0 && (
              <ul className="tableau-liste-prises">
                {prisesDuJour.map((prise) => (
                  <li key={prise.id} className="tableau-prise">
                    <div className="tableau-ligne-prise">
                      <div>
                        <time className="tableau-heure" dir="ltr">{prise.scheduled_at.slice(11, 16)}</time>
                        <strong><bdi>{prise.medication_name}</bdi></strong>
                        {prise.dosage && <> (<bdi>{prise.dosage}</bdi>)</>}
                      </div>
                      <span className="tableau-statut" data-statut={prise.status}>
                        {t(priseConfirmeeEnRetard(prise)
                          ? 'Confirmée en retard'
                          : (statuts[prise.status] ?? prise.status))}
                      </span>
                    </div>

                    {estOuverte(prise) && prise.id !== priseEnAvant?.id && (
                      <ActionsPrise
                        prise={prise}
                        enCours={confirmationEnCours}
                        enregistrer={enregistrerPrise}
                        t={t}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}

            <p className="tableau-aide">
              {t('Une prise est marquée comme effectuée après votre confirmation.')}
            </p>
          </section>

          {!modeSimplifie && (
            <div className="tableau-suivi">
              <div className="tableau-carte">
                <StockMedicaments
                  key={`stock-${versionStock}`}
                  token={token}
                  idPatient={utilisateur.id}
                  recevoirAlertesStock={setAlertesStock}
                  afficherAlerteStock={preferences.afficherAlertesStock}
                />
                <button className="tableau-voir-stock" type="button" onClick={espace.ouvrirMedicaments}>
                  {t('Voir mes médicaments')}
                </button>
              </div>

              <div className="tableau-carte">
                <IndicateurObservance
                  key={`observance-${versionObservance}`}
                  token={token}
                  recevoirIndicateur={setObservance}
                />
              </div>

              {montrerNotifications && (
                <section id="tableau-notifications" className="tableau-carte" tabIndex={-1}>
                  <h2>{t('Notifications récentes')}</h2>

                  {!afficherNotifications && <p>{t('Aucune notification récente.')}</p>}

                  {afficherRappels && (
                    <RappelsPrises rappels={prisesDues} />
                  )}

                  {afficherAlertesStock && (
                    <div className="tableau-alertes-stock">
                      <h3>{t('Alertes de stock faible')}</h3>

                      {alertesStock.map((medicament) => (
                        <p key={medicament.id}>
                          <strong>{medicament.name}</strong>
                          {' · '}{t('Stock restant')}{' '}
                          {Number(medicament.current_stock).toLocaleString(locale)}{' '}
                          {t(medicament.stock_unit)}
                          {' · '}{t('Seuil')}{' '}
                          {Number(medicament.minimum_threshold).toLocaleString(locale)}{' '}
                          {t(medicament.stock_unit)}
                        </p>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </main>
    </EspacePatient>
  )
}
