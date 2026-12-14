import { useEffect, useState } from 'react'
import { utiliserLangue } from './langue.js'
import StockMedicaments from './StockMedicaments.jsx'
import IndicateurObservance from './IndicateurObservance.jsx'
import RappelsPrises from './RappelsPrises.jsx'
import EspacePatient from './EspacePatient.jsx'
import { completerHeuresConfirmation, priseConfirmeeEnRetard } from './retardPrise.js'

const statuts = {
  pending: 'À confirmer',
  taken: 'Confirmée',
  skipped: 'Non prise',
  missed: 'Oubliée',
}

function heurePrise(prise) {
  return new Date(prise.scheduled_at.replace(' ', 'T')).getTime()
}

export default function TableauDeBord({
  utilisateur,
  token,
  ouvrirSurNotifications,
  ...espace
}) {
  const { locale, t } = utiliserLangue()
  const [prises, setPrises] = useState(null)
  const [message, setMessage] = useState('Chargement des prises…')
  const [confirmationEnCours, setConfirmationEnCours] = useState(false)
  const [versionStock, setVersionStock] = useState(0)
  const [alertesStock, setAlertesStock] = useState(null)
  const [versionObservance, setVersionObservance] = useState(0)
  const [maintenant, setMaintenant] = useState(() => Date.now())

  useEffect(() => {
    const minuterie = window.setInterval(() => {
      setMaintenant(Date.now())
    }, 30_000)

    return () => window.clearInterval(minuterie)
  }, [])

  useEffect(() => {
    const controleur = new AbortController()

    async function chargerPrises() {
      try {
        const reponse = await fetch(
          'http://127.0.0.1:8000/api/schedules/today/generate',
          {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              Authorization: `Bearer ${token}`,
            },
            signal: controleur.signal,
          }
        )

        if (controleur.signal.aborted) return

        if (!reponse.ok) {
          setMessage(`Impossible de charger les prises (HTTP ${reponse.status}).`)
          return
        }

        const resultat = await reponse.json()
        if (controleur.signal.aborted) return

        if (!Array.isArray(resultat?.data)) {
          setMessage('Le format des prises renvoyées par Laravel est inattendu.')
          return
        }

        const liste = await completerHeuresConfirmation(resultat.data, token, controleur.signal)
        if (controleur.signal.aborted) return

        setPrises(liste)
        setMessage(
          liste.length === 0
            ? 'Aucune prise enregistrée pour aujourd’hui.'
            : ''
        )
      } catch {
        if (!controleur.signal.aborted) {
          setMessage('Impossible d’obtenir une réponse de Laravel.')
        }
      }
    }

    chargerPrises()
    return () => controleur.abort()
  }, [token])

  async function enregistrerPrise(prise, statut) {
    setConfirmationEnCours(true)
    setMessage('')

    try {
      const reponse = await fetch('http://127.0.0.1:8000/api/doses', {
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
        setMessage(
          resultat.message ?? `Enregistrement impossible (HTTP ${reponse.status}).`
        )
        return
      }

      const [priseEnregistree] = await completerHeuresConfirmation(
        [{ ...prise, status: statut, can_mark_missed: false }],
        token
      )

      setPrises((liste) =>
        liste.map((element) => element.id === prise.id ? priseEnregistree : element)
      )
      setVersionObservance((version) => version + 1)

      if (statut === 'taken') {
        setVersionStock((version) => version + 1)
      }
    } catch {
      setMessage('Impossible d’obtenir une réponse de Laravel.')
    } finally {
      setConfirmationEnCours(false)
    }
  }

  const prisesDuJour = prises ?? []
  const prisesConfirmees = prisesDuJour.filter((prise) => prise.status === 'taken')
  const prisesRestantes = prisesDuJour.filter((prise) => prise.status === 'pending')
  const prochainePrise = prisesRestantes
    .filter((prise) => heurePrise(prise) >= maintenant)
    .sort((a, b) => heurePrise(a) - heurePrise(b))[0]
  const prisesAffichees = prochainePrise
    ? [prochainePrise, ...prisesDuJour.filter((prise) => prise.id !== prochainePrise.id)]
    : prisesDuJour

  const nombreAlertes = alertesStock?.length ?? 0
  const afficherNotifications = prisesDuJour.length > 0 || nombreAlertes > 0
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: 'full',
  }).format(new Date(maintenant))

  const montrerNotifications = afficherNotifications || ouvrirSurNotifications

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
      pageActive="tableauDeBord"
      afficherLienNotifications={montrerNotifications}
    >
      <main>
        <div className="tableau-titre">
          <div>
            <h1>{t('Tableau de bord')}</h1>
            <p>{t('Bonjour,')} <bdi>{utilisateur.name}</bdi></p>
          </div>
          <p className="tableau-date">{date}</p>
        </div>

        <dl className="tableau-resume" aria-label={t('Résumé de la journée')}>
          <div>
            <dt>{t('Prises confirmées aujourd’hui')}</dt>
            <dd>{prises === null ? '—' : prisesConfirmees.length}</dd>
          </div>
          <div>
            <dt>{t('Prises à confirmer')}</dt>
            <dd>{prises === null ? '—' : prisesRestantes.length}</dd>
          </div>
          <div>
            <dt>{t('Médicaments à stock faible')}</dt>
            <dd>{alertesStock === null ? '—' : nombreAlertes}</dd>
          </div>
        </dl>

        <div className="tableau-grille">
          <section className="tableau-carte" aria-labelledby="titre-prises">
            <h2 id="titre-prises">{t('Prises du jour')}</h2>

            {message && <p role="status">{t(message)}</p>}

            {prisesAffichees.length > 0 && (
              <ul className="tableau-liste-prises">
                {prisesAffichees.map((prise) => (
                  <li
                    key={prise.id}
                    className="tableau-prise"
                    data-prochaine={prise.id === prochainePrise?.id}
                  >
                    {prise.id === prochainePrise?.id && (
                      <p className="tableau-prochaine">{t('Prochaine prise prévue')}</p>
                    )}
                    <div className="tableau-ligne-prise">
                      <div>
                        <strong className="tableau-heure" dir="ltr">{prise.scheduled_at.slice(11, 16)}</strong>
                        <strong>{prise.medication_name}</strong>
                        {prise.dosage && ` (${prise.dosage})`}
                      </div>
                      <span className="tableau-statut" data-statut={prise.status}>
                        {t(priseConfirmeeEnRetard(prise)
                          ? 'Confirmée en retard'
                          : (statuts[prise.status] ?? prise.status))}
                      </span>
                    </div>

                    {prise.status === 'pending' && (
                      <div className="tableau-actions-prise">
                        <button
                          className="tableau-action-principale"
                          type="button"
                          disabled={confirmationEnCours}
                          onClick={() => enregistrerPrise(prise, 'taken')}
                        >
                          {t('Confirmer la prise')}
                        </button>

                        {prise.can_mark_missed && (
                          <button
                            type="button"
                            disabled={confirmationEnCours}
                            onClick={() => enregistrerPrise(prise, 'missed')}
                          >
                            {t('J’ai oublié')}
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <p className="tableau-aide">
              {t('Une prise est marquée comme effectuée après votre confirmation.')}
            </p>
          </section>

          <div className="tableau-suivi">
            <div className="tableau-carte">
              <StockMedicaments
                key={`stock-${versionStock}`}
                token={token}
                recevoirAlertesStock={setAlertesStock}
              />
            </div>

            <div className="tableau-carte">
              <IndicateurObservance
                key={`observance-${versionObservance}`}
                token={token}
              />
            </div>

            {montrerNotifications && (
              <section id="tableau-notifications" className="tableau-carte" tabIndex={-1}>
                <h2>{t('Notifications récentes')}</h2>

                {!afficherNotifications && <p>{t('Aucune notification récente.')}</p>}

                {prisesDuJour.length > 0 && (
                  <RappelsPrises
                    key={`rappels-${versionObservance}`}
                    token={token}
                  />
                )}

                {nombreAlertes > 0 && (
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
        </div>
      </main>
    </EspacePatient>
  )
}
