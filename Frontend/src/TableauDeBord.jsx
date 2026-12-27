import { useEffect, useRef, useState } from 'react'
import { libelleForme } from './formesMedicament.js'
import { useLangue } from './langue.js'
import StockAttention from './StockAttention.jsx'
import IndicateurObservance from './IndicateurObservance.jsx'
import EspacePatient from './EspacePatient.jsx'
import { IconeForme, IconeMediTrack } from './IdentiteMediTrack.jsx'
import { lirePreferencesPatient } from './preferencesPatient.js'
import { completerHeuresConfirmation, priseConfirmeeEnRetard } from './retardPrise.js'
import { urlApi } from './configApi.js'
import { estRepondable, etatPrise, horlogeServeur, libellesEtat } from './etatPrise.js'
import './TableauPatient.css'

const urlPlanning = `${urlApi}/schedules/today`
const intervalleActualisation = 30_000

// A dose can still be answered: not answered yet ("pending"),
// or without answer earlier today ("missed", Laravel accepts an answer the same day)
const estOuverte = (prise) => prise.status === 'pending' || prise.status === 'missed'

function ActionsPrise({ prise, enCours, enregistrer, t, surFonce = false }) {
  return (
    <div className="tdb-actions">
      <button
        className={`mt-btn ${surFonce ? 'mt-btn--clair mt-btn--grand' : 'mt-btn--primaire'}`}
        type="button"
        disabled={enCours}
        onClick={() => enregistrer(prise, 'taken')}
      >
        <IconeMediTrack nom="confirmee" />
        {t('Je l’ai prise')}
      </button>

      <button
        className={`mt-btn ${surFonce ? 'mt-btn--contour-clair mt-btn--grand' : 'mt-btn--secondaire'}`}
        type="button"
        disabled={enCours}
        onClick={() => enregistrer(prise, 'skipped')}
      >
        <IconeMediTrack nom="croix" />
        {t('Pas prise')}
      </button>
    </div>
  )
}

