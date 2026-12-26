import { useState } from 'react'
import { formesMedicament, separerDosage, trouverForme, unitesDosage } from './formesMedicament.js'
import './FormulaireMedicament.css'
import { cheminMedicamentsDuPatient, urlApi } from './apiMedicaments.js'
import { useLangue } from './langue.js'

export default function AjouterMedicament({
  token,
  idPatient,
  apiParPatient,
  medicament = null,
  annuler,
  medicamentEnregistre,
}) {
  const { t } = useLangue()
  const [message, setMessage] = useState('')
  const [envoiEnCours, setEnvoiEnCours] = useState(false)
  const modification = medicament !== null
  const stockMaximum = apiParPatient ? 999999 : 999999.99

  // Type → allowed stock units. When editing, the unit cannot change once stock exists,
  // so only the types compatible with the saved unit are offered.
  const [forme, setForme] = useState(() => (trouverForme(medicament?.form) ? medicament.form : ''))
  const [unite, setUnite] = useState(() => medicament?.stock_unit ?? '')
  const [dosage, setDosage] = useState(() => separerDosage(medicament?.dosage))
  const formeChoisie = trouverForme(forme)
  const formesProposees = modification && medicament?.stock_unit
    ? formesMedicament.filter((element) => element.unites.includes(medicament.stock_unit)
      || !formesMedicament.some((autre) => autre.unites.includes(medicament.stock_unit)))
    : formesMedicament
  const uniteAffichee = modification ? medicament?.stock_unit : (formeChoisie ? unite : '')

  // Low-stock alert: automatic ("X days before running out", computed by Laravel from the
  // treatments) or manual (a typed quantity). New medications start in automatic, 7 days.
  const [modeSeuil, setModeSeuil] = useState(() => medicament?.threshold_mode ?? (modification ? 'manual' : 'auto'))
  const [joursAlerte, setJoursAlerte] = useState(() => String(medicament?.alert_days ?? 7))
  const choixJours = ['3', '7', '14']
  const apercu = medicament?.threshold_preview?.[joursAlerte]

  function choisirForme(code) {
    setForme(code)
    // New medication: pick the type's default unit (the first one)
    if (!modification) setUnite(trouverForme(code).unites[0])
  }

  async function enregistrer(event) {
    event.preventDefault()

    const donnees = Object.fromEntries(new FormData(event.currentTarget))

    if (!donnees.name?.trim()) {
      setMessage('Le nom du médicament est obligatoire.')
      return
    }
    if (!forme) {
      setMessage('Choisissez le type du médicament.')
      return
    }

    if (modeSeuil === 'auto') {
      const jours = Number(joursAlerte)
      if (!Number.isInteger(jours) || jours < 1 || jours > 60) {
        setMessage('Choisissez entre 1 et 60 jours.')
        return
      }
      donnees.alert_days = jours
    }
    donnees.threshold_mode = modeSeuil
    delete donnees['mode-seuil'] // the radio buttons' own name: not data

    donnees.form = forme
    donnees.dosage = [dosage.valeur.trim(), dosage.valeur.trim() ? dosage.unite : ''].join(' ').trim()
    if (!modification) donnees.stock_unit = unite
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
    <main className="accueil formulaire-medicament mt-zone">
      <h1>{t(modification ? 'Modifier le médicament' : 'Ajouter un médicament')}</h1>

      <form className="mt-carte formulaire-medicament-carte" onSubmit={enregistrer} noValidate>
        <div className="mt-champ">
          <label htmlFor="nom-medicament">{t('Nom du médicament')}</label>
          <input
            id="nom-medicament"
            name="name"
            dir="auto"
            defaultValue={medicament?.name ?? ''}
            maxLength={150}
            required
            placeholder={t('Ex. : Doliprane')}
          />
        </div>

        {/* Type: big cards, easier to read and tap than a list */}
        <fieldset className="formulaire-medicament-types">
          <legend>{t('Type de médicament')}</legend>
          {formesProposees.length === 0 && (
            <p className="mt-alerte" data-ton="info">{t('Aucun type ne correspond à l’unité déjà enregistrée.')}</p>
          )}
          <div className="formulaire-medicament-grille">
            {formesProposees.map((element) => (
              <label key={element.code} className="formulaire-medicament-type" data-choisi={forme === element.code || undefined}>
                <input
                  type="radio"
                  name="form"
                  value={element.code}
                  checked={forme === element.code}
                  onChange={() => choisirForme(element.code)}
                />
                <strong>{t(element.libelle)}</strong>
                {element.exemple && <small>{t(element.exemple)}</small>}
              </label>
            ))}
          </div>
        </fieldset>

        {/* Dosage = strength: a number + a unit (saved as one text, e.g. "500 mg") */}
        <div className="mt-champ">
          <span className="formulaire-medicament-etiquette" id="dosage-etiquette">{t('Dosage indiqué (facultatif)')}</span>
          <div className="formulaire-medicament-ligne" role="group" aria-labelledby="dosage-etiquette">
            <input
              id="dosage-valeur"
              aria-label={t('Valeur du dosage')}
              dir="ltr"
              inputMode="decimal"
              value={dosage.valeur}
              onChange={(event) => setDosage({ ...dosage, valeur: event.target.value })}
              maxLength={40}
              placeholder={t('Ex. : 500')}
            />
            <select
              aria-label={t('Unité du dosage')}
              value={dosage.unite}
              onChange={(event) => setDosage({ ...dosage, unite: event.target.value })}
            >
              <option value="">{t('Aucune')}</option>
              {unitesDosage.map((unite) => <option key={unite} value={unite}>{unite}</option>)}
            </select>
          </div>
        </div>

        {!modification && (
          <div className="mt-champ">
            <label htmlFor="unite-stock">{t('Unité du stock')}</label>
            {!formeChoisie ? (
              <p className="formulaire-medicament-aide">{t('Choisissez d’abord le type.')}</p>
            ) : formeChoisie.unites.length === 1 ? (
              <p className="formulaire-medicament-fixe" id="unite-stock">
                {t('Compté en')} <strong>{t(formeChoisie.unites[0])}</strong>
              </p>
            ) : (
              <select id="unite-stock" value={unite} onChange={(event) => setUnite(event.target.value)}>
                {formeChoisie.unites.map((choix) => <option key={choix} value={choix}>{t(choix)}</option>)}
              </select>
            )}
          </div>
        )}

        <div className="formulaire-medicament-ligne">
          {!modification && (
            <div className="mt-champ">
              <label htmlFor="stock-initial">
                {t('Quantité initiale')}{uniteAffichee && <> ({t(uniteAffichee)})</>}
              </label>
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
            </div>
          )}

        </div>

        {/* Low-stock alert: automatic (recommended) or manual */}
        <fieldset className="formulaire-medicament-seuil">
          <legend>{t('Alerte de stock faible')}</legend>

          <label className="formulaire-medicament-mode" data-choisi={modeSeuil === 'auto' || undefined}>
            <input type="radio" name="mode-seuil" checked={modeSeuil === 'auto'} onChange={() => setModeSeuil('auto')} />
            <span>
              <strong>{t('Automatique')} <span className="mt-badge" data-ton="succes">{t('Recommandé')}</span></strong>
              <small>{t('MediTrack calcule le seuil à partir de vos traitements et le met à jour s’ils changent.')}</small>
            </span>
          </label>

          {modeSeuil === 'auto' && (
            <div className="formulaire-medicament-jours">
              <span id="jours-etiquette">{t('Me prévenir avant la fin du stock :')}</span>
              <div className="formulaire-medicament-puces" role="radiogroup" aria-labelledby="jours-etiquette">
                {choixJours.map((jours) => (
                  <button
                    key={jours}
                    type="button"
                    role="radio"
                    aria-checked={joursAlerte === jours}
                    className="formulaire-medicament-puce"
                    onClick={() => setJoursAlerte(jours)}
                  >
                    {t('{n} jours', { n: jours })}
                  </button>
                ))}
                <label className="formulaire-medicament-autre">
                  <span>{t('Autre :')}</span>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    step="1"
                    inputMode="numeric"
                    aria-label={t('Nombre de jours (1 à 60)')}
                    value={choixJours.includes(joursAlerte) ? '' : joursAlerte}
                    placeholder="—"
                    onChange={(event) => setJoursAlerte(event.target.value)}
                  />
                  <span>{t('jours')}</span>
                </label>
              </div>
              <p className="formulaire-medicament-apercu" role="status">
                {apercu != null && apercu > 0
                  ? t('Avec vos traitements actuels : alerte à {quantite} {unite} ou moins.', { quantite: apercu, unite: t(uniteAffichee) })
                  : modification
                    ? t('Le seuil sera calculé à l’enregistrement, à partir des traitements de ce médicament.')
                    : t('Le seuil sera calculé dès qu’un traitement sera ajouté pour ce médicament.')}
              </p>
            </div>
          )}

          <label className="formulaire-medicament-mode" data-choisi={modeSeuil === 'manual' || undefined}>
            <input type="radio" name="mode-seuil" checked={modeSeuil === 'manual'} onChange={() => setModeSeuil('manual')} />
            <span>
              <strong>{t('Manuel')}</strong>
              <small>{t('Vous indiquez vous-même la quantité qui déclenche l’alerte.')}</small>
            </span>
          </label>

          {modeSeuil === 'manual' && (
            <div className="mt-champ formulaire-medicament-manuel">
              <label htmlFor="seuil-stock">
                {t('Seuil de stock faible')}{uniteAffichee && <> ({t(uniteAffichee)})</>}
              </label>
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
              <p className="formulaire-medicament-aide">
                {t('Vous serez prévenu quand le stock descend à ce seuil ou en dessous.')}
              </p>
            </div>
          )}
        </fieldset>

        {message && <p className="mt-alerte" data-ton="danger" role="alert">{t(message)}</p>}

        <div className="formulaire-medicament-boutons">
          <button type="submit" className="mt-btn mt-btn--primaire mt-btn--grand" disabled={envoiEnCours}>
            {t(envoiEnCours ? 'Enregistrement…' : 'Enregistrer')}
          </button>
          <button type="button" className="mt-btn mt-btn--secondaire mt-btn--grand" onClick={annuler} disabled={envoiEnCours}>
            {t('Annuler')}
          </button>
        </div>
      </form>
    </main>
  )
}
