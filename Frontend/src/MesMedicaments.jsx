import { useEffect, useState } from 'react'
import { utiliserLangue } from './langue.js'
import AjouterMedicament from './AjouterMedicament.jsx'
import DetailMedicament from './DetailMedicament.jsx'
import EspacePatient from './EspacePatient.jsx'
import StockMedicaments from './StockMedicaments.jsx'
import './MesMedicaments.css'

export default function MesMedicaments({ token, ...espace }) {
  const { t } = utiliserLangue()
  const [recherche, setRecherche] = useState('')
  const [stockFaibleSeulement, setStockFaibleSeulement] = useState(false)
  const [formulaire, setFormulaire] = useState(null)
  const [medicamentVu, setMedicamentVu] = useState(null)
  const [alertesStock, setAlertesStock] = useState([])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [formulaire, medicamentVu])

  let contenu

  if (medicamentVu !== null) {
    contenu = (
      <div className="medicaments-sous-page">
        <DetailMedicament
          token={token}
          medicamentId={medicamentVu}
          retournerListe={() => setMedicamentVu(null)}
        />
      </div>
    )
  } else if (formulaire) {
    contenu = (
      <div className="medicaments-sous-page">
        <AjouterMedicament
          token={token}
          medicament={formulaire.medicament}
          annuler={() => setFormulaire(null)}
          medicamentEnregistre={() => {
            setRecherche('')
            setStockFaibleSeulement(false)
            setFormulaire(null)
          }}
        />
      </div>
    )
  } else {
    contenu = (
      <main className="medicaments-page">
        <div className="tableau-titre medicaments-titre">
          <div>
            <h1>{t('Mes médicaments')}</h1>
            <p>{t('Retrouve tes médicaments enregistrés et suis ton stock restant.')}</p>
          </div>
          <button
            type="button"
            className="tableau-action-principale"
            onClick={() => setFormulaire({ medicament: null })}
          >
            {t('Ajouter un médicament')}
          </button>
        </div>

        {alertesStock.length > 0 && (
          <section className="medicaments-alerte" aria-labelledby="stock-faible-titre">
            <h2 id="stock-faible-titre">{t('Stock faible')}</h2>
            <p>
              {alertesStock
                .map(({ name, dosage }) => dosage ? `${name} (${dosage})` : name)
                .join(', ')}
            </p>
          </section>
        )}

        <div className="medicaments-outils">
          <label className="medicaments-recherche" htmlFor="recherche-medicaments">
            {t('Rechercher par nom ou dosage')}
            <input
              id="recherche-medicaments"
              type="search"
              value={recherche}
              onChange={(event) => setRecherche(event.target.value)}
            />
          </label>

          <div className="medicaments-filtres" role="group" aria-label={t('État du stock')}>
            <button
              type="button"
              aria-pressed={!stockFaibleSeulement}
              onClick={() => setStockFaibleSeulement(false)}
            >
              {t('Tous')}
            </button>
            <button
              type="button"
              aria-pressed={stockFaibleSeulement}
              onClick={() => setStockFaibleSeulement(true)}
            >
              {t('Stock faible')}
            </button>
          </div>
        </div>

        <StockMedicaments
          token={token}
          recherche={recherche}
          stockFaibleSeulement={stockFaibleSeulement}
          modifierMedicament={(medicament) => setFormulaire({ medicament })}
          voirMedicament={(medicament) => setMedicamentVu(medicament.id)}
          recevoirAlertesStock={setAlertesStock}
        />
      </main>
    )
  }

  return (
    <EspacePatient {...espace} token={token} pageActive="medicaments">
      {contenu}
    </EspacePatient>
  )
}
