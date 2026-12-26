import { useEffect, useState } from 'react'
import { lireMedicaments, urlApi } from './apiMedicaments.js'
import { useLangue } from './langue.js'
import { useConfirmer } from './Confirmation.jsx'
import { libelleForme } from './formesMedicament.js'

export default function StockMedicaments({
  token,
  idPatient,
  recherche = '',
  stockFaibleSeulement = false,
  modifierMedicament,
  voirMedicament,
  recevoirAlertesStock,
  recevoirApiParPatient,
  afficherAlerteStock = true,
}) {
  const { locale, t } = useLangue()
  const confirmer = useConfirmer()
  const [medicaments, setMedicaments] = useState(null)
  const [apiParPatient, setApiParPatient] = useState(null)
  const [message, setMessage] = useState('Chargement du stock…')
  const [retraitEnCours, setRetraitEnCours] = useState(false)
  const [medicamentStock, setMedicamentStock] = useState(null)
  const [ajoutStockEnCours, setAjoutStockEnCours] = useState(false)
  const actionEnCours = retraitEnCours || ajoutStockEnCours
  const nombres = new Intl.NumberFormat(locale)
  const durees = new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'day',
    unitDisplay: 'long',
    maximumFractionDigits: 1,
  })

  function autonomie(medicament) {
    return medicament.estimated_days == null
      ? t('Indisponible')
      : durees.format(medicament.estimated_days)
  }

  useEffect(() => {
    const controleur = new AbortController()

    async function chargerStock() {
      try {
        const liste = await lireMedicaments({
          token,
          idPatient,
          signal: controleur.signal,
        })

        if (controleur.signal.aborted) return

        if (!liste.reponse.ok) {
          setMessage(`Impossible de charger le stock (HTTP ${liste.reponse.status}).`)
          return
        }

        if (liste.medicaments === null) {
          setMessage('Impossible de lire la liste des médicaments.')
          return
        }

        setMedicaments(liste.medicaments)
        setApiParPatient(liste.apiParPatient)
        recevoirApiParPatient?.(liste.apiParPatient)
        setMessage('')
      } catch {
        if (!controleur.signal.aborted) {
          setMessage('Impossible d’obtenir une réponse de Laravel.')
        }
      }
    }

    chargerStock()
    return () => controleur.abort()
  }, [token, idPatient, recevoirApiParPatient])

  useEffect(() => {
    recevoirAlertesStock?.((medicaments ?? []).filter((medicament) => medicament.stock_low))
  }, [medicaments, recevoirAlertesStock])

  async function retirerMedicament(medicament) {
    const confirmation = await confirmer({
      titre: 'Retirer un médicament',
      message: t('Retirer « {medicament} » de ta liste ?').replace('{medicament}', () => medicament.name),
      confirmer: 'Oui, retirer',
      ton: 'danger',
    })
    if (!confirmation) return

    setRetraitEnCours(true)
    setMessage('')

    try {
      const chemin = `/medications/${medicament.id}`
      const reponse = await fetch(urlApi + (apiParPatient ? `${chemin}/deactivate` : chemin), {
        method: apiParPatient ? 'PATCH' : 'DELETE',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      })

      if (!reponse.ok) {
        const resultat = await reponse.json().catch(() => null)
        setMessage(resultat?.message ?? `Retrait impossible (HTTP ${reponse.status}).`)
        return
      }

      setMedicaments((liste) => liste.filter((fiche) => fiche.id !== medicament.id))
      setMessage({ texte: '« {nom} » a été retiré de ta liste.', nom: medicament.name })
    } catch {
      setMessage('Impossible d’obtenir une réponse de Laravel.')
    } finally {
      setRetraitEnCours(false)
    }
  }

  async function ajouterAuStock(event, medicament) {
    event.preventDefault()

    const quantite = new FormData(event.currentTarget).get('quantity')
    setAjoutStockEnCours(true)
    setMessage('')

    try {
      const reponse = await fetch(`${urlApi}/stock/${medicament.id}/refill`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ quantity: quantite }),
      })

      if (!reponse.ok) {
        const resultat = [409, 422].includes(reponse.status)
          ? await reponse.json()
          : {}

        setMessage(
          resultat.message ?? `Ajout impossible (HTTP ${reponse.status}).`
        )
        return
      }

      const resultat = await reponse.json()

      setMedicaments((liste) =>
        liste.map((fiche) =>
          fiche.id === medicament.id ? { ...fiche, ...resultat.data } : fiche
        )
      )
      setMedicamentStock(null)
      setMessage({ texte: 'Le stock de « {nom} » a été mis à jour.', nom: medicament.name })
    } catch {
      setMessage('Impossible d’obtenir une réponse de Laravel.')
    } finally {
      setAjoutStockEnCours(false)
    }
  }

  const texteRecherche = recherche.trim().toLowerCase()
  const medicamentsAffiches = (medicaments ?? []).filter((medicament) => {
    const nomEtDosage =
      `${medicament.name} ${medicament.dosage ?? ''}`.toLowerCase()

    return (
      nomEtDosage.includes(texteRecherche) &&
      (!stockFaibleSeulement || medicament.stock_low)
    )
  })

  return (
    <section className={modifierMedicament ? 'medicaments-section' : undefined}>
      <h2 id="liste-stock-titre">{t('Stock de médicaments')}</h2>

      {message && (
        <p className="medicaments-message" role="status">
          {typeof message === 'string' ? t(message) : t(message.texte, { nom: message.nom })}
        </p>
      )}

      {medicaments?.length === 0 && (
        <p className="medicaments-message" role="status">{t('Aucun médicament actif.')}</p>
      )}

      {medicaments?.length > 0 && medicamentsAffiches.length === 0 && (
        <p className="medicaments-message" role="status">
          {t('Aucun médicament ne correspond aux filtres.')}
        </p>
      )}

      {medicamentsAffiches.length > 0 && (modifierMedicament ? (
        <table className="medicaments-tableau" role="table" aria-labelledby="liste-stock-titre">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">{t('Médicament et dosage')}</th>
              <th scope="col" role="columnheader">{t('Quantité restante')}</th>
              <th scope="col" role="columnheader">{t('Autonomie estimée')}</th>
              <th scope="col" role="columnheader">{t('État du stock')}</th>
              <th scope="col" role="columnheader">{t('Seuil d’alerte')}</th>
              <th scope="col" role="columnheader">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {medicamentsAffiches.map((medicament) => (
              <tr key={medicament.id} role="row">
                <th scope="row" role="rowheader">
                  {medicament.name}
                  {medicament.dosage && (
                    <span className="medicaments-dosage">{medicament.dosage}</span>
                  )}
                  {medicament.form && (
                    <span className="medicaments-forme">{t(libelleForme(medicament.form))}</span>
                  )}
                </th>
                <td role="cell">
                  <span className="medicaments-libelle" aria-hidden="true">{t('Quantité restante')}</span>
                  {nombres.format(medicament.current_stock)} {t(medicament.stock_unit)}
                </td>
                <td role="cell">
                  <span className="medicaments-libelle" aria-hidden="true">{t('Autonomie estimée')}</span>
                  {autonomie(medicament)}
                </td>
                <td role="cell">
                  <span className="medicaments-libelle" aria-hidden="true">{t('État du stock')}</span>
                  <span className="medicaments-etat" data-stock-faible={Boolean(medicament.stock_low)}>
                    {t(medicament.stock_low ? 'Stock faible' : 'Stock suffisant')}
                  </span>
                </td>
                <td role="cell">
                  <span className="medicaments-libelle" aria-hidden="true">{t('Seuil d’alerte')}</span>
                  {medicament.minimum_threshold == null
                    ? t('Non défini')
                    : `${nombres.format(medicament.minimum_threshold)} ${t(medicament.stock_unit)}`}
                  {medicament.threshold_mode === 'auto' && (
                    <span className="medicaments-seuil-auto">
                      {t('Automatique · {n} jours avant la fin', { n: medicament.alert_days })}
                    </span>
                  )}
                </td>
                <td role="cell">
                  <div className="medicaments-actions">
                    {voirMedicament && (
                      <button
                        type="button"
                        disabled={actionEnCours}
                        aria-label={`${t('Voir')} ${medicament.name}`}
                        onClick={() => voirMedicament(medicament)}
                      >
                        {t('Voir')}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={actionEnCours}
                      aria-label={`${t('Modifier')} ${medicament.name}`}
                      onClick={() => modifierMedicament(medicament)}
                    >
                      {t('Modifier')}
                    </button>

                    <button
                      type="button"
                      className="medicaments-retrait"
                      disabled={actionEnCours}
                      aria-label={`${t('Retirer')} ${medicament.name}`}
                      onClick={() => retirerMedicament(medicament)}
                    >
                      {t('Retirer')}
                    </button>

                    <button
                      type="button"
                      disabled={actionEnCours}
                      aria-expanded={medicamentStock === medicament.id}
                      aria-label={`${t('Ajouter au stock')} ${medicament.name}`}
                      onClick={() => {
                        setMessage('')
                        setMedicamentStock(medicament.id)
                      }}
                    >
                      {t('Ajouter au stock')}
                    </button>
                  </div>

                  {medicamentStock === medicament.id && (
                    <form
                      className="medicaments-ajout-stock"
                      onSubmit={(event) => ajouterAuStock(event, medicament)}
                    >
                      <label>
                        {t('Quantité à ajouter')} ({t(medicament.stock_unit)})
                        <input
                          name="quantity"
                          type="number"
                          min="0.01"
                          max="999999.99"
                          step="0.01"
                          disabled={actionEnCours}
                          required
                        />
                      </label>

                      <div className="medicaments-actions">
                        <button
                          className="tableau-action-principale"
                          type="submit"
                          disabled={actionEnCours}
                        >
                          {t('Enregistrer l’ajout')}
                        </button>

                        <button
                          type="button"
                          disabled={actionEnCours}
                          onClick={() => setMedicamentStock(null)}
                        >
                          {t('Annuler')}
                        </button>
                      </div>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <ul>
          {medicamentsAffiches.map((medicament) => (
            <li key={medicament.id} data-stock-faible={afficherAlerteStock && Boolean(medicament.stock_low)}>
              <strong>{medicament.name}</strong>
              {medicament.dosage && ` (${medicament.dosage})`}
              <br />
              {t('Stock restant')} {nombres.format(medicament.current_stock)} {t(medicament.stock_unit)}
              <p>{t('Autonomie estimée')} {autonomie(medicament)}</p>
              {afficherAlerteStock && medicament.stock_low && <p><strong>{t('Stock faible')}</strong></p>}
            </li>
          ))}
        </ul>
      ))}
    </section>
  )
}
