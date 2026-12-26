import { useEffect, useMemo, useRef, useState } from 'react'
import { useLangue } from './langue.js'
import { priseConfirmeeEnRetard } from './retardPrise.js'
import { estRepondable, etatPrise, horlogeServeur, libellesEtat } from './etatPrise.js'
import './SuiviPatients.css'
import { urlApi } from './configApi.js'
import GestionPatientTuteur from './GestionPatientTuteur.jsx'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useConfirmer } from './Confirmation.jsx'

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

function initiales(nom = '') {
  return nom.split(/\s+/).filter(Boolean).slice(0, 2).map((mot) => mot[0].toUpperCase()).join('')
}

// "2026-12-25" → "Aujourd'hui", "Hier" or the full date in the current language
function libelleJour(jour, aujourdhui, t, locale) {
  const hier = new Date(`${aujourdhui}T12:00:00Z`)
  hier.setUTCDate(hier.getUTCDate() - 1)
  if (jour === aujourdhui) return t('Aujourd’hui')
  if (jour === hier.toISOString().slice(0, 10)) return t('Hier')
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(new Date(`${jour}T12:00:00Z`))
}

// Note written by Laravel when a refill closes a low-stock alert: "Stock réapprovisionné par <name>"
function traduireNote(note, t) {
  const prefixe = 'Stock réapprovisionné par '
  return note.startsWith(prefixe)
    ? t('Stock réapprovisionné par {nom}', { nom: note.slice(prefixe.length) })
    : t(note)
}

const ordreGravite = { critical: 0, warning: 1, info: 2 }
const ordreStatut = { new: 0, reviewed: 1, resolved: 2 }

