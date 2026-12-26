/*
 * Medication types (pharmaceutical forms) and their stock units.
 * Same list as Backend/app/Support/FormesMedicament.php: keep them in step.
 * The first unit of each type is the default one.
 */
export const formesMedicament = [
  { code: 'comprime', libelle: 'Comprimé', exemple: 'Paracétamol, ibuprofène', unites: ['comprimé'] },
  { code: 'gelule', libelle: 'Gélule', exemple: 'Antibiotiques, compléments', unites: ['gélule'] },
  { code: 'sirop', libelle: 'Sirop', exemple: 'Sirop contre la toux', unites: ['mL', 'dose'] },
  { code: 'gouttes', libelle: 'Gouttes', exemple: 'Yeux, nez ou voie orale', unites: ['goutte', 'mL'] },
  { code: 'injection', libelle: 'Injection', exemple: 'Insuline, injectables', unites: ['mL', 'unité', 'UI', 'injection', 'dose'] },
  { code: 'creme', libelle: 'Crème / Pommade', exemple: 'Crèmes dermatologiques', unites: ['application', 'g'] },
  { code: 'inhalateur', libelle: 'Inhalateur', exemple: 'Traitement de l’asthme', unites: ['bouffée', 'dose'] },
  { code: 'suppositoire', libelle: 'Suppositoire', exemple: '', unites: ['suppositoire'] },
  { code: 'poudre', libelle: 'Poudre / Sachet', exemple: 'Médicaments à diluer', unites: ['sachet', 'g'] },
  { code: 'patch', libelle: 'Patch transdermique', exemple: '', unites: ['patch'] },
]

// Units for the dosage (strength): "500 mg", "75 µg", "100 UI"
export const unitesDosage = ['mg', 'g', 'µg', 'UI', 'mL']

export function trouverForme(code) {
  return formesMedicament.find((forme) => forme.code === code) ?? null
}

// Label to display: the type's name, or the old free text of medications created before the list
export function libelleForme(code) {
  return trouverForme(code)?.libelle ?? code ?? ''
}

// "500 mg" → { valeur: '500', unite: 'mg' }; anything else keeps its whole text as the value
export function separerDosage(dosage) {
  const texte = (dosage ?? '').trim()
  const correspondance = texte.match(/^([\d.,]+)\s*(mg|g|µg|UI|mL)$/i)
  if (!correspondance) return { valeur: texte, unite: texte ? '' : 'mg' }
  const unite = unitesDosage.find((u) => u.toLowerCase() === correspondance[2].toLowerCase())
  return { valeur: correspondance[1], unite }
}
