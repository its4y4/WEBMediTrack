import { useState } from 'react'
import { urlApi } from './configApi.js'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'

/**
 * "Ajouter du stock": a tutor records a new box for the patient.
 * Only shown with "can_manage_stock" (included in "can_manage_medications");
 * Laravel checks it again (MedicationPolicy::manageStock).
 * Used in the patient file (low stock, alerts) and on every medication card of the tutor.
 * Adding only: the quantity must be positive, the stock can never be lowered from here.
 */
export default function AjoutStock({ token, medicament, stockAjoute }) {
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

      setOuvert(false)
      setQuantite('')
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
