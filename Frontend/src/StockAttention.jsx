import { useEffect, useState } from 'react'
import { lireMedicaments } from './apiMedicaments.js'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'

/*
 * Dashboard stock card: shows ONLY the medicines that need attention
 *   - "Stock faible"            : at or below the minimum threshold (Laravel's is_low_stock)
 *   - "Bientôt à réapprovisionner": less than 1.5 x the threshold, or 7 days or less left
 * Otherwise a reassuring message. The full list stays in "Mes médicaments".
 * Same API as the stock page (lireMedicaments), nothing new on the server.
 */

const SEUIL_PROCHE = 1.5
const JOURS_PROCHE = 7

function niveau(medicament) {
  if (medicament.stock_low) return 'bas'
  const seuil = Number(medicament.minimum_threshold)
  const stock = Number(medicament.current_stock)
  const procheDuSeuil = medicament.minimum_threshold != null && stock <= seuil * SEUIL_PROCHE
  const peuDeJours = medicament.estimated_days != null && medicament.estimated_days <= JOURS_PROCHE
  return procheDuSeuil || peuDeJours ? 'proche' : 'ok'
}

export default function StockAttention({ token, idPatient, afficherAlertes = true, ouvrirMedicaments }) {
  const { t, locale } = useLangue()
  const [etat, setEtat] = useState({ medicaments: null, erreur: '' })

  useEffect(() => {
    const controleur = new AbortController()

    lireMedicaments({ token, idPatient, signal: controleur.signal })
      .then((liste) => {
        if (controleur.signal.aborted) return
        setEtat(liste.reponse.ok && liste.medicaments
          ? { medicaments: liste.medicaments, erreur: '' }
          : { medicaments: null, erreur: 'Impossible de charger le stock.' })
      })
      .catch(() => {
        if (!controleur.signal.aborted) {
          setEtat({ medicaments: null, erreur: 'Impossible d’obtenir une réponse de Laravel.' })
        }
      })

    return () => controleur.abort()
  }, [token, idPatient])

  const nombres = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const aSurveiller = (etat.medicaments ?? [])
    .map((medicament) => ({ ...medicament, niveau: niveau(medicament) }))
    .filter((medicament) => medicament.niveau !== 'ok')
    .sort((a, b) => (a.niveau === b.niveau ? 0 : a.niveau === 'bas' ? -1 : 1))

  return (
    <section className="mt-carte tdb-carte tdb-stock" aria-labelledby="tdb-stock-titre">
      <div className="tdb-carte-entete">
        <h2 id="tdb-stock-titre" className="mt-carte-titre">{t('Stock de médicaments')}</h2>
      </div>

      {etat.medicaments === null && !etat.erreur && (
        <span className="mt-squelette" style={{ height: '4rem' }} role="status" aria-label={t('Chargement…')} />
      )}
      {etat.erreur && <p className="mt-alerte" data-ton="danger" role="alert">{t(etat.erreur)}</p>}

      {etat.medicaments && (!afficherAlertes || aSurveiller.length === 0) && (
        <p className="tdb-rassurant">
          <IconeMediTrack nom="confirmee" />
          <span>
            {t(etat.medicaments.length === 0
              ? 'Aucun médicament enregistré pour le moment.'
              : afficherAlertes ? 'Tous vos stocks sont suffisants.' : 'Consultez votre stock dans « Mes médicaments ».')}
          </span>
        </p>
      )}

      {afficherAlertes && aSurveiller.length > 0 && (
        <ul className="tdb-stock-liste">
          {aSurveiller.slice(0, 4).map((medicament) => (
            <li key={medicament.id} data-niveau={medicament.niveau}>
              <div className="tdb-stock-ligne">
                <strong>
                  <bdi>{medicament.name}</bdi>
                  {medicament.dosage && <span> · <bdi>{medicament.dosage}</bdi></span>}
                </strong>
                <span className="mt-badge" data-ton={medicament.niveau === 'bas' ? 'danger' : 'attention'}>
                  {t(medicament.niveau === 'bas' ? 'Stock faible' : 'Bientôt à réapprovisionner')}
                </span>
              </div>
              <p>
                {t('Reste {quantite} {unite}', {
                  quantite: nombres.format(medicament.current_stock),
                  unite: t(medicament.stock_unit),
                })}
                {medicament.estimated_days != null && (
                  <> · {t('environ {jours} jour(s)', { jours: nombres.format(medicament.estimated_days) })}</>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}

      <button className="mt-btn mt-btn--secondaire mt-btn--bloc" type="button" onClick={ouvrirMedicaments}>
        {t('Voir tout mon stock')}
        <IconeMediTrack nom="fleche" />
      </button>
    </section>
  )
}
