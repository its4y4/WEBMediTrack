import { useEffect, useState } from 'react'
import { useLangue } from './langue.js'
import AjouterMedicament from './AjouterMedicament.jsx'
import DetailMedicament from './DetailMedicament.jsx'
import EspacePatient from './EspacePatient.jsx'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { lirePreferencesPatient } from './preferencesPatient.js'
import StockMedicaments from './StockMedicaments.jsx'
import './MesMedicaments.css'

export default function MesMedicaments({ token, ...espace }) {
  const { t } = useLangue()
  const [recherche, setRecherche] = useState('')
  const [stockFaibleSeulement, setStockFaibleSeulement] = useState(false)
  const [formulaire, setFormulaire] = useState(null)
  const [medicamentVu, setMedicamentVu] = useState(null)
  const [alertesStock, setAlertesStock] = useState([])
  const [apiParPatient, setApiParPatient] = useState(null)
  const idPatient = espace.utilisateur?.id
  const [{ afficherAlertesStock }] = useState(() => lirePreferencesPatient(idPatient))

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [formulaire, medicamentVu])

  function retournerListe() {
    setApiParPatient(null)
    setFormulaire(null)
    setMedicamentVu(null)
  }

  let contenu

  if (medicamentVu !== null) {
    contenu = (
      <div className="medicaments-sous-page">
        <DetailMedicament
          token={token}
          apiParPatient={apiParPatient}
          medicamentId={medicamentVu}
          retournerListe={retournerListe}
        />
      </div>
    )
  } else if (formulaire) {
    contenu = (
      <div className="medicaments-sous-page">
        <AjouterMedicament
          token={token}
          idPatient={idPatient}
          apiParPatient={apiParPatient}
          medicament={formulaire.medicament}
          annuler={retournerListe}
          medicamentEnregistre={() => {
            setRecherche('')
            setStockFaibleSeulement(false)
            retournerListe()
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
            disabled={apiParPatient === null}
            onClick={() => setFormulaire({ medicament: null })}
          >
            {t('Ajouter un médicament')}
          </button>
        </div>

        {afficherAlertesStock && alertesStock.length > 0 && (
          <section className="medicaments-alerte" aria-labelledby="stock-faible-titre">
            <IconeMediTrack nom="alerte" />
            <div>
              <h2 id="stock-faible-titre">{t('Stock faible')}</h2>
              <p>
                {alertesStock
                  .map(({ name, dosage }) => dosage ? `${name} (${dosage})` : name)
                  .join(', ')}
              </p>
            </div>
          </section>
        )}

        <div className="medicaments-outils">
          <label className="medicaments-recherche" htmlFor="recherche-medicaments">
            {t('Rechercher par nom ou dosage')}
            <span className="medicaments-champ-recherche">
              <IconeMediTrack nom="recherche" />
              <input
                id="recherche-medicaments"
                type="search"
                placeholder={t('Ex. : Doliprane, 500 mg')} // the label already says what to type
                value={recherche}
                onChange={(event) => setRecherche(event.target.value)}
              />
            </span>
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
          idPatient={idPatient}
          recherche={recherche}
          stockFaibleSeulement={stockFaibleSeulement}
          modifierMedicament={(medicament) => setFormulaire({ medicament })}
          voirMedicament={(medicament) => setMedicamentVu(medicament.id)}
          recevoirAlertesStock={setAlertesStock}
          recevoirApiParPatient={setApiParPatient}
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