export default function SuiviPatients({ token, role, patientInitial = null, alerteCible = null, vueInitiale = null }) {
  const { t } = useLangue()
  // patientInitial: opened directly from the home page ("Ouvrir le suivi", "Examiner")
  const [patientChoisi, setPatientChoisi] = useState(patientInitial)
  const [recherche, setRecherche] = useState('')
  const { donnees, erreur, chargement } = useDonnees(urlPatients, token)

  const listeValide = Array.isArray(donnees)
  const patient = listeValide && (donnees.find(({ id }) => id === patientChoisi) ?? donnees[0])
  const filtre = recherche.trim().toLocaleLowerCase()
  const visibles = listeValide
    ? donnees.filter(({ name }) => !filtre || name.toLocaleLowerCase().includes(filtre))
    : []

  return (
    <div className="sp mt-zone">
      <nav className="sp-liste" aria-labelledby="sp-liste-titre">
        <h2 id="sp-liste-titre">
          {t(role === 'tutor' ? 'Patients autorisés' : 'Patients affectés')}
          {listeValide && <span className="mt-badge" data-ton="neutre">{donnees.length}</span>}
        </h2>

        {chargement && (
          <div className="sp-liste-squelette" aria-hidden="true">
            <div className="mt-squelette" /><div className="mt-squelette" />
          </div>
        )}
        {chargement && <p className="mt-visuellement-cache" role="status">{t('Chargement des patients…')}</p>}
        {erreur && <p className="mt-alerte" data-ton="danger" role="alert">{t(erreur)}</p>}
        {!chargement && !erreur && !listeValide && (
          <p className="mt-alerte" data-ton="danger" role="alert">{t('Les informations du compte n’ont pas pu être lues.')}</p>
        )}
        {listeValide && donnees.length === 0 && <p className="sp-vide-texte">{t('Aucun patient à afficher.')}</p>}

        {listeValide && donnees.length > 5 && (
          <div className="mt-champ sp-recherche">
            <label htmlFor="sp-recherche">{t('Rechercher un patient')}</label>
            <input id="sp-recherche" type="search" value={recherche} onChange={(event) => setRecherche(event.target.value)} />
          </div>
        )}

        {patient && (
          <ul className="sp-patients">
            {visibles.map(({ id, name, new_alerts: alertes, today }) => (
              <li key={id}>
                <button
                  type="button"
                  className="sp-patient"
                  aria-pressed={patient.id === id}
                  onClick={() => setPatientChoisi(id)}
                >
                  <span className="sp-avatar" aria-hidden="true">{initiales(name)}</span>
                  <span className="sp-patient-texte">
                    <strong><bdi>{name}</bdi></strong>
                    {today && (
                      <small>
                        {today.total > 0
                          ? t('{pris}/{total} prises aujourd’hui', { pris: today.taken, total: today.total })
                          : t('Aucune prise aujourd’hui')}
                      </small>
                    )}
                  </span>
                  {alertes > 0 && (
                    <span className="sp-pastille" aria-label={t('{n} nouvelle(s) alerte(s)', { n: alertes })}>
                      {alertes}
                    </span>
                  )}
                </button>
              </li>
            ))}
            {visibles.length === 0 && <li className="sp-vide-texte">{t('Aucun patient ne correspond à cette recherche.')}</li>}
          </ul>
        )}
      </nav>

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

// Worded as rights (not actions), so they don't repeat the "Gérer…" buttons
const libellesPermissions = {
  can_confirm_doses: 'Confirmation des prises',
  can_manage_medications: 'Gestion des médicaments',
  can_manage_treatments: 'Gestion des traitements',
  can_manage_stock: 'Ajout de stock',
}

function FichePatient({ patient, token, role, alerteCible = null, vueInitiale = null }) {
  const { t } = useLangue()
  const [gestion, setGestion] = useState(vueInitiale) // null | 'traitements' | 'medicaments' (tutor, B7)
  const [version, setVersion] = useState(0) // +1 when coming back: reload the follow-up
  const [ongletChoisi, setOngletChoisi] = useState(alerteCible != null ? 'alertes' : null)
  const { donnees, erreur, chargement } = useDonnees(`${urlPatients}/${patient.id}?v=${version}`, token)

  // The buttons only appear with the permission; Laravel checks it again on every call
  const peutGererTraitements = role === 'tutor' && donnees?.permissions?.can_manage_treatments === true
  const peutGererMedicaments = role === 'tutor' && donnees?.permissions?.can_manage_medications === true
  const peutAjouterStock = role === 'tutor' && donnees?.permissions?.can_manage_stock === true
  const [messageStock, setMessageStock] = useState('')

  // After a refill: show what was recorded, then reload the file (stock tile + alert status come from Laravel)
  function stockAjoute(texte) {
    setMessageStock(texte)
    setVersion((valeur) => valeur + 1)
  }

  const alertes = Array.isArray(donnees?.alertes) ? donnees.alertes : null
  const nouvellesAlertes = alertes?.filter((alerte) => alerte.status === 'new').length ?? 0
  // Supervisor: the file opens on the alerts when some are waiting; tutor: on today's doses
  const ongletParDefaut = role === 'supervisor' && nouvellesAlertes > 0 ? 'alertes' : 'jour'
  const onglet = ongletChoisi ?? ongletParDefaut

  if (gestion) {
    return (
      <section className="sp-fiche" aria-labelledby="sp-fiche-titre">
        <h2 id="sp-fiche-titre" className="sp-fiche-nom"><bdi>{patient.name}</bdi></h2>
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

  const onglets = [
    { id: 'jour', titre: 'Aujourd’hui', nombre: donnees?.planning?.length, visible: Array.isArray(donnees?.planning) },
    { id: 'alertes', titre: 'Alertes', nombre: nouvellesAlertes || null, visible: alertes !== null, important: nouvellesAlertes > 0 },
    { id: 'historique', titre: 'Historique', visible: Array.isArray(donnees?.historique) },
  ].filter((element) => element.visible)

  const permissionsAccordees = role === 'tutor' && donnees?.permissions
    ? Object.keys(libellesPermissions).filter((cle) => donnees.permissions[cle] === true)
    : []

  return (
    <section className="sp-fiche" aria-labelledby="sp-fiche-titre">
      <header className="mt-carte sp-entete">
        <span className="sp-avatar sp-avatar--grand" aria-hidden="true">{initiales(patient.name)}</span>
        <div className="sp-entete-texte">
          <h2 id="sp-fiche-titre" className="sp-fiche-nom"><bdi>{patient.name}</bdi></h2>
          <p>{t(role === 'tutor' ? 'Vous accompagnez ce patient.' : 'Patient affecté à votre supervision.')}</p>
          {role === 'tutor' && donnees?.permissions && (
            <ul className="sp-droits" aria-label={t('Ce que le patient vous autorise à faire')}>
              <li className="sp-droits-titre">{t('Vos autorisations :')}</li>
              {permissionsAccordees.length === 0 ? (
                <li>{t('Consultation uniquement')}</li>
              ) : (
                permissionsAccordees.map((cle) => (
                  <li key={cle}><IconeMediTrack nom="confirmee" />{t(libellesPermissions[cle])}</li>
                ))
              )}
            </ul>
          )}
        </div>
        {(peutGererTraitements || peutGererMedicaments) && (
          <div className="sp-entete-actions">
            {peutGererTraitements && (
              <button type="button" className="mt-btn mt-btn--secondaire" onClick={() => setGestion('traitements')}>
                <IconeMediTrack nom="traitements" />{t('Gérer ses traitements')}
              </button>
            )}
            {peutGererMedicaments && (
              <button type="button" className="mt-btn mt-btn--secondaire" onClick={() => setGestion('medicaments')}>
                <IconeMediTrack nom="medicaments" />{t('Gérer ses médicaments')}
              </button>
            )}
          </div>
        )}
      </header>

      {messageStock && (
        <p className="mt-alerte" data-ton="succes" role="status">{messageStock}</p>
      )}

      {chargement && (
        <div className="sp-tuiles" aria-hidden="true">
          {[1, 2, 3, 4].map((n) => <div key={n} className="mt-squelette sp-tuile-squelette" />)}
        </div>
      )}
      {chargement && <p className="mt-visuellement-cache" role="status">{t('Chargement du suivi…')}</p>}
      {erreur && <p className="mt-alerte" data-ton="danger" role="alert">{t(erreur)}</p>}
      {!chargement && !erreur && !donnees && (
        <p className="mt-alerte" data-ton="danger" role="alert">{t('Impossible de charger le suivi des patients.')}</p>
      )}
      {donnees && onglets.length === 0 && <p className="mt-vide">{t('Aucune donnée de suivi autorisée pour ce patient.')}</p>}

      {donnees && onglets.length > 0 && (
        <>
          <Resume
            donnees={donnees}
            nouvellesAlertes={nouvellesAlertes}
            ouvrirAlertes={() => setOngletChoisi('alertes')}
            token={token}
            peutAjouterStock={peutAjouterStock}
            stockAjoute={stockAjoute}
          />

          <div className="sp-onglets" role="tablist" aria-label={t('Sections du dossier')}>
            {onglets.map((element) => (
              <button
                key={element.id}
                type="button"
                role="tab"
                id={`sp-onglet-${element.id}`}
                aria-controls={`sp-panneau-${element.id}`}
                aria-selected={onglet === element.id}
                className="sp-onglet"
                onClick={() => setOngletChoisi(element.id)}
              >
                {t(element.titre)}
                {element.nombre ? (
                  <span className="sp-onglet-nombre" data-important={element.important || undefined}>{element.nombre}</span>
                ) : null}
              </button>
            ))}
          </div>

          <div
            className="sp-panneau"
            role="tabpanel"
            id={`sp-panneau-${onglet}`}
            aria-labelledby={`sp-onglet-${onglet}`}
          >
            {onglet === 'jour' && Array.isArray(donnees.planning) && (
              <ListePrises
                titre="Prises du jour"
                prises={donnees.planning}
                token={token}
                nomPatient={patient.name}
                peutConfirmer={role === 'tutor' && donnees.permissions?.can_confirm_doses === true}
              />
            )}
            {onglet === 'historique' && Array.isArray(donnees.historique) && (
              <ListePrises titre="Historique des prises" prises={donnees.historique} historique />
            )}
            {onglet === 'alertes' && alertes && (
              <ListeAlertes
                alertes={alertes}
                token={token}
                peutExaminer={role === 'supervisor'}
                alerteCible={alerteCible}
                peutAjouterStock={peutAjouterStock}
                stockAjoute={stockAjoute}
              />
            )}
          </div>
        </>
      )}
    </section>
  )
}

// Four tiles that answer "how is this patient doing?" before any detail
function Resume({ donnees, nouvellesAlertes, ouvrirAlertes, token, peutAjouterStock, stockAjoute }) {
  const { t, locale } = useLangue()
  const planning = Array.isArray(donnees.planning) ? donnees.planning : null
  const horloge = horlogeServeur()
  const prisesDuJour = planning?.filter((prise) => prise.status === 'taken').length ?? 0
  const aConfirmer = planning?.filter((prise) => estRepondable(prise, horloge)).length ?? 0

  const semaine = donnees.resume?.semaine
  const totalSemaine = semaine ? semaine.taken + semaine.skipped + semaine.missed : 0
  const observance = totalSemaine > 0 ? Math.round((semaine.taken / totalSemaine) * 100) : null
  const stockFaible = Array.isArray(donnees.resume?.stock_faible) ? donnees.resume.stock_faible : null

  return (
    <dl className="sp-tuiles">
      {planning && (
        <div className="mt-carte sp-tuile">
          <dt><IconeMediTrack nom="calendrier" />{t('Aujourd’hui')}</dt>
          <dd>
            <strong>{planning.length > 0 ? `${prisesDuJour}/${planning.length}` : '—'}</strong>
            <span>{planning.length > 0 ? t('prises confirmées') : t('Aucune prise prévue')}</span>
          </dd>
          {planning.length > 0 && (
            <div className="mt-progression" aria-hidden="true">
              <span style={{ width: `${(prisesDuJour / planning.length) * 100}%` }} />
            </div>
          )}
          {aConfirmer > 0 && <p className="sp-tuile-note" data-ton="attention">{t('{n} en attente de réponse', { n: aConfirmer })}</p>}
        </div>
      )}

      {semaine && (
        <div className="mt-carte sp-tuile">
          <dt><IconeMediTrack nom="historique" />{t('7 derniers jours')}</dt>
          <dd>
            <strong>{observance == null ? '—' : `${observance.toLocaleString(locale)} %`}</strong>
            <span>{observance == null ? t('Pas encore de prise répondue') : t('des prises confirmées')}</span>
          </dd>
          {observance != null && (
            <div className="mt-progression" aria-hidden="true" data-ton={observance < 80 ? 'attention' : undefined}>
              <span style={{ width: `${observance}%` }} />
            </div>
          )}
          {semaine.skipped + semaine.missed > 0 && (
            <p className="sp-tuile-note">
              {t('{non} non prise(s) · {sans} sans réponse', { non: semaine.skipped, sans: semaine.missed })}
            </p>
          )}
        </div>
      )}

      {Array.isArray(donnees.alertes) && (
        <div className="mt-carte sp-tuile" data-ton={nouvellesAlertes > 0 ? 'danger' : undefined}>
          <dt><IconeMediTrack nom="alerte" />{t('Alertes')}</dt>
          <dd>
            <strong>{nouvellesAlertes}</strong>
            <span>{nouvellesAlertes > 0 ? t('nouvelle(s) à examiner') : t('Aucune nouvelle alerte')}</span>
          </dd>
          {nouvellesAlertes > 0 && (
            <button type="button" className="mt-btn mt-btn--discret mt-btn--petit sp-tuile-lien" onClick={ouvrirAlertes}>
              {t('Voir les alertes')}
            </button>
          )}
        </div>
      )}

      {stockFaible && (
        <div className="mt-carte sp-tuile" data-ton={stockFaible.length > 0 ? 'attention' : undefined}>
          <dt><IconeMediTrack nom="stock" />{t('Stock')}</dt>
          <dd>
            <strong>{stockFaible.length}</strong>
            <span>{stockFaible.length > 0 ? t('médicament(s) en stock faible') : t('Tous les stocks sont suffisants')}</span>
          </dd>
          {stockFaible.length > 0 && (
            <ul className="sp-stock">
              {stockFaible.map((medicament) => (
                <li key={medicament.id}>
                  <div className="sp-stock-ligne">
                    <bdi>{medicament.name}</bdi>
                    <span>
                      {Number(medicament.current_stock).toLocaleString(locale)} {t(medicament.stock_unit)}
                    </span>
                  </div>
                  {peutAjouterStock && (
                    <AjoutStock token={token} medicament={medicament} stockAjoute={stockAjoute} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </dl>
  )
}

function ListePrises({ titre, prises, historique = false, token, nomPatient, peutConfirmer = false }) {
  const { t, locale } = useLangue()
  const confirmer = useConfirmer()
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
    const accord = await confirmer({
      titre: 'Répondre à la place du patient',
      message: t(question, valeurs),
      confirmer: statut === 'taken' ? 'Oui, prise effectuée' : 'Oui, non prise',
    })
    if (!accord) return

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

  // History: grouped by day, most recent first (the server already sorts it)
  if (historique) {
    const jours = []
    for (const prise of prises) {
      const jour = prise.scheduled_at.slice(0, 10)
      if (jours.at(-1)?.jour !== jour) jours.push({ jour, prises: [] })
      jours.at(-1).prises.push(prise)
    }

    return (
      <section className="sp-section" aria-labelledby="sp-titre-historique">
        <h3 id="sp-titre-historique">{t(titre)}</h3>
        {prises.length === 0 ? (
          <p className="mt-vide">{t('Aucune prise enregistrée.')}</p>
        ) : (
          <>
            {jours.map(({ jour, prises: prisesDuJour }) => (
              <div key={jour} className="sp-jour">
                <h4>{libelleJour(jour, horloge.slice(0, 10), t, locale)}</h4>
                <ul className="sp-chrono">
                  {prisesDuJour.map((prise) => {
                    const etat = priseConfirmeeEnRetard(prise) ? 'late' : etatPrise(prise, horloge)
                    const statut = etat === 'late' ? 'Confirmée en retard' : libellesEtat[etat]

                    return (
                      <li key={prise.id} className="sp-prise" data-etat={etat}>
                        <time dir="ltr">{prise.scheduled_at.slice(11, 16)}</time>
                        <div className="sp-prise-texte">
                          <strong>
                            <bdi>{prise.medication_name}</bdi>
                            {prise.dosage && <span> · <bdi>{prise.dosage}</bdi></span>}
                          </strong>
                          {prise.status === 'taken' && prise.confirmed_at && (
                            <small>{t('Confirmée à {heure}', { heure: prise.confirmed_at.slice(11, 16) })}</small>
                          )}
                        </div>
                        <span className="mt-badge" data-statut={etat}>{t(statut ?? prise.status)}</span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
            <p className="sp-note">{t('Les 10 dernières prises auxquelles une réponse a été donnée.')}</p>
          </>
        )}
      </section>
    )
  }

  // Today: one chronological line per dose, so the next one is easy to spot
  return (
    <section className="sp-section" aria-labelledby="sp-titre-jour">
      <h3 id="sp-titre-jour">{t(titre)}</h3>
      {message && <p className="mt-alerte" data-ton="info" role="status">{t(message)}</p>}

      {prises.length === 0 ? (
        <p className="mt-vide">{t('Aucune prise prévue aujourd’hui.')}</p>
      ) : (
        <ul className="sp-chrono">
          {prises.map((priseServeur) => {
            const prise = { ...priseServeur, ...reponses[priseServeur.id] }
            // Buttons only once the scheduled time has arrived (Laravel refuses earlier answers too)
            const repondable = estRepondable(prise, horloge)
            const etat = priseConfirmeeEnRetard(prise) ? 'late' : etatPrise(prise, horloge)
            const statut = etat === 'late' ? 'Confirmée en retard' : libellesEtat[etat]

            return (
              <li key={prise.id} className="sp-prise" data-etat={etat}>
                <time dir="ltr">{prise.intake_time.slice(0, 5)}</time>
                <div className="sp-prise-texte">
                  <strong>
                    <bdi>{prise.medication_name}</bdi>
                    {prise.dosage && <span> · <bdi>{prise.dosage}</bdi></span>}
                  </strong>
                  {prise.status === 'taken' && prise.confirmed_at && (
                    <small>{t('Confirmée à {heure}', { heure: prise.confirmed_at.slice(11, 16) })}</small>
                  )}
                  {peutConfirmer && etat === 'upcoming' && (
                    <small>{t('Vous pourrez confirmer cette prise à partir de {heure}.', { heure: prise.scheduled_at.slice(11, 16) })}</small>
                  )}
                </div>
                <span className="mt-badge" data-statut={etat}>{t(statut ?? prise.status)}</span>

                {peutConfirmer && repondable && (
                  <div className="sp-prise-actions">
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
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}


function ListeAlertes({ alertes, token, peutExaminer, alerteCible = null, peutAjouterStock = false, stockAjoute }) {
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

  // Most urgent first: new before reviewed before resolved, then by severity, then newest
  const triees = useMemo(() => [...alertes].sort((a, b) => (
    (ordreStatut[statutsModifies[a.id] ?? a.status] ?? 3) - (ordreStatut[statutsModifies[b.id] ?? b.status] ?? 3)
    || (ordreGravite[a.severity] ?? 3) - (ordreGravite[b.severity] ?? 3)
    || String(b.created_at).localeCompare(String(a.created_at))
  // statutsModifies is left out on purpose: an alert does not jump away right after a click
  // eslint-disable-next-line react-hooks/exhaustive-deps
  )), [alertes])

  return (
    <section className="sp-section" aria-labelledby="sp-titre-alertes">
      <h3 id="sp-titre-alertes">{t('Alertes récentes')}</h3>
      {erreur && <p className="mt-alerte" data-ton="danger" role="alert">{t(erreur)}</p>}
      {alertes.length === 0 ? <p className="mt-vide">{t('Aucune alerte récente.')}</p> : (
        <>
          <ul className="sp-alertes">
            {triees.map((alerte) => {
              const statut = statutsModifies[alerte.id] ?? alerte.status
              const cible = alerte.id === alerteCible
              const titre = t(typesAlerte[alerte.type] ?? alerte.type)
              const detail = alerte.message && t(alerte.message) !== titre ? alerte.message : null

              return (
                <li
                  key={alerte.id}
                  ref={cible ? cibleRef : undefined}
                  tabIndex={cible ? -1 : undefined}
                  data-cible={cible || undefined}
                  data-gravite={alerte.severity}
                  data-statut-alerte={statut}
                  className="sp-alerte"
                >
                  <span className="sp-alerte-icone" aria-hidden="true"><IconeMediTrack nom={alerte.type === 'low_stock' ? 'stock' : 'alerte'} /></span>
                  <div className="sp-alerte-texte">
                    {cible && <span className="sp-cible">{t('Alerte sélectionnée')}</span>}
                    <strong>{titre}</strong>
                    {alerte.medication_name && <span><bdi>{alerte.medication_name}</bdi></span>}
                    {detail && <p>{t(detail)}</p>}
                    {alerte.review_comment && <p className="sp-alerte-note">{traduireNote(alerte.review_comment, t)}</p>}
                    {alerte.created_at && (
                      <small>
                        <bdi dir="ltr">{afficherDate(alerte.created_at)}</bdi> {t('à')} <bdi dir="ltr">{alerte.created_at.slice(11, 16)}</bdi>
                      </small>
                    )}
                  </div>
                  <div className="sp-alerte-etiquettes">
                    <span className="mt-badge" data-ton={{ critical: 'danger', warning: 'attention' }[alerte.severity] ?? 'info'}>
                      {t(gravitesAlerte[alerte.severity] ?? alerte.severity)}
                    </span>
                    <span className="mt-badge" data-ton={statut === 'new' ? 'danger' : statut === 'resolved' ? 'succes' : 'neutre'}>
                      {t(statutsAlerte[statut] ?? statut)}
                    </span>
                  </div>

                  {peutAjouterStock && alerte.type === 'low_stock' && alerte.medication_id && statut !== 'resolved' && (
                    <div className="sp-alerte-actions">
                      <AjoutStock
                        token={token}
                        medicament={{ id: alerte.medication_id, name: alerte.medication_name }}
                        stockAjoute={stockAjoute}
                      />
                    </div>
                  )}

                  {peutExaminer && statut !== 'resolved' && (
                    <div className="sp-alerte-actions">
                      {statut === 'new' && (
                        <button
                          type="button"
                          className="mt-btn mt-btn--secondaire mt-btn--petit"
                          disabled={enCours === alerte.id}
                          onClick={() => examiner(alerte, 'reviewed')}
                        >
                          {t('Marquer comme examinée')}
                        </button>
                      )}
                      <button
                        type="button"
                        className="mt-btn mt-btn--primaire mt-btn--petit"
                        disabled={enCours === alerte.id}
                        onClick={() => examiner(alerte, 'resolved')}
                      >
                        {t('Marquer comme résolue')}
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          <p className="sp-note">{t('Ces alertes sont des repères de suivi, pas un avis médical.')}</p>
        </>
      )}
    </section>
  )
}

/**
 * "Ajouter du stock": a tutor records a new box for the patient.
 * Only shown with "can_manage_stock"; Laravel checks it again (MedicationPolicy::manageStock).
 * Adding only: the quantity must be positive, the stock can never be lowered from here.
 */
function AjoutStock({ token, medicament, stockAjoute }) {
  const { t } = useLangue()
  const [ouvert, setOuvert] = useState(false)
  const [quantite, setQuantite] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  const idChamp = `sp-stock-${medicament.id}`

  async function enregistrer(event) {
    event.preventDefault()
    const nombre = Number(String(quantite).replace(',', '.'))

    if (!(nombre > 0)) {
      setErreur('Indiquez une quantité supérieure à 0.')
      return
    }

    setEnCours(true)
    setErreur('')

    try {
      const reponse = await fetch(`${urlApi}/stock/${medicament.id}/refill`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ quantity: nombre }),
      })
      const resultat = await reponse.json().catch(() => ({}))

      if (!reponse.ok) {
        setErreur(resultat.errors?.quantity?.[0] ?? resultat.message ?? 'Impossible d’ajouter du stock.')
        return
      }

      stockAjoute(t('Stock ajouté pour {nom} : +{quantite}. Le patient en est informé.', {
        nom: medicament.name,
        quantite: nombre.toLocaleString(),
      }))
    } catch {
      setErreur('Impossible de joindre Laravel.')
    } finally {
      setEnCours(false)
    }
  }

  if (!ouvert) {
    return (
      <button type="button" className="mt-btn mt-btn--secondaire mt-btn--petit sp-stock-bouton" onClick={() => setOuvert(true)}>
        <IconeMediTrack nom="ajouter" />
        {t('Ajouter du stock')}
      </button>
    )
  }

  return (
    <form className="sp-stock-formulaire" onSubmit={enregistrer} noValidate>
      <label htmlFor={idChamp}>
        {t('Quantité ajoutée')} — <bdi>{medicament.name}</bdi>
      </label>
      <input
        id={idChamp}
        type="number"
        inputMode="decimal"
        min="0.01"
        step="any"
        value={quantite}
        onChange={(event) => setQuantite(event.target.value)}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={erreur ? `${idChamp}-erreur` : undefined}
        autoFocus
      />
      {erreur && <p id={`${idChamp}-erreur`} className="sp-stock-erreur" role="alert">{t(erreur)}</p>}
      <div className="sp-stock-boutons">
        <button type="submit" className="mt-btn mt-btn--primaire mt-btn--petit" disabled={enCours}>
          {t(enCours ? 'Enregistrement…' : 'Enregistrer')}
        </button>
        <button type="button" className="mt-btn mt-btn--discret mt-btn--petit" disabled={enCours} onClick={() => { setOuvert(false); setErreur('') }}>
          {t('Annuler')}
        </button>
      </div>
    </form>
  )
}
