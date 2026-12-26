/*
 * "Télécharger mes données" as a PDF.
 *
 * Laravel sends the data (GET /api/me/export, JSON). Here we turn it into a
 * readable report (tables, French or Arabic) and open the browser's print
 * window, where "Enregistrer au format PDF" saves it.
 * Why the browser and not a PHP PDF library: no new dependency, and the
 * browser writes Arabic correctly (right to left, joined letters).
 *
 * Everything coming from the database is escaped before it goes into the HTML.
 */

function echapper(valeur) {
  return String(valeur ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function nombre(valeur) {
  if (valeur === null || valeur === undefined || valeur === '') return '—'
  const n = Number(valeur)
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100)
}

export function construireRapport(donnees, { t, langue, locale }) {
  const dateHeure = (iso) => (iso ? new Date(iso).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' }) : '—')
  const date = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString(locale, { dateStyle: 'medium', timeZone: 'UTC' }) : '—')
  const e = (texte) => echapper(t(texte))
  const val = (valeur) => (valeur === null || valeur === undefined || valeur === '' ? '—' : echapper(valeur))

  const typesMouvement = { initial: 'Stock initial', refill: 'Ajout de stock', intake: 'Prise', reversal: 'Annulation', correction: 'Correction' }
  const typesAlerte = { missed_dose: 'Prise manquée', low_stock: 'Stock faible', repeated_missed_doses: 'Prises manquées répétées' }
  const formes = {
    comprime: 'Comprimé', gelule: 'Gélule', sirop: 'Sirop', gouttes: 'Gouttes', injection: 'Injection',
    creme: 'Crème', inhalateur: 'Inhalateur', suppositoire: 'Suppositoire', poudre: 'Poudre', patch: 'Patch',
  }
  const role = { patient: 'Patient', tuteur: 'Tuteur', superviseur: 'Superviseur' }

  function tableau(entetes, lignes, vide) {
    if (lignes.length === 0) return `<p class="vide">${e(vide)}</p>`
    return `<table><thead><tr>${entetes.map((x) => `<th>${e(x)}</th>`).join('')}</tr></thead>`
      + `<tbody>${lignes.map((cellules) => `<tr>${cellules.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`
  }

  function statut(valeur) {
    return valeur ? `<span class="statut statut-${echapper(valeur).replace(/\s+/g, '-')}">${e(valeur)}</span>` : '—'
  }

  const compte = donnees.compte ?? {}
  const sections = []

  sections.push(`<section><h2>${e('Compte')}</h2><dl>
    <dt>${e('Nom complet')}</dt><dd>${val(compte.nom)}</dd>
    <dt>${e('Adresse e-mail')}</dt><dd><bdi dir="ltr">${val(compte.email)}</bdi></dd>
    <dt>${e('Téléphone')}</dt><dd><bdi dir="ltr">${val(compte.telephone)}</bdi></dd>
    <dt>${e('Rôle')}</dt><dd>${e(role[compte.role] ?? compte.role ?? '—')}</dd>
    <dt>${e('Langue')}</dt><dd>${compte.langue === 'ar' ? 'العربية' : 'Français'}</dd>
    <dt>${e('Compte créé le')}</dt><dd>${date(compte.cree_le)}</dd>
  </dl></section>`)

  if (Array.isArray(donnees.medicaments)) {
    const medicaments = donnees.medicaments
    const traitements = medicaments.flatMap((m) => (m.traitements ?? []).map((tr) => ({ ...tr, medicament: m.nom })))
    const prises = traitements
      .flatMap((tr) => (tr.prises ?? []).map((p) => ({ ...p, medicament: tr.medicament })))
      .sort((a, b) => String(b.prevue_le).localeCompare(String(a.prevue_le)))
    const mouvements = medicaments
      .flatMap((m) => (m.mouvements_de_stock ?? []).map((mv) => ({ ...mv, medicament: m.nom, unite: m.unite_de_stock })))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    const compter = (s) => prises.filter((p) => p.statut === s).length

    sections.push(`<section class="resume">
      <div><strong>${medicaments.length}</strong><span>${e('Médicaments')}</span></div>
      <div><strong>${traitements.filter((tr) => tr.statut === 'actif').length}</strong><span>${e('Traitements en cours')}</span></div>
      <div><strong>${compter('prise')}</strong><span>${e('Prises confirmées')}</span></div>
      <div><strong>${compter('non prise') + compter('oubliée')}</strong><span>${e('Prises non prises ou oubliées')}</span></div>
    </section>`)

    sections.push(`<section><h2>${e('Mes médicaments')}</h2>${tableau(
      ['Médicament', 'Forme', 'Dosage', 'Stock actuel', 'Seuil de stock faible', 'Statut'],
      medicaments.map((m) => [
        `<strong>${val(m.nom)}</strong>`,
        e(formes[m.forme] ?? m.forme ?? '—'),
        val(m.dosage),
        `${nombre(m.stock_actuel)} ${val(m.unite_de_stock)}`,
        `${nombre(m.seuil_stock_faible)}${m.seuil_automatique ? ` <small>(${e('automatique')} · ${t('{n} jours', { n: m.jours_avant_alerte })})</small>` : ''}`,
        statut(m.statut),
      ]),
      'Aucun médicament.',
    )}</section>`)

    sections.push(`<section><h2>${e('Mes traitements')}</h2>${tableau(
      ['Médicament', 'Début', 'Fin', 'Quantité par prise', 'Horaires', 'Fréquence', 'Statut'],
      traitements.map((tr) => [
        `<strong>${val(tr.medicament)}</strong>${tr.consignes ? `<br><small>${val(tr.consignes)}</small>` : ''}`,
        date(tr.debut),
        tr.fin ? date(tr.fin) : e('Sans date de fin'),
        nombre(tr.quantite_par_prise),
        (tr.horaires ?? []).map((h) => String(h).slice(0, 5)).join(', ') || '—',
        tr.tous_les_n_jours > 1 ? echapper(t('Tous les {n} jours', { n: tr.tous_les_n_jours })) : e('Tous les jours'),
        statut(tr.statut),
      ]),
      'Aucun traitement.',
    )}</section>`)

    sections.push(`<section><h2>${e('Historique des prises')}</h2>${tableau(
      ['Prévue le', 'Médicament', 'Quantité', 'Statut', 'Confirmée le'],
      prises.map((p) => [dateHeure(p.prevue_le), val(p.medicament), nombre(p.quantite), statut(p.statut), dateHeure(p.confirmee_le)]),
      'Aucune prise enregistrée.',
    )}</section>`)

    sections.push(`<section><h2>${e('Mouvements de stock')}</h2>${tableau(
      ['Date', 'Médicament', 'Opération', 'Quantité', 'Note'],
      mouvements.map((mv) => [
        dateHeure(mv.date), val(mv.medicament), e(typesMouvement[mv.type] ?? mv.type),
        `<span dir="ltr">${Number(mv.quantite) > 0 ? '+' : ''}${nombre(mv.quantite)}</span> ${val(mv.unite)}`, val(mv.note),
      ]),
      'Aucun mouvement de stock.',
    )}</section>`)

    sections.push(`<section><h2>${e('Alertes')}</h2>${tableau(
      ['Date', 'Type', 'Médicament', 'Statut', 'Commentaire'],
      (donnees.alertes ?? []).slice().reverse().map((a) => [
        dateHeure(a.date), e(typesAlerte[a.type] ?? a.type), val(a.medicament), statut(a.statut), val(a.commentaire),
      ]),
      'Aucune alerte.',
    )}</section>`)

    sections.push(`<section><h2>${e('Personnes qui vous accompagnent')}</h2>${tableau(
      ['Nom', 'Rôle', 'Autorisations', 'Statut', 'Depuis le', 'Jusqu’au'],
      [
        ...(donnees.accompagnants ?? []).map((a) => [val(a.tuteur), e('Tuteur'), (a.autorisations ?? []).map((x) => e(x)).join(', ') || e('Consultation uniquement'), statut(a.statut), date(a.debut), date(a.fin)]),
        ...(donnees.superviseurs ?? []).map((s) => [val(s.superviseur), e('Superviseur'), e('Consultation et examen des alertes'), statut(s.statut), date(s.debut), date(s.fin)]),
      ],
      'Aucun accompagnant ni superviseur.',
    )}</section>`)

    const journal = (donnees.journal ?? []).slice().reverse()
    sections.push(`<section><h2>${e('Journal d’activité')}</h2>${tableau(['Date', 'Action'], journal.map((l) => [dateHeure(l.date), val(l.action)]), 'Aucune action enregistrée.')}</section>`)
  }

  if (Array.isArray(donnees.patients_accompagnes)) {
    sections.push(`<section><h2>${e('Patients accompagnés')}</h2>${tableau(
      ['Patient', 'Autorisations', 'Statut', 'Depuis le', 'Jusqu’au'],
      donnees.patients_accompagnes.map((p) => [
        val(p.patient), (p.autorisations ?? []).map((x) => e(x)).join(', ') || e('Consultation uniquement'), statut(p.statut), date(p.debut), date(p.fin),
      ]),
      'Aucun patient accompagné.',
    )}</section>`)
  }

  const genereLe = dateHeure(donnees.exporte_le ?? new Date().toISOString())
  const direction = langue === 'ar' ? 'rtl' : 'ltr'

  return `<!DOCTYPE html>
<html lang="${langue === 'ar' ? 'ar' : 'fr'}" dir="${direction}">
<head>
<meta charset="utf-8">
<title>${echapper(`MediTrack — ${t('Mes données')} — ${compte.nom ?? ''}`)}</title>
<style>
  @page { size: A4; margin: 16mm 14mm; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #12332D; font: 10.5pt/1.45 'Segoe UI', Tahoma, Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  header { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; padding-bottom: 10px; border-bottom: 3px solid #205B50; }
  .marque { display: flex; align-items: center; gap: 8px; color: #205B50; font-size: 15pt; font-weight: 700; }
  header h1 { margin: 4px 0 0; font-size: 18pt; }
  header p { margin: 0; color: #4F6E68; text-align: end; }
  section { margin-top: 16px; }
  h2 { margin: 0 0 6px; padding-bottom: 3px; border-bottom: 1px solid #D8EAE5; color: #205B50; font-size: 12.5pt; break-after: avoid; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 3px 14px; margin: 0; }
  dt { color: #4F6E68; }
  dd { margin: 0; font-weight: 600; }
  .resume { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .resume div { padding: 8px 10px; border-radius: 8px; background: #F3F8F6; border: 1px solid #D8EAE5; }
  .resume strong { display: block; color: #205B50; font-size: 16pt; }
  .resume span { color: #4F6E68; font-size: 9pt; }
  table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
  thead { display: table-header-group; }
  th { padding: 5px 6px; background: #D8EAE5; color: #12332D; font-weight: 700; text-align: start; }
  td { padding: 4px 6px; border-bottom: 1px solid #E4F0EC; vertical-align: top; }
  tr { break-inside: avoid; }
  tbody tr:nth-child(even) td { background: #F8FBFA; }
  small { color: #4F6E68; }
  .statut { display: inline-block; padding: 0 6px; border-radius: 999px; background: #E4F0EC; font-size: 8.5pt; white-space: nowrap; }
  .statut-prise, .statut-actif, .statut-résolue { background: #E3F1E4; color: #2F6B3A; }
  .statut-oubliée, .statut-non-prise, .statut-nouvelle { background: #F7E0DC; color: #A33A3A; }
  .vide, .note { margin: 0; color: #4F6E68; font-style: italic; }
  footer { margin-top: 22px; padding-top: 8px; border-top: 1px solid #D8EAE5; color: #4F6E68; font-size: 8.5pt; }
</style>
</head>
<body>
<header>
  <div>
    <div class="marque"><svg viewBox="0 0 40 40" width="24" height="24" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#205B50"/><g transform="rotate(-45 20 20)"><rect x="9" y="15.5" width="22" height="9" rx="4.5" fill="#F3F8F6"/><path d="M20 15.5h6.5a4.5 4.5 0 0 1 0 9H20Z" fill="#A4C9BE"/></g></svg><span dir="ltr">MediTrack</span></div>
    <h1>${e('Mes données MediTrack')}</h1>
  </div>
  <p><strong>${val(compte.nom)}</strong><br>${echapper(t('Document généré le {date}', { date: genereLe }))}</p>
</header>
${sections.join('\n')}
<footer>${e('Ce document reprend les informations que vous avez enregistrées dans MediTrack. Ce n’est pas un dossier médical et il ne remplace pas l’avis de votre médecin ou de votre pharmacien.')}</footer>
</body>
</html>`
}

/**
 * Opens the print window on the report. The user chooses "Enregistrer au format PDF".
 * The report is printed from a hidden frame, so the MediTrack page stays as it is.
 */
export function imprimerRapport(html, titre) {
  document.querySelectorAll('iframe.rapport-impression').forEach((ancien) => ancien.remove())
  const cadre = document.createElement('iframe')
  cadre.className = 'rapport-impression'
  cadre.setAttribute('aria-hidden', 'true')
  cadre.tabIndex = -1
  cadre.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  const titrePage = document.title

  cadre.onload = () => {
    const fenetre = cadre.contentWindow
    const nettoyer = () => {
      document.title = titrePage
      window.setTimeout(() => cadre.remove(), 500)
    }
    fenetre.addEventListener('afterprint', nettoyer, { once: true })
    document.title = titre // most browsers propose the page title as the PDF file name
    fenetre.focus()
    fenetre.print()
    window.setTimeout(() => { document.title = titrePage }, 1500)
  }

  cadre.srcdoc = html
  document.body.append(cadre)
}
