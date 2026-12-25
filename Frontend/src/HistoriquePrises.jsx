import { useEffect, useState } from 'react'
import { lireMedicaments } from './apiMedicaments.js'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'
import { priseConfirmeeEnRetard } from './retardPrise.js'
import { urlApi } from './configApi.js'
import './Historique.css'

/*
 * "Historique des prises": the answered doses, grouped by day.
 * Filters (sent to Laravel, so they work on ALL the history, not only one page):
 *   period, medicine, status. The counts at the top are also status filters.
 * GET /api/doses/history?per_page=20&page=…&from=…&to=…&medication_id=…&status=…
 */

const statuts = {
  taken: 'Confirmée',
  skipped: 'Non prise',
  missed: 'Sans réponse',
}

const periodes = [
  { cle: '7', libelle: '7 derniers jours' },
  { cle: '30', libelle: '30 derniers jours' },
  { cle: 'mois', libelle: 'Ce mois-ci' },
  { cle: 'tout', libelle: 'Tout l’historique' },
  { cle: 'perso', libelle: 'Dates précises' },
]

const PAR_PAGE = 20

// Laravel works with UTC dates (same rule as the rest of the app)
const aujourdhui = () => new Date().toISOString().slice(0, 10)

function decaler(iso, jours) {
  const date = new Date(`${iso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + jours)
  return date.toISOString().slice(0, 10)
}

function bornes(periode, debutPerso, finPerso) {
  const fin = aujourdhui()
  if (periode === '7') return { from: decaler(fin, -6), to: fin }
  if (periode === '30') return { from: decaler(fin, -29), to: fin }
  if (periode === 'mois') return { from: `${fin.slice(0, 7)}-01`, to: fin }
  if (periode === 'perso') return { from: debutPerso || '', to: finPerso || '' }
  return { from: '', to: '' }
}

export default function HistoriquePrises({ token, idPatient, retournerTableauDeBord }) {
  const { t, locale } = useLangue()
  const [periode, setPeriode] = useState('30')
  const [debutPerso, setDebutPerso] = useState('')
  const [finPerso, setFinPerso] = useState('')
  const [medicament, setMedicament] = useState('')
  const [statut, setStatut] = useState('')
  const [nombrePages, setNombrePages] = useState(1)
  const [medicaments, setMedicaments] = useState([])
  const [resultat, setResultat] = useState({ cle: null })

  const { from, to } = bornes(periode, debutPerso, finPerso)
  const datesInvalides = periode === 'perso' && from && to && to < from
  const parametres = new URLSearchParams({ per_page: String(PAR_PAGE) })
  if (from) parametres.set('from', from)
  if (to) parametres.set('to', to)
  if (medicament) parametres.set('medication_id', medicament)
  if (statut) parametres.set('status', statut)
  const filtres = parametres.toString()
  const cle = `${filtres}|${nombrePages}`

  // Medicines for the filter (same call as the stock page)
  useEffect(() => {
    const controleur = new AbortController()
    lireMedicaments({ token, idPatient, signal: controleur.signal })
      .then((liste) => {
        if (!controleur.signal.aborted && liste.medicaments) setMedicaments(liste.medicaments)
      })
      .catch(() => {})
    return () => controleur.abort()
  }, [token, idPatient])

  // Pages 1..nombrePages for the current filters ("Afficher plus" adds one page)
  useEffect(() => {
    if (datesInvalides) return undefined
    const controleur = new AbortController()

    async function charger() {
      try {
        const pages = []
        let derniere = 1
        let resume = null
        let total = 0
        for (let numero = 1; numero <= nombrePages; numero += 1) {
          const reponse = await fetch(`${urlApi}/doses/history?${filtres}&page=${numero}`, {
            headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
            signal: controleur.signal,
          })
          if (controleur.signal.aborted) return
          if (!reponse.ok) {
            const json = await reponse.json().catch(() => ({}))
            setResultat({ cle, erreur: json.message ?? `Chargement impossible (HTTP ${reponse.status}).` })
            return
          }
          const json = await reponse.json()
          if (!Array.isArray(json?.data)) {
            setResultat({ cle, erreur: 'La réponse de Laravel contient un format inattendu.' })
            return
          }
          pages.push(...json.data)
          derniere = json.last_page ?? 1
          total = json.total ?? pages.length
          resume = json.summary ?? null
          if (numero >= derniere) break
        }
        if (!controleur.signal.aborted) setResultat({ cle, prises: pages, derniere, total, resume })
      } catch {
        if (!controleur.signal.aborted) setResultat({ cle, erreur: 'Impossible d’obtenir une réponse de Laravel.' })
      }
    }

    charger()
    return () => controleur.abort()
  }, [token, filtres, nombrePages, cle, datesInvalides])

  const chargement = !datesInvalides && resultat.cle !== cle
  const prises = resultat.prises ?? [] // the previous list stays visible while the next page loads

  // Changing a filter starts again from the first page
  function filtrer(action) {
    action()
    setNombrePages(1)
  }

  function reinitialiser() {
    filtrer(() => {
      setPeriode('30')
      setDebutPerso('')
      setFinPerso('')
      setMedicament('')
      setStatut('')
    })
  }

  const filtresActifs = periode !== '30' || medicament || statut

  // Group the doses by day
  const jours = []
  for (const prise of prises) {
    const jour = prise.scheduled_at.slice(0, 10)
    if (jours.at(-1)?.jour !== jour) jours.push({ jour, prises: [] })
    jours.at(-1).prises.push(prise)
  }

  const formatJour = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const libelleJour = (iso) => {
    if (iso === aujourdhui()) return t('Aujourd’hui')
    if (iso === decaler(aujourdhui(), -1)) return t('Hier')
    return formatJour.format(new Date(`${iso}T00:00:00Z`))
  }

  const resume = resultat.resume
  const compteurs = [
    { cle: 'taken', libelle: 'Confirmées', valeur: resume?.taken },
    { cle: 'skipped', libelle: 'Non prises', valeur: resume?.skipped },
    { cle: 'missed', libelle: 'Sans réponse', valeur: resume?.missed },
  ]

  return (
    <div className="historique mt-zone">
      <header className="historique-entete">
        <div>
          <h1>{t('Historique des prises')}</h1>
          <p>{t('Les prises confirmées, non prises ou restées sans réponse, jour par jour.')}</p>
        </div>
        <button className="mt-btn mt-btn--secondaire" type="button" onClick={retournerTableauDeBord}>
          <span className="historique-fleche"><IconeMediTrack nom="fleche" /></span>
          {t('Retour au tableau de bord')}
        </button>
      </header>

      {/* ---------- Filters ---------- */}
      <section className="mt-carte historique-filtres" aria-label={t('Filtres')}>
        <div className="historique-filtres-ligne">
          <label className="mt-champ">
            {t('Période')}
            <select value={periode} onChange={(e) => filtrer(() => setPeriode(e.target.value))}>
              {periodes.map(({ cle: valeur, libelle }) => <option key={valeur} value={valeur}>{t(libelle)}</option>)}
            </select>
          </label>

          {periode === 'perso' && (
            <>
              <label className="mt-champ">
                {t('Du')}
                <input type="date" value={debutPerso} max={aujourdhui()} onChange={(e) => filtrer(() => setDebutPerso(e.target.value))} />
              </label>
              <label className="mt-champ">
                {t('Au')}
                <input type="date" value={finPerso} max={aujourdhui()} onChange={(e) => filtrer(() => setFinPerso(e.target.value))} aria-invalid={datesInvalides || undefined} />
              </label>
            </>
          )}

          <label className="mt-champ">
            {t('Médicament')}
            <select value={medicament} onChange={(e) => filtrer(() => setMedicament(e.target.value))}>
              <option value="">{t('Tous les médicaments')}</option>
              {medicaments.map((element) => (
                <option key={element.id} value={element.id}>
                  {element.name}{element.dosage ? ` · ${element.dosage}` : ''}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Counts of the period = status filters */}
        <div className="historique-compteurs" role="group" aria-label={t('Filtrer par résultat')}>
          <button type="button" className="historique-compteur" data-etat="tous" aria-pressed={!statut} onClick={() => filtrer(() => setStatut(''))}>
            <span>{t('Toutes')}</span>
            <strong>{resume ? resume.taken + resume.skipped + resume.missed : '—'}</strong>
          </button>
          {compteurs.map((compteur) => (
            <button
              key={compteur.cle}
              type="button"
              className="historique-compteur"
              data-etat={compteur.cle}
              aria-pressed={statut === compteur.cle}
              onClick={() => filtrer(() => setStatut(statut === compteur.cle ? '' : compteur.cle))}
            >
              <span>{t(compteur.libelle)}</span>
              <strong>{compteur.valeur ?? '—'}</strong>
            </button>
          ))}
          {filtresActifs && (
            <button type="button" className="mt-btn mt-btn--discret mt-btn--petit" onClick={reinitialiser}>
              {t('Réinitialiser les filtres')}
            </button>
          )}
        </div>

        {datesInvalides && (
          <p className="mt-alerte" data-ton="attention" role="alert">{t('La date de fin doit être après la date de début.')}</p>
        )}
      </section>

      {/* ---------- Results ---------- */}
      {resultat.erreur && resultat.cle === cle && (
        <p className="mt-alerte" data-ton="danger" role="alert">{t(resultat.erreur)}</p>
      )}

      {chargement && prises.length === 0 && (
        <div className="mt-carte historique-chargement" role="status">
          <span className="mt-visuellement-cache">{t('Chargement de l’historique…')}</span>
          {[0, 1, 2].map((ligne) => <span key={ligne} className="mt-squelette" aria-hidden="true" />)}
        </div>
      )}

      {!chargement && !resultat.erreur && prises.length === 0 && !datesInvalides && (
        <div className="mt-vide">
          <IconeMediTrack nom="historique" />
          <strong>{t(filtresActifs ? 'Aucune prise ne correspond à ces filtres.' : 'Aucune prise enregistrée sur cette période.')}</strong>
          {filtresActifs && (
            <button type="button" className="mt-btn mt-btn--secondaire" onClick={reinitialiser}>{t('Réinitialiser les filtres')}</button>
          )}
        </div>
      )}

      {prises.length > 0 && (
        <>
          <p className="historique-total" aria-live="polite">
            {t('{affichees} prise(s) affichée(s) sur {total}', { affichees: prises.length, total: resultat.total ?? prises.length })}
          </p>

          <ol className="historique-jours">
            {jours.map(({ jour, prises: prisesDuJour }) => (
              <li key={jour} className="mt-carte historique-jour">
                <h2>{libelleJour(jour)}</h2>
                <ul>
                  {prisesDuJour.map((prise) => {
                    const enRetard = priseConfirmeeEnRetard(prise)
                    const etat = enRetard ? 'late' : prise.status
                    return (
                      <li key={prise.id} className="historique-prise" data-etat={etat}>
                        <time dir="ltr">{prise.scheduled_at.slice(11, 16)}</time>
                        <div className="historique-prise-texte">
                          <strong>
                            <bdi>{prise.medication_name}</bdi>
                            {prise.dosage && <span> · <bdi>{prise.dosage}</bdi></span>}
                          </strong>
                          {prise.status === 'taken' && prise.confirmed_at && (
                            <small>
                              {t('Confirmée à {heure}', { heure: String(prise.confirmed_at).replace('T', ' ').slice(11, 16) })}
                              {String(prise.confirmed_at).slice(0, 10) !== jour && <> · <bdi>{String(prise.confirmed_at).slice(0, 10).split('-').reverse().join('/')}</bdi></>}
                            </small>
                          )}
                        </div>
                        <span className="mt-badge" data-statut={etat}>
                          {t(enRetard ? 'Confirmée en retard' : statuts[prise.status] ?? prise.status)}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </li>
            ))}
          </ol>

          {resultat.derniere > nombrePages && (
            <button
              type="button"
              className="mt-btn mt-btn--secondaire historique-plus"
              disabled={chargement}
              onClick={() => setNombrePages((valeur) => valeur + 1)}
            >
              {t(chargement ? 'Chargement…' : 'Afficher plus de prises')}
            </button>
          )}
        </>
      )}
    </div>
  )
}
