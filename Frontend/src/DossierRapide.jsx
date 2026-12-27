import { useEffect, useRef, useState } from 'react'
import { appelerCareLinks } from './apiAccompagnants.js'
import { etatPrise, libellesEtat } from './etatPrise.js'
import { droitsPossibles, faitPrincipal, typesAlerte } from './faitsPatient.js'
import { AvatarMediTrack, IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'
import './DossierRapide.css'

/*
 * The quick file opened by "Voir le dossier" on the home page, in a window
 * (<dialog>: Escape and the × close it, focus stays inside while it is open).
 * Only REAL information and actions: today's doses, open alerts, low stock,
 * and, for the tutor, the permissions granted + "Arrêter l'accompagnement".
 * Everything else lives in the full follow-up ("Ouvrir le suivi complet").
 */

// The one fact shown for a person (table row, quick file)
export function Fait({ patient }) {
  const { t } = useLangue()
  const fait = faitPrincipal(patient)
  return <span className="acc-niveau" data-niveau={fait.niveau}>{t(fait.texte, fait.valeurs)}</span>
}

export default function DossierRapide({ patient, role, horloge, lien, token, fermer, ouvrirPatient, recharger, dateHeure }) {
  const { t, locale } = useLangue()
  const fenetre = useRef(null)
  const [confirmerFin, setConfirmerFin] = useState(false)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  const tuteur = role === 'tutor'
  const droits = droitsPossibles.filter(({ cle }) => patient.permissions?.[cle] === true)

  // Open as a modal window. No close() in a cleanup: in development React mounts
  // twice (StrictMode), and closing there fired "close" -> the window vanished at once.
  // When the component goes away, the <dialog> simply leaves the page with it.
  useEffect(() => {
    const boite = fenetre.current
    if (boite && !boite.open) boite.showModal()
  }, [])

  function aller(options) {
    fermer()
    ouvrirPatient(patient.id, options)
  }

  async function arreter() {
    setEnCours(true)
    setErreur('')
    // POST /care-links/{id}/revoke; Laravel checks it is the tutor's own link
    const resultat = await appelerCareLinks(token, 'POST', `/${lien.id}/revoke`)
    setEnCours(false)
    if (!resultat.ok) {
      setErreur(resultat.message)
      return
    }
    fermer()
    recharger()
  }

  const pourcentage = patient.total > 0 ? Math.round((patient.confirmees / patient.total) * 100) : 0

  return (
    <dialog
      ref={fenetre}
      className="dossier-rapide"
      aria-labelledby="dossier-rapide-titre"
      onClose={fermer}
      onClick={(event) => { if (event.target === fenetre.current) fermer() }}
    >
      <div className="dr-boite">
        <header className="dr-entete">
          <AvatarMediTrack nom={patient.name} colore />
          <div>
            <p className="dr-surtitre">{t(tuteur ? 'Personne accompagnée' : 'Dossier patient')}</p>
            <h2 id="dossier-rapide-titre"><bdi>{patient.name}</bdi></h2>
            <Fait patient={patient} />
          </div>
          <button type="button" className="dr-fermer" onClick={fermer} aria-label={t('Fermer')}>×</button>
        </header>

        {patient.niveau === 'inconnu' ? (
          <p className="mt-alerte" data-ton="danger" role="alert">{t('Le suivi de cette personne n’a pas pu être chargé.')}</p>
        ) : (
          <>
            <section className="dr-section" aria-labelledby="dr-jour">
              <h3 id="dr-jour">{t('Aujourd’hui')}</h3>
              {patient.total > 0 ? (
                <>
                  <p className="dr-progression-texte">
                    <strong>{t('{confirmees} sur {total} prises confirmées', { confirmees: patient.confirmees, total: patient.total })}</strong>
                  </p>
                  <span className="mt-progression" aria-hidden="true"><span style={{ width: `${pourcentage}%` }} /></span>
                  <ul className="dr-prises">
                    {patient.prises.map((prise) => {
                      const etat = etatPrise(prise, horloge)
                      return (
                        <li key={prise.id}>
                          <span>
                            <time>{String(prise.scheduled_at).slice(11, 16)}</time>
                            {' · '}<bdi>{prise.medication_name}</bdi>
                            {prise.dosage && <> <bdi className="dr-dosage">{prise.dosage}</bdi></>}
                          </span>
                          <span className="acc-planning-etat" data-etat={etat}>{t(libellesEtat[etat] ?? etat)}</span>
                        </li>
                      )
                    })}
                  </ul>
                </>
              ) : (
                <p className="dr-vide">{t('Aucune prise prévue aujourd’hui.')}</p>
              )}
            </section>

            {patient.alertesOuvertes.length > 0 && (
              <section className="dr-section" aria-labelledby="dr-alertes">
                <h3 id="dr-alertes">{t('Alertes ouvertes')}</h3>
                <ul className="dr-alertes">
                  {patient.alertesOuvertes.map((alerte) => (
                    <li key={alerte.id} data-gravite={alerte.severity}>
                      <span>
                        <strong>{t(typesAlerte[alerte.type] ?? alerte.type)}</strong>
                        {alerte.medication_name && <> · <bdi>{alerte.medication_name}</bdi></>}
                      </span>
                      <time>{dateHeure(alerte.created_at)}</time>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {patient.stockFaible.length > 0 && (
              <section className="dr-section" aria-labelledby="dr-stock">
                <h3 id="dr-stock">{t('Stock faible')}</h3>
                <ul className="dr-alertes">
                  {patient.stockFaible.map((medicament) => (
                    <li key={medicament.id} data-gravite={Number(medicament.current_stock) <= 0 ? 'critical' : 'warning'}>
                      <span><strong><bdi>{medicament.name}</bdi></strong></span>
                      <span>{Number(medicament.current_stock).toLocaleString(locale)} {t(medicament.stock_unit)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {tuteur && (
              <section className="dr-section" aria-labelledby="dr-droits">
                <h3 id="dr-droits">{t('Autorisations accordées')}</h3>
                {droits.length > 0 ? (
                  <ul className="dr-droits">
                    {droits.map(({ cle, libelle }) => <li key={cle}><IconeMediTrack nom="confirmee" />{t(libelle)}</li>)}
                  </ul>
                ) : (
                  <p className="dr-vide">{t('Consultation uniquement.')}</p>
                )}
                <p className="dr-note">{t('Seule la personne accompagnée peut modifier ces autorisations.')}</p>

                {lien && (
                  <div className="acc-fin">
                    {!confirmerFin ? (
                      <button className="acc-fin-lien" type="button" onClick={() => setConfirmerFin(true)}>
                        {t('Arrêter l’accompagnement')}
                      </button>
                    ) : (
                      <div className="acc-fin-confirmation" role="group" aria-label={t('Confirmation')}>
                        <p>{t('Vous ne pourrez plus suivre {nom}. Confirmer ?', { nom: patient.name })}</p>
                        <button className="mt-btn mt-btn--danger mt-btn--petit" type="button" disabled={enCours} onClick={arreter}>
                          {t('Oui, arrêter')}
                        </button>
                        <button className="mt-btn mt-btn--secondaire mt-btn--petit" type="button" disabled={enCours} onClick={() => setConfirmerFin(false)}>
                          {t('Annuler')}
                        </button>
                      </div>
                    )}
                    {erreur && <p className="mt-alerte" data-ton="danger" role="alert">{t(erreur)}</p>}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        <footer className="dr-actions">
          {tuteur && patient.permissions?.can_manage_treatments && (
            <button className="mt-btn mt-btn--secondaire" type="button" onClick={() => aller({ vue: 'traitements' })}>
              {t('Gérer ses traitements')}
            </button>
          )}
          {tuteur && (patient.permissions?.can_manage_medications || patient.permissions?.can_manage_stock) && (
            <button className="mt-btn mt-btn--secondaire" type="button" onClick={() => aller({ vue: 'medicaments' })}>
              {t(patient.permissions?.can_manage_medications ? 'Gérer ses médicaments' : 'Ajouter du stock')}
            </button>
          )}
          {!tuteur && patient.alertesOuvertes.length > 0 && (
            <button className="mt-btn mt-btn--secondaire" type="button" onClick={() => aller({ alerte: patient.alertesOuvertes[0].id })}>
              {t('Examiner les alertes')}
            </button>
          )}
          <button className="mt-btn mt-btn--primaire" type="button" onClick={() => aller({})}>
            {t('Ouvrir le suivi complet')}
            <IconeMediTrack nom="fleche" />
          </button>
        </footer>
      </div>
    </dialog>
  )
}
