import { useEffect, useState } from 'react'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'
import { estRepondable, etatPrise, horlogeServeur, libellesEtat } from './etatPrise.js'
import './Planning.css'

/*
 * "Mon planning": the patient's medication calendar.
 *   - Week view: 7 day columns, hours from top to bottom, doses as cards.
 *   - Day view : the same day as a time-based schedule, with large buttons
 *                to confirm today's doses.
 * Data: GET /schedules/week?start_date=... (already in Laravel, creates nothing)
 * Answers: POST /doses, exactly like the dashboard.
 */

// Week grid: an hour that contains a dose gets a full row, an empty hour a thin one.
// So the calendar keeps its real time scale where it matters without big empty blocks.
const HAUTEUR_HEURE = 72
const HAUTEUR_HEURE_VIDE = 26

// Same rule as the dashboard: Laravel works with UTC dates
const aujourdhuiIso = () => new Date().toISOString().slice(0, 10)

function decaler(iso, jours) {
  const date = new Date(`${iso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + jours)
  return date.toISOString().slice(0, 10)
}

function lundiDe(iso) {
  const jour = new Date(`${iso}T00:00:00Z`).getUTCDay() // 0 = Sunday
  return decaler(iso, jour === 0 ? -6 : 1 - jour)
}

const minutesDe = (dateHeure) => Number(dateHeure.slice(11, 13)) * 60 + Number(dateHeure.slice(14, 16))

// One clear state per dose (shared rule: etatPrise.js), shown with a colour, a symbol AND a word
const symboles = { taken: '✓', due: '!', upcoming: '◷', skipped: '✕', missed: '?', past: '–' }
const etats = Object.fromEntries(
  Object.entries(libellesEtat).map(([etat, libelle]) => [etat, { libelle, symbole: symboles[etat] }])
)

// The card of a time slot takes the colour of its most urgent dose
const priorite = ['due', 'missed', 'skipped', 'upcoming', 'past', 'taken']

// Groups the doses of one day by time: 08:00 -> [dose, dose]
function creneauxDuJour(jour, horloge) {
  const parHeure = new Map()

  for (const prise of jour.doses) {
    const heure = prise.scheduled_at.slice(11, 16)
    const etat = etatPrise(prise, horloge)
    if (!parHeure.has(heure)) parHeure.set(heure, [])
    parHeure.get(heure).push({ ...prise, etat })
  }

  return [...parHeure.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([heure, prises]) => ({
      heure,
      minutes: minutesDe(prises[0].scheduled_at),
      prises,
      etat: priorite.find((etat) => prises.some((prise) => prise.etat === etat)),
    }))
}

// Week grid: position of each slot; slots that would overlap share the width
// Rows of the week grid: [{ heure, hauteur, haut }] + a function minutes -> vertical position
function grilleHeures(heureDebut, heureFin, heuresOccupees) {
  let haut = 0
  const lignes = []
  for (let heure = heureDebut; heure < heureFin; heure += 1) {
    const hauteur = heuresOccupees.has(heure) ? HAUTEUR_HEURE : HAUTEUR_HEURE_VIDE
    lignes.push({ heure, hauteur, haut, vide: !heuresOccupees.has(heure) })
    haut += hauteur
  }
  const position = (minutes) => {
    const ligne = lignes.find(({ heure }) => heure === Math.floor(minutes / 60))
    if (!ligne) return null
    return ligne.haut + ((minutes % 60) / 60) * ligne.hauteur
  }
  return { lignes, hauteurTotale: haut, position }
}

function placerCreneaux(creneaux, position) {
  const places = creneaux.map((creneau) => {
    // The card starts exactly at the dose's scheduled time (scheduled_at)
    const haut = position(creneau.minutes) ?? 0
    const hauteur = Math.max(60, 34 + creneau.prises.length * 26)
    return { ...creneau, haut, hauteur, colonne: 0, colonnes: 1 }
  })

  let groupe = []
  let basGroupe = -Infinity
  const fermerGroupe = () => groupe.forEach((creneau, index) => {
    creneau.colonne = index
    creneau.colonnes = groupe.length
  })

  for (const creneau of places) {
    if (creneau.haut >= basGroupe) {
      fermerGroupe()
      groupe = []
      basGroupe = -Infinity
    }
    groupe.push(creneau)
    basGroupe = Math.max(basGroupe, creneau.haut + creneau.hauteur)
  }
  fermerGroupe()

  return places
}

function useTelephone() {
  const [telephone] = useState(() => window.matchMedia('(max-width: 719.98px)').matches)
  return telephone
}

export default function PlanningPatient({ token, retournerTableauDeBord }) {
  const { t, locale } = useLangue()
  const telephone = useTelephone()
  const [vue, setVue] = useState(telephone ? 'jour' : 'semaine')
  const [toutesLesHeures, setToutesLesHeures] = useState(false)
  const [jourChoisi, setJourChoisi] = useState(aujourdhuiIso)
  const [resultat, setResultat] = useState({ cle: null })
  const [version, setVersion] = useState(0)
  const [enCours, setEnCours] = useState(null)
  const [retour, setRetour] = useState(null) // feedback after an answer
  const [maintenant, setMaintenant] = useState(() => Date.now())

  const horloge = horlogeServeur(maintenant)
  const aujourdhui = horloge.slice(0, 10)
  const lundi = lundiDe(jourChoisi)
  const cle = `${lundi}|${version}`
  const chargement = resultat.cle !== cle
  const semaine = chargement ? null : resultat.donnees

  // Load the week (again after each answer, thanks to "version")
  useEffect(() => {
    const controleur = new AbortController()

    async function charger() {
      try {
        const reponse = await fetch(`${urlApi}/schedules/week?start_date=${lundi}`, {
          headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
          cache: 'no-store',
          signal: controleur.signal,
        })
        if (controleur.signal.aborted) return

        if (!reponse.ok) {
          setResultat({ cle, erreur: `Impossible de charger le planning (HTTP ${reponse.status}).` })
          return
        }

        const json = await reponse.json()
        if (controleur.signal.aborted) return
        setResultat(Array.isArray(json?.data?.days)
          ? { cle, donnees: json.data }
          : { cle, erreur: 'Le format du planning renvoyé par Laravel est inattendu.' })
      } catch {
        if (!controleur.signal.aborted) {
          setResultat({ cle, erreur: 'Impossible d’obtenir une réponse de Laravel.' })
        }
      }
    }

    charger()
    return () => controleur.abort()
  }, [token, lundi, cle])

  // The "now" line and the dose states follow the clock
  useEffect(() => {
    const minuterie = window.setInterval(() => setMaintenant(Date.now()), 60_000)
    return () => window.clearInterval(minuterie)
  }, [])

  async function repondre(prise, statut) {
    if (enCours) return
    setEnCours(prise.dose_record_id)
    setRetour(null)

    try {
      const reponse = await fetch(`${urlApi}/doses`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ dose_record_id: prise.dose_record_id, status: statut }),
      })

      if (!reponse.ok) {
        const json = reponse.status === 409 ? await reponse.json().catch(() => ({})) : {}
        setRetour({ ton: 'danger', texte: json.message ?? `Enregistrement impossible (HTTP ${reponse.status}).` })
        return
      }

      const json = await reponse.json().catch(() => ({}))
      setRetour(statut === 'taken'
        ? {
            ton: json?.stock?.needs_correction ? 'attention' : 'succes',
            texte: json?.stock?.needs_correction
              ? 'Prise enregistrée. Le stock enregistré était insuffisant : pensez à le mettre à jour dans « Mes médicaments ».'
              : 'C’est noté : la prise de {nom} est confirmée.',
            nom: prise.medication_name,
          }
        : { ton: 'info', texte: 'C’est noté : {nom} n’a pas été pris.', nom: prise.medication_name })
      setVersion((valeur) => valeur + 1)
    } catch {
      setRetour({ ton: 'danger', texte: 'Impossible d’obtenir une réponse de Laravel.' })
    } finally {
      setEnCours(null)
    }
  }

  // ---------- Formatting ----------
  const format = (options) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options })
  const dateDe = (iso) => new Date(`${iso}T00:00:00Z`)
  const titrePeriode = vue === 'semaine'
    ? `${format({ day: 'numeric', month: 'long' }).format(dateDe(lundi))} – ${format({ day: 'numeric', month: 'long', year: 'numeric' }).format(dateDe(decaler(lundi, 6)))}`
    : format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(dateDe(jourChoisi))

  const pas = vue === 'semaine' ? 7 : 1
  const jours = semaine?.days ?? []
  const jourAffiche = jours.find((jour) => jour.date === jourChoisi)

  // Hours shown: 7:00 to 21:00 at least, wider if a dose is earlier or later
  const minutesSemaine = jours.flatMap((jour) => jour.doses.map((prise) => minutesDe(prise.scheduled_at)))
  const heuresOccupees = new Set(minutesSemaine.map((minutes) => Math.floor(minutes / 60)))
  // By default: from the first to the last dose of the week (one hour margin after).
  // "Afficher toute la journée" shows 00:00 to 24:00.
  const heureDebut = toutesLesHeures || minutesSemaine.length === 0 ? 0 : Math.min(...heuresOccupees)
  const heureFin = toutesLesHeures || minutesSemaine.length === 0 ? 24 : Math.min(24, Math.max(...heuresOccupees) + 2)
  const grille = grilleHeures(heureDebut, heureFin, heuresOccupees)
  const minutesMaintenant = minutesDe(new Date(maintenant).toISOString().replace('T', ' '))
  const semaineVide = semaine && minutesSemaine.length === 0

  function ouvrirJour(iso) {
    setJourChoisi(iso)
    setVue('jour')
  }

  return (
    <div className="planning mt-zone">
      {/* ---------- Title ---------- */}
      <header className="planning-entete">
        <div>
          <h1 className="planning-titre">{t('Mon planning')}</h1>
          <p className="planning-sous-titre">
            {t('Toutes vos prises prévues, semaine par semaine. Touchez une prise pour voir le détail de la journée.')}
          </p>
        </div>
        <button className="mt-btn mt-btn--secondaire" type="button" onClick={retournerTableauDeBord}>
          <IconeMediTrack nom="fleche" />
          {t('Retour au tableau de bord')}
        </button>
      </header>

      {/* ---------- Toolbar: view + navigation ---------- */}
      <div className="planning-barre">
        <div className="mt-onglets" role="group" aria-label={t('Affichage')}>
          <button className="mt-onglet" type="button" aria-pressed={vue === 'semaine'} onClick={() => setVue('semaine')}>
            {t('Semaine')}
          </button>
          <button className="mt-onglet" type="button" aria-pressed={vue === 'jour'} onClick={() => setVue('jour')}>
            {t('Jour')}
          </button>
        </div>

        <h2 className="planning-periode" aria-live="polite">{titrePeriode}</h2>

        <div className="planning-navigation">
          <button className="mt-btn mt-btn--secondaire" type="button" onClick={() => setJourChoisi(decaler(jourChoisi, -pas))}>
            <span className="planning-fleche-retour"><IconeMediTrack nom="fleche" /></span>
            {t(vue === 'semaine' ? 'Semaine précédente' : 'Jour précédent')}
          </button>
          <button
            className="mt-btn mt-btn--primaire"
            type="button"
            disabled={jourChoisi === aujourdhui}
            onClick={() => setJourChoisi(aujourdhui)}
          >
            {t('Aujourd’hui')}
          </button>
          <button className="mt-btn mt-btn--secondaire" type="button" onClick={() => setJourChoisi(decaler(jourChoisi, pas))}>
            {t(vue === 'semaine' ? 'Semaine suivante' : 'Jour suivant')}
            <IconeMediTrack nom="fleche" />
          </button>
        </div>
      </div>

      {/* ---------- Legend ---------- */}
      <ul className="planning-legende" aria-label={t('Légende')}>
        {['upcoming', 'due', 'taken', 'skipped', 'missed'].map((etat) => (
          <li key={etat} className="planning-etat" data-etat={etat}>
            <span className="planning-symbole" aria-hidden="true">{etats[etat].symbole}</span>
            {t(etats[etat].libelle)}
          </li>
        ))}
      </ul>

      {retour && (
        <p className="mt-alerte planning-retour" data-ton={retour.ton} role="status">
          <IconeMediTrack nom={retour.ton === 'succes' ? 'confirmee' : 'alerte'} />
          <span>{t(retour.texte, { nom: retour.nom })}</span>
        </p>
      )}

      {/* ---------- States: loading, error, empty ---------- */}
      {chargement && (
        <div className="mt-carte planning-chargement" role="status">
          <span className="mt-visuellement-cache">{t('Chargement du planning…')}</span>
          {[0, 1, 2, 3].map((ligne) => <span key={ligne} className="mt-squelette" aria-hidden="true" />)}
        </div>
      )}

      {!chargement && resultat.erreur && (
        <div className="mt-alerte" data-ton="danger" role="alert">
          <span>{t(resultat.erreur)}</span>
          <button className="mt-btn mt-btn--secondaire mt-btn--petit" type="button" onClick={() => setVersion((valeur) => valeur + 1)}>
            {t('Réessayer')}
          </button>
        </div>
      )}

      {semaineVide && (
        <div className="mt-vide">
          <IconeMediTrack nom="calendrier" />
          <strong>{t('Aucune prise prévue cette semaine.')}</strong>
          <p>{t('Les prises apparaissent ici dès qu’un traitement est planifié.')}</p>
        </div>
      )}

      {/* ---------- WEEK VIEW (phone: one list per day instead of 7 narrow columns) ---------- */}
      {semaine && !semaineVide && vue === 'semaine' && telephone && (
        <>
          <ListeSemaine
            jours={jours.filter((jour) => jour.date >= aujourdhui)}
            aujourdhui={aujourdhui}
            horloge={horloge}
            format={format}
            dateDe={dateDe}
            ouvrirJour={ouvrirJour}
          />
          {jours.some((jour) => jour.date < aujourdhui) && (
            <details className="mt-carte planning-jours-passes">
              <summary>{t('Voir les jours précédents de la semaine')}</summary>
              <ListeSemaine
                jours={jours.filter((jour) => jour.date < aujourdhui)}
                aujourdhui={aujourdhui}
                horloge={horloge}
                format={format}
                dateDe={dateDe}
                ouvrirJour={ouvrirJour}
              />
            </details>
          )}
        </>
      )}

      {semaine && !semaineVide && vue === 'semaine' && !telephone && (
        <div className="mt-carte planning-semaine-cadre">
          <div className="planning-semaine" style={{ '--hauteur-grille': `${grille.hauteurTotale}px` }}>
            <div className="planning-coin" aria-hidden="true" />
            {jours.map((jour) => {
              const estAujourdhui = jour.date === aujourdhui
              return (
                <button
                  key={jour.date}
                  type="button"
                  className="planning-jour-entete"
                  data-aujourdhui={estAujourdhui}
                  onClick={() => ouvrirJour(jour.date)}
                  aria-label={`${format({ weekday: 'long', day: 'numeric', month: 'long' }).format(dateDe(jour.date))} · ${t('{nombre} prise(s)', { nombre: jour.doses.length })}`}
                >
                  <span className="planning-jour-nom">{format({ weekday: 'short' }).format(dateDe(jour.date))}</span>
                  <span className="planning-jour-numero">{format({ day: 'numeric' }).format(dateDe(jour.date))}</span>
                  <span className="planning-jour-total">{t('{nombre} prise(s)', { nombre: jour.doses.length })}</span>
                </button>
              )
            })}

            <div className="planning-heures" aria-hidden="true">
              {grille.lignes.map(({ heure, hauteur, vide }) => (
                <span key={heure} dir="ltr" data-vide={vide} style={{ height: `${hauteur}px` }}>
                  {String(heure).padStart(2, '0')}:00
                </span>
              ))}
            </div>

            {jours.map((jour) => {
              const positionMaintenant = jour.date === aujourdhui ? grille.position(minutesMaintenant) : null

              return (
                <div key={jour.date} className="planning-colonne" data-aujourdhui={jour.date === aujourdhui} data-passe={jour.date < aujourdhui}>
                  {grille.lignes.map(({ heure, hauteur, vide }) => (
                    <span key={heure} className="planning-case" data-vide={vide} style={{ height: `${hauteur}px` }} aria-hidden="true" />
                  ))}

                  {placerCreneaux(creneauxDuJour(jour, horloge), grille.position).map((creneau) => (
                    <button
                      key={creneau.heure}
                      type="button"
                      className="planning-evenement"
                      data-etat={creneau.etat}
                      style={{
                        top: `${creneau.haut}px`,
                        height: `${creneau.hauteur}px`,
                        '--colonne': creneau.colonne,
                        '--colonnes': creneau.colonnes,
                      }}
                      onClick={() => ouvrirJour(jour.date)}
                      title={creneau.prises.map((prise) => prise.medication_name).join(', ')}
                      aria-label={`${creneau.heure} · ${creneau.prises.map((prise) => `${prise.medication_name} (${t(etats[prise.etat].libelle)})`).join(', ')}`}
                    >
                      <span className="planning-evenement-heure" dir="ltr">{creneau.heure}</span>
                      {creneau.prises.map((prise) => (
                        <span key={`${prise.treatment_schedule_id}-${prise.scheduled_at}`} className="planning-evenement-ligne" data-etat={prise.etat}>
                          <span className="planning-symbole" aria-hidden="true">{etats[prise.etat].symbole}</span>
                          <bdi>{prise.medication_name}</bdi>
                        </span>
                      ))}
                    </button>
                  ))}

                  {/* Current time: a separate line, never mixed with the dose times */}
                  {positionMaintenant !== null && (
                    <span className="planning-maintenant" style={{ top: `${positionMaintenant}px` }} aria-hidden="true" />
                  )}
                </div>
              )
            })}
          </div>

          <div className="planning-semaine-pied">
            <button className="mt-btn mt-btn--discret" type="button" onClick={() => setToutesLesHeures((valeur) => !valeur)}>
              <IconeMediTrack nom="horloge" />
              {t(toutesLesHeures ? 'Afficher seulement les heures utiles' : 'Afficher toute la journée (00:00 – 24:00)')}
            </button>
          </div>
        </div>
      )}

      {/* ---------- DAY VIEW ---------- */}
      {semaine && !semaineVide && vue === 'jour' && (
        <div className="planning-jour">
          {/* Days of the week, to jump quickly */}
          <div className="planning-ruban" role="group" aria-label={t('Jours de la semaine')}>
            {jours.map((jour) => (
              <button
                key={jour.date}
                type="button"
                className="planning-ruban-jour"
                aria-pressed={jour.date === jourChoisi}
                data-aujourdhui={jour.date === aujourdhui}
                onClick={() => setJourChoisi(jour.date)}
              >
                <span>{format({ weekday: 'short' }).format(dateDe(jour.date))}</span>
                <strong>{format({ day: 'numeric' }).format(dateDe(jour.date))}</strong>
                <small>{jour.doses.length > 0 ? t('{nombre} prise(s)', { nombre: jour.doses.length }) : '—'}</small>
              </button>
            ))}
          </div>

          <AgendaDuJour
            jour={jourAffiche}
            aujourdhui={aujourdhui}
            horloge={horloge}
            minutesMaintenant={minutesMaintenant}
            enCours={enCours}
            repondre={repondre}
          />
        </div>
      )}

      <p className="planning-note">
        {t('Le planning reprend les horaires saisis dans vos traitements. Il ne remplace pas l’avis de votre médecin ou de votre pharmacien.')}
      </p>
    </div>
  )
}

// Week on a phone: one card per day, one line per dose
function ListeSemaine({ jours, aujourdhui, horloge, format, dateDe, ouvrirJour }) {
  const { t } = useLangue()

  return (
    <ol className="planning-semaine-liste">
      {jours.map((jour) => (
        <li key={jour.date} className="mt-carte" data-aujourdhui={jour.date === aujourdhui}>
          <button type="button" className="planning-liste-jour" onClick={() => ouvrirJour(jour.date)}>
            <span>{format({ weekday: 'long', day: 'numeric', month: 'long' }).format(dateDe(jour.date))}</span>
            {jour.date === aujourdhui && <span className="planning-liste-aujourdhui">{t('Aujourd’hui')}</span>}
            <IconeMediTrack nom="fleche" />
          </button>
          {jour.doses.length === 0 ? (
            <p className="planning-agenda-rien">{t('Aucune prise prévue ce jour-là.')}</p>
          ) : (
            <ul>
              {creneauxDuJour(jour, horloge).flatMap((creneau) => creneau.prises.map((prise) => (
                <li key={`${prise.treatment_schedule_id}-${prise.scheduled_at}`} className="planning-liste-prise">
                  <time dir="ltr">{creneau.heure}</time>
                  <bdi>{prise.medication_name}</bdi>
                  <span className="planning-etat" data-etat={prise.etat}>
                    <span className="planning-symbole" aria-hidden="true">{etats[prise.etat].symbole}</span>
                    {t(etats[prise.etat].libelle)}
                  </span>
                </li>
              )))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  )
}

// Day view: one row per hour that has doses, the empty hours in between stay visible but small
function AgendaDuJour({ jour, aujourdhui, horloge, minutesMaintenant, enCours, repondre }) {
  const { t } = useLangue()

  if (!jour || jour.doses.length === 0) {
    return (
      <div className="mt-vide">
        <IconeMediTrack nom="calendrier" />
        <strong>{t('Aucune prise prévue ce jour-là.')}</strong>
      </div>
    )
  }

  const estAujourdhui = jour.date === aujourdhui
  const creneaux = creneauxDuJour(jour, horloge)
  const premiere = Math.floor(creneaux[0].minutes / 60)
  const derniere = Math.floor(creneaux[creneaux.length - 1].minutes / 60)
  const heureMaintenant = Math.floor(minutesMaintenant / 60)

  // Hours with doses get their own row; a run of empty hours becomes ONE short row
  const lignes = []
  for (let heure = premiere; heure <= derniere; heure += 1) {
    const creneauxHeure = creneaux.filter((creneau) => Math.floor(creneau.minutes / 60) === heure)
    const precedente = lignes[lignes.length - 1]
    if (creneauxHeure.length === 0 && precedente?.vide) {
      precedente.fin = heure
    } else {
      lignes.push({ debut: heure, fin: heure, vide: creneauxHeure.length === 0, creneauxHeure })
    }
  }
  const libelleHeure = (heure) => `${String(heure).padStart(2, '0')}:00`

  return (
    <ol className="planning-agenda mt-carte">
      {lignes.map(({ debut, fin, vide, creneauxHeure }) => {
        if (vide) {
          const maintenantIci = estAujourdhui && heureMaintenant >= debut && heureMaintenant <= fin
          return (
            <li key={debut} className="planning-agenda-heure" data-vide="true">
              <span className="planning-agenda-libelle" dir="ltr">
                {debut === fin ? libelleHeure(debut) : `${libelleHeure(debut)} – ${libelleHeure(fin + 1)}`}
              </span>
              <div className="planning-agenda-contenu">
                {maintenantIci && <LigneMaintenant />}
                <p className="planning-agenda-rien">{t('Aucune prise sur cette période.')}</p>
              </div>
            </li>
          )
        }

        const avecMaintenant = estAujourdhui && debut === heureMaintenant

        return (
          <li key={debut} className="planning-agenda-heure">
            <span className="planning-agenda-libelle" dir="ltr">{libelleHeure(debut)}</span>
            <div className="planning-agenda-contenu">
              {avecMaintenant && creneauxHeure.every((creneau) => creneau.minutes > minutesMaintenant) && <LigneMaintenant />}
              {creneauxHeure.map((creneau, index) => (
                <div key={creneau.heure} className="planning-agenda-bloc">
                  {avecMaintenant && index > 0 && creneauxHeure[index - 1].minutes <= minutesMaintenant && creneau.minutes > minutesMaintenant && <LigneMaintenant />}
                  {creneau.prises.map((prise) => (
                    <CartePrise
                      key={`${prise.treatment_schedule_id}-${prise.scheduled_at}`}
                      prise={prise}
                      repondable={Boolean(prise.dose_record_id) && estRepondable(prise, horloge)}
                      enCours={enCours}
                      repondre={repondre}
                    />
                  ))}
                </div>
              ))}
              {avecMaintenant && creneauxHeure.every((creneau) => creneau.minutes <= minutesMaintenant) && <LigneMaintenant />}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function LigneMaintenant() {
  const { t } = useLangue()
  return <p className="planning-ligne-maintenant">{t('Maintenant')}</p>
}

function CartePrise({ prise, repondable, enCours, repondre }) {
  const { t, locale } = useLangue()
  const etat = etats[prise.etat]
  const quantite = prise.planned_quantity == null
    ? null
    : `${Number(prise.planned_quantity).toLocaleString(locale)} ${t(prise.stock_unit ?? '')}`
  const occupe = enCours !== null

  return (
    <article className="planning-carte" data-etat={prise.etat}>
      <div className="planning-carte-haut">
        <time className="planning-carte-heure" dir="ltr">{prise.scheduled_at.slice(11, 16)}</time>
        <span className="planning-etat" data-etat={prise.etat}>
          <span className="planning-symbole" aria-hidden="true">{etat.symbole}</span>
          {t(etat.libelle)}
        </span>
      </div>

      <h3 className="planning-carte-nom">
        <bdi>{prise.medication_name}</bdi>
        {prise.dosage && <span> · <bdi>{prise.dosage}</bdi></span>}
      </h3>
      {quantite && <p className="planning-carte-quantite">{t('Quantité prévue')} : <bdi>{quantite}</bdi></p>}

      {prise.etat === 'upcoming' && (
        <p className="planning-carte-attente">
          <IconeMediTrack nom="horloge" />
          {t('Vous pourrez confirmer cette prise à partir de {heure}.', { heure: prise.scheduled_at.slice(11, 16) })}
        </p>
      )}

      {repondable && (
        <div className="planning-carte-actions">
          <button
            className="mt-btn mt-btn--primaire mt-btn--grand"
            type="button"
            disabled={occupe}
            onClick={() => repondre(prise, 'taken')}
          >
            <IconeMediTrack nom="confirmee" />
            {t(enCours === prise.dose_record_id ? 'Enregistrement…' : 'Je l’ai prise')}
          </button>
          <button
            className="mt-btn mt-btn--secondaire mt-btn--grand"
            type="button"
            disabled={occupe}
            onClick={() => repondre(prise, 'skipped')}
          >
            <IconeMediTrack nom="croix" />
            {t('Pas prise')}
          </button>
        </div>
      )}
    </article>
  )
}