export default function TableauDeBord({
  utilisateur,
  token,
  modeSimplifie = false,
  ...espace
}) {
  const { locale, t } = useLangue()
  const [prises, setPrises] = useState(null)
  const [messageChargement, setMessageChargement] = useState('Chargement des prises…')
  const [messageEnregistrement, setMessageEnregistrement] = useState('')
  const [confirmationEnCours, setConfirmationEnCours] = useState(false)
  const [versionStock, setVersionStock] = useState(0)
  const [versionObservance, setVersionObservance] = useState(0)
  // The 7-day rate is shown by IndicateurObservance itself; setObservance must stay a stable function
  const [, setObservance] = useState(null)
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
      } else {
        // Clear feedback after every answer (important for less confident users)
        setMessageEnregistrement({
          texte: statut === 'taken'
            ? 'C’est noté : la prise de {nom} est confirmée.'
            : 'C’est noté : {nom} n’a pas été pris.',
          nom: prise.medication_name,
        })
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
  // Same clock as the rest of the app: buttons appear by themselves when the time arrives
  const horloge = horlogeServeur(maintenant)
  const aRegulariser = (prise) => estRepondable(prise, horloge)
  const prisesRestantes = prisesDuJour.filter(estOuverte)
  const prisesDues = prisesRestantes.filter(aRegulariser)
  const prochainePrise = prisesRestantes.find((prise) => !aRegulariser(prise))
  const texteMessage = (valeur) => typeof valeur === 'string' ? t(valeur) : t(valeur.texte, { nom: valeur.nom })

  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'full' }).format(new Date(maintenant))
  const heure = new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(new Date(maintenant))
  const prenom = utilisateur.name?.trim().split(/\s+/)[0]

  const enChargement = prises === null && messageChargement === 'Chargement des prises…'
  const erreurChargement = prises === null && !enChargement ? messageChargement : ''
  const journeeVide = prises !== null && prisesDuJour.length === 0
  const toutRenseigne = prisesDuJour.length > 0 && prisesRestantes.length === 0
  const prisesAVenir = prisesRestantes.filter((prise) => !aRegulariser(prise))
  const nonPrises = prisesDuJour.filter((prise) => prise.status === 'skipped' || prise.status === 'missed').length
  const tonMessage = typeof messageEnregistrement === 'object' && messageEnregistrement ? 'succes' : 'attention'

  // The large card: the first dose waiting for an answer, otherwise the next upcoming one
  const priseVedette = prisesDues[0] ?? prochainePrise ?? null
  const vedetteRepondable = priseVedette !== null && aRegulariser(priseVedette)
  const autresDues = prisesDues.length > 1 ? prisesDues.length - 1 : 0

  // "dans 2 h 05": time left before an upcoming dose
  function delaiAvant(prise) {
    const minutes = Math.max(0, Math.round((
      Date.parse(`${prise.scheduled_at.replace(' ', 'T')}Z`) - maintenant) / 60000))
    const heures = Math.floor(minutes / 60)
    return heures > 0
      ? t('dans {heures} h {minutes}', { heures, minutes: String(minutes % 60).padStart(2, '0') })
      : t('dans {minutes} min', { minutes })
  }

  // Ring of the day: confirmed doses out of all doses of the day
  const rayon = 52
  const circonference = 2 * Math.PI * rayon
  const part = prisesDuJour.length > 0 ? prisesConfirmees.length / prisesDuJour.length : 0

  const resume = journeeVide
    ? t('Aucune prise prévue aujourd’hui.')
    : toutRenseigne
      ? t('Toutes vos prises du jour sont renseignées.')
      : prisesDues.length > 0 && preferences.afficherRappels
        ? t('{nombre} prise(s) attend(ent) votre réponse.', { nombre: prisesDues.length })
        : prochainePrise
          ? t('Prochaine prise à {heure}.', { heure: prochainePrise.scheduled_at.slice(11, 16) })
          : ''

  return (
    <EspacePatient
      {...espace}
      utilisateur={utilisateur}
      token={token}
      pageActive="tableauDeBord"
    >
      <div className="tdb mt-zone" data-mode-simplifie={modeSimplifie}>
        {/* ---------- Greeting ---------- */}
        <header className="tdb-entete">
          <div>
            <p className="tdb-surtitre">
              <IconeMediTrack nom="calendrier" />
              <span>{date}</span>
              <span aria-hidden="true">·</span>
              <bdi dir="ltr">{heure}</bdi>
            </p>
            <h1 className="tdb-titre">
              {modeSimplifie ? t('Mode simplifié') : <>{t('Bonjour,')} <bdi>{prenom}</bdi></>}
            </h1>
            {!enChargement && resume && <p className="tdb-resume">{resume}</p>}
          </div>
          {modeSimplifie && (
            <button className="mt-btn mt-btn--secondaire" type="button" onClick={() => espace.choisirModeSimplifie(false)}>
              {t('Revenir au tableau de bord complet')}
            </button>
          )}
        </header>

        {messageEnregistrement && (
          <p className="mt-alerte tdb-retour" data-ton={tonMessage} role="status">
            <IconeMediTrack nom={tonMessage === 'succes' ? 'confirmee' : 'alerte'} />
            <span>{texteMessage(messageEnregistrement)}</span>
          </p>
        )}

        {erreurChargement && <p className="mt-alerte" data-ton="danger" role="alert">{t(erreurChargement)}</p>}

        {/* ---------- Row 1: the large card + the day at a glance ---------- */}
        <div className="tdb-haut">
          {enChargement ? (
            <div className="mt-carte mt-carte--vin tdb-vedette" role="status">
              <span className="mt-visuellement-cache">{t('Chargement des prises…')}</span>
              <span className="tdb-squelette-clair" aria-hidden="true" />
              <span className="tdb-squelette-clair tdb-squelette-clair--court" aria-hidden="true" />
            </div>
          ) : priseVedette ? (
            <section
              className="mt-carte mt-carte--vin tdb-vedette"
              data-etat={vedetteRepondable ? 'due' : 'upcoming'}
              aria-labelledby="tdb-vedette-nom"
            >
              <div className="tdb-vedette-haut">
                <p className="tdb-vedette-libelle">
                  {t(vedetteRepondable ? 'Prise à confirmer' : 'Prochaine prise')}
                </p>
                <span className="tdb-vedette-etat" data-etat={vedetteRepondable ? (priseVedette.status === 'missed' ? 'missed' : 'due') : 'upcoming'}>
                  {vedetteRepondable
                    ? t(priseVedette.status === 'missed' ? 'Sans réponse' : 'À confirmer')
                    : <><IconeMediTrack nom="horloge" />{t('À venir')}</>}
                </span>
              </div>

              <div className="tdb-vedette-corps">
                <time className="tdb-vedette-heure" dir="ltr">{priseVedette.scheduled_at.slice(11, 16)}</time>
                <span className="tdb-forme" title={priseVedette.medication_form ? t(libelleForme(priseVedette.medication_form)) : undefined}>
                  <IconeForme forme={priseVedette.medication_form} />
                </span>
                <div>
                  <h2 id="tdb-vedette-nom" className="tdb-vedette-nom"><bdi>{priseVedette.medication_name}</bdi></h2>
                  {priseVedette.dosage && <p className="tdb-vedette-dosage"><bdi>{priseVedette.dosage}</bdi></p>}
                </div>
              </div>

              {vedetteRepondable ? (
                <>
                  <ActionsPrise
                    prise={priseVedette}
                    enCours={confirmationEnCours}
                    enregistrer={enregistrerPrise}
                    t={t}
                    surFonce
                  />
                  <p className="tdb-vedette-aide">
                    {t('Appuyez sur « Je l’ai prise » une fois le médicament pris.')}
                    {autresDues > 0 && <> {t('{nombre} autre(s) prise(s) à confirmer plus bas.', { nombre: autresDues })}</>}
                  </p>
                </>
              ) : (
                <p className="tdb-vedette-attente">
                  <strong>{delaiAvant(priseVedette)}</strong>
                  <span>{t('Vous pourrez confirmer cette prise à partir de {heure}.', { heure: priseVedette.scheduled_at.slice(11, 16) })}</span>
                </p>
              )}
            </section>
          ) : (
            <section className="mt-carte mt-carte--vin tdb-vedette" data-etat="termine">
              <div className="tdb-vedette-fin">
                <IconeMediTrack nom={journeeVide ? 'calendrier' : 'confirmee'} />
                <div>
                  <h2 className="tdb-vedette-nom">
                    {t(journeeVide ? 'Aucune prise prévue aujourd’hui.' : 'Toutes les prises du jour sont renseignées.')}
                  </h2>
                  <p className="tdb-vedette-aide">
                    {t(journeeVide
                      ? 'Les prises apparaissent ici dès qu’un traitement est planifié.'
                      : 'Rien d’autre à confirmer pour aujourd’hui.')}
                  </p>
                </div>
              </div>
            </section>
          )}

          {!modeSimplifie && (
            <section className="mt-carte tdb-jour" aria-labelledby="tdb-jour-titre">
              <h2 id="tdb-jour-titre" className="mt-carte-titre">{t('Aujourd’hui')}</h2>
              <div className="tdb-anneau">
                <svg viewBox="0 0 120 120" aria-hidden="true">
                  <circle cx="60" cy="60" r={rayon} className="tdb-anneau-fond" />
                  <circle
                    cx="60"
                    cy="60"
                    r={rayon}
                    className="tdb-anneau-valeur"
                    strokeDasharray={circonference}
                    strokeDashoffset={circonference * (1 - part)}
                  />
                </svg>
                <p className="tdb-anneau-texte">
                  <strong>{prisesConfirmees.length}<span>/{prisesDuJour.length}</span></strong>
                  <span>{t('confirmées')}</span>
                </p>
              </div>
              <ul className="tdb-compteurs">
                <li data-etat="taken"><span>{t('Confirmées')}</span><strong>{prisesConfirmees.length}</strong></li>
                <li data-etat="due"><span>{t('À confirmer')}</span><strong>{prisesDues.length}</strong></li>
                <li data-etat="upcoming"><span>{t('À venir')}</span><strong>{prisesAVenir.length}</strong></li>
                {nonPrises > 0 && <li data-etat="missed"><span>{t('Non prises ou sans réponse')}</span><strong>{nonPrises}</strong></li>}
              </ul>
            </section>
          )}
        </div>

        {/* ---------- Row 2: the day's schedule + follow-up ---------- */}
        <div className="tdb-grille">
          <section className="mt-carte tdb-carte" aria-labelledby="tdb-prises-titre">
            <div className="tdb-carte-entete">
              <h2 id="tdb-prises-titre" className="mt-carte-titre">{t('Prises du jour')}</h2>
              <button className="mt-btn mt-btn--discret mt-btn--petit" type="button" onClick={espace.ouvrirPlanning}>
                <IconeMediTrack nom="calendrier" />
                {t('Planning de la semaine')}
              </button>
            </div>

            {enChargement && <span className="mt-squelette" style={{ height: '10rem' }} aria-hidden="true" />}

            {journeeVide && (
              <p className="tdb-vide">{t('Aucune prise enregistrée pour aujourd’hui.')}</p>
            )}

            {prisesDuJour.length > 0 && (
              <ol className="tdb-chrono">
                {prisesDuJour.map((prise) => {
                  const etat = priseConfirmeeEnRetard(prise) ? 'late' : etatPrise(prise, horloge)
                  const vedette = prise.id === priseVedette?.id
                  return (
                    <li key={prise.id} className="tdb-chrono-ligne" data-etat={etat} data-vedette={vedette}>
                      <time dir="ltr">{prise.scheduled_at.slice(11, 16)}</time>
                      <span className="tdb-chrono-point" aria-hidden="true" />
                      <div className="tdb-chrono-corps">
                        <div className="tdb-chrono-haut">
                          <p className="tdb-chrono-nom">
                            <span className="tdb-forme tdb-forme--petite"><IconeForme forme={prise.medication_form} /></span>
                            <bdi>{prise.medication_name}</bdi>
                            {prise.dosage && <span> · <bdi>{prise.dosage}</bdi></span>}
                          </p>
                          <span className="mt-badge" data-statut={etat}>
                            {t(etat === 'late' ? 'Confirmée en retard' : libellesEtat[etat])}
                          </span>
                        </div>
                        {aRegulariser(prise) && !vedette && (
                          <ActionsPrise
                            prise={prise}
                            enCours={confirmationEnCours}
                            enregistrer={enregistrerPrise}
                            t={t}
                          />
                        )}
                      </div>
                    </li>
                  )
                })}
              </ol>
            )}

            <div className="tdb-carte-pied">
              <button className="mt-btn mt-btn--discret mt-btn--petit" type="button" onClick={espace.ouvrirHistorique}>
                <IconeMediTrack nom="historique" />
                {t('Historique des prises')}
              </button>
              <p>{t('Une prise est marquée comme effectuée après votre confirmation.')}</p>
            </div>
          </section>

          {!modeSimplifie && (
            <aside className="tdb-cote" aria-label={t('Votre suivi')}>
              <section className="mt-carte tdb-carte">
                <IndicateurObservance
                  key={`observance-${versionObservance}`}
                  token={token}
                  recevoirIndicateur={setObservance}
                />
              </section>

              <StockAttention
                key={`stock-${versionStock}`}
                token={token}
                idPatient={utilisateur.id}
                afficherAlertes={preferences.afficherAlertesStock}
                ouvrirMedicaments={espace.ouvrirMedicaments}
              />
            </aside>
          )}
        </div>
      </div>
    </EspacePatient>
  )
}
