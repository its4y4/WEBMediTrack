import { useEffect, useState } from 'react'
import { urlApi } from './apiMedicaments.js'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import './DetailMedicament.css'
import { useLangue } from './langue.js'
import { libelleForme } from './formesMedicament.js'

const types = {
  initial: 'Stock initial',
  refill: 'Réapprovisionnement',
  intake: 'Consommation',
  reversal: 'Annulation de mouvement',
  correction: 'Correction',
}

function afficherDateHeure(dateHeure, t) {
  const date = dateHeure.slice(0, 10).split('-').reverse().join('/')
  const heure = dateHeure.slice(11, 16)
  return `${date} ${t('à')} ${heure}`
}

export default function DetailMedicament({ token, apiParPatient, medicamentId, retournerListe }) {
  const { locale, t } = useLangue()
  const [page, setPage] = useState(1)
  const [detail, setDetail] = useState(null)
  const [message, setMessage] = useState('Chargement de la fiche…')

  useEffect(() => {
    const controleur = new AbortController()

    async function chargerFiche() {
      try {
        // Medication + estimated days + stock history (open to patient, tutor and supervisor)
        const chemin = `/stock/${medicamentId}/movements?page=${page}`
        const reponse = await fetch(urlApi + chemin, {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          signal: controleur.signal,
        })

        if (controleur.signal.aborted) return

        if (!reponse.ok) {
          setMessage(`Chargement impossible (HTTP ${reponse.status}).`)
          return
        }

        const resultat = await reponse.json()
        if (controleur.signal.aborted) return

        const medication = resultat?.medication
        const movements = resultat?.movements
        if (!medication || !Array.isArray(movements?.data)) {
          setMessage('La réponse de Laravel contient un format inattendu.')
          return
        }

        setDetail({ medication, movements })
        setMessage('')
      } catch {
        if (!controleur.signal.aborted) {
          setMessage('Impossible d’obtenir une réponse de Laravel.')
        }
      }
    }

    chargerFiche()
    return () => controleur.abort()
  }, [token, apiParPatient, medicamentId, page])

  function ouvrirPage(numero) {
    setDetail(null)
    setMessage('Chargement de la fiche…')
    setPage(numero)
  }

  const medicament = detail?.medication
  const mouvements = detail?.movements

  const stockFaible =
    medicament && Number(medicament.current_stock) <= Number(medicament.minimum_threshold)

  return (
    <main className="accueil detail-medicament mt-zone">
      <header className="detail-medicament-entete">
        <button type="button" className="mt-btn mt-btn--discret" onClick={retournerListe}>
          <span className="detail-medicament-fleche"><IconeMediTrack nom="fleche" /></span>
          {t('Retour à mes médicaments')}
        </button>
        <h1>
          {medicament ? <bdi>{medicament.name}</bdi> : t('Détail du médicament')}
          {medicament?.dosage && <span> <bdi>{medicament.dosage}</bdi></span>}
        </h1>
        {medicament?.form && <span className="mt-badge" data-ton="neutre">{t(libelleForme(medicament.form))}</span>}
      </header>

      {message && <p role="status" className="mt-vide">{t(message)}</p>}

      {detail && (
        <>
          <dl className="detail-medicament-tuiles">
            <div className="mt-carte" data-ton={stockFaible ? 'danger' : undefined}>
              <dt>{t('Stock restant')}</dt>
              <dd>
                <strong>{Number(medicament.current_stock).toLocaleString(locale)}</strong>{' '}
                {t(medicament.stock_unit)}
              </dd>
              {stockFaible && <span className="mt-badge" data-ton="danger">{t('Stock faible')}</span>}
            </div>
            <div className="mt-carte">
              <dt>{t('Autonomie estimée')}</dt>
              <dd>
                <strong>
                  {medicament.estimated_days == null
                    ? t('Indisponible')
                    : new Intl.NumberFormat(locale, {
                        style: 'unit',
                        unit: 'day',
                        unitDisplay: 'long',
                        maximumFractionDigits: 1,
                      }).format(medicament.estimated_days)}
                </strong>
              </dd>
            </div>
            <div className="mt-carte">
              <dt>{t('Seuil de stock faible')}</dt>
              <dd>
                <strong>{Number(medicament.minimum_threshold).toLocaleString(locale)}</strong>{' '}
                {t(medicament.stock_unit)}
              </dd>
            </div>
          </dl>

          <section className="mt-carte detail-medicament-mouvements">
            <h2>{t('Mouvements de stock')}</h2>

            {!mouvements && <p>{t('Les mouvements de stock sont indisponibles avec cette version de l’API.')}</p>}

            {mouvements?.data.length === 0 && (
              <p>{t('Aucun mouvement enregistré.')}</p>
            )}

            {mouvements?.data.length > 0 && (
              <ul>
                {mouvements.data.map((mouvement) => {
                  const quantite = Number(mouvement.quantity_change)

                  return (
                    <li key={mouvement.id} data-sens={quantite > 0 ? 'entree' : 'sortie'}>
                      <div>
                        <strong>{t(types[mouvement.type] ?? mouvement.type)}</strong>
                        <small>{afficherDateHeure(mouvement.moved_at, t)}</small>
                        {/* Recorded by someone else (e.g. a tutor who bought the box) */}
                        {mouvement.added_by && (
                          <small>{t('Ajouté par {nom}', { nom: mouvement.added_by })}</small>
                        )}
                      </div>
                      <span className="detail-medicament-quantite">
                        <bdi dir="ltr">{quantite > 0 ? '+' : ''}{quantite.toLocaleString(locale)}</bdi>{' '}
                        {t(medicament.stock_unit)}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}

            {mouvements?.last_page > 1 && (
              <nav className="detail-medicament-pages" aria-label={t('Pages des mouvements de stock')}>
                <button
                  type="button"
                  className="mt-btn mt-btn--secondaire mt-btn--petit"
                  disabled={page === 1}
                  onClick={() => ouvrirPage(page - 1)}
                >
                  {t('Précédent')}
                </button>
                <span> {t('Page')} {mouvements.current_page} {t('sur')} {mouvements.last_page} </span>
                <button
                  type="button"
                  className="mt-btn mt-btn--secondaire mt-btn--petit"
                  disabled={page >= mouvements.last_page}
                  onClick={() => ouvrirPage(page + 1)}
                >
                  {t('Suivant')}
                </button>
              </nav>
            )}
          </section>
        </>
      )}
    </main>
  )
}
