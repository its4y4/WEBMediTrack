import { useState } from 'react'
import { cheminMedicamentsDuPatient, urlApi } from './apiMedicaments.js'
import { utiliserLangue } from './langue.js'

export default function AjouterMedicament({
  token,
  idPatient,
  apiParPatient,
  medicament = null,
  annuler,
  medicamentEnregistre,
}) {
  const { t } = utiliserLangue()
  const [message, setMessage] = useState('')
  const [envoiEnCours, setEnvoiEnCours] = useState(false)
  const modification = medicament !== null
  const stockMaximum = apiParPatient ? 999999 : 999999.99

  async function enregistrer(event) {
    event.preventDefault()

    const donnees = Object.fromEntries(new FormData(event.currentTarget))
    const cheminListe = apiParPatient ? cheminMedicamentsDuPatient(idPatient) : '/medications'
    const chemin = modification ? `/medications/${medicament.id}` : cheminListe
    const methodeModification = apiParPatient ? 'PATCH' : 'PUT'

    setMessage('')
    setEnvoiEnCours(true)

    try {
      const reponse = await fetch(urlApi + chemin, {
        method: modification ? methodeModification : 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(donnees),
      })

      if (!reponse.ok) {
        const resultat = await reponse.json().catch(() => null)
        const erreur = Object.values(resultat?.errors ?? {}).flat()[0]
        setMessage(erreur ?? resultat?.message ?? `Enregistrement impossible (HTTP ${reponse.status}).`)
        return
      }

      medicamentEnregistre()
    } catch {
      setMessage('Impossible d’obtenir une réponse de Laravel.')
    } finally {
      setEnvoiEnCours(false)
    }
  }

  return (
    <main className="accueil">
      <h1>{t(modification ? 'Modifier le médicament' : 'Ajouter un médicament')}</h1>

      <form onSubmit={enregistrer}>
        <p>
          <label htmlFor="nom-medicament">{t('Nom du médicament')}</label>
          <br />
          <input
            id="nom-medicament"
            name="name"
            dir="auto"
            defaultValue={medicament?.name ?? ''}
            maxLength={150}
            required
          />
        </p>

        <p>
          <label htmlFor="dosage-medicament">{t('Dosage indiqué (facultatif)')}</label>
          <br />
          <input
            id="dosage-medicament"
            name="dosage"
            dir="auto"
            defaultValue={medicament?.dosage ?? ''}
            maxLength={50}
          />
        </p>

        {!modification && (
          <>
            <p>
              <label htmlFor="unite-stock">{t('Unité du stock')}</label>
              <br />
              <input id="unite-stock" name="stock_unit" maxLength={30} required />
            </p>

            <p>
              <label htmlFor="stock-initial">{t('Quantité initiale')}</label>
              <br />
              <input
                id="stock-initial"
                name={apiParPatient ? 'initial_stock' : 'current_stock'}
                type="number"
                min="0"
                max={stockMaximum}
                step="0.01"
                defaultValue="0"
                required
              />
            </p>
          </>
        )}

        <p>
          <label htmlFor="seuil-stock">{t('Seuil de stock faible')}</label>
          <br />
          <input
            id="seuil-stock"
            name="minimum_threshold"
            type="number"
            min="0"
            max={stockMaximum}
            step="0.01"
            defaultValue={medicament?.minimum_threshold ?? '0'}
            required
          />
        </p>

        {message && <p role="alert">{t(message)}</p>}

        <button type="submit" disabled={envoiEnCours}>
          {t(envoiEnCours ? 'Enregistrement…' : 'Enregistrer')}
        </button>
        <button type="button" onClick={annuler} disabled={envoiEnCours}>
          {t('Annuler')}
        </button>
      </form>
    </main>
  )
}
