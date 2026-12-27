import { teinteAvatar } from './teinteAvatar.js'

// Logo, avatar and icons of MediTrack.
// The icons are inline SVG drawings: they take the colour of the text around
// them (currentColor), so they follow the palette, and arrows flip in Arabic.
// The API is unchanged: <IconeMediTrack nom="..." />

const traces = {
  tableau: <><rect x="3.5" y="3.5" width="7" height="8" rx="2" /><rect x="13.5" y="3.5" width="7" height="5" rx="2" /><rect x="13.5" y="11.5" width="7" height="9" rx="2" /><rect x="3.5" y="14.5" width="7" height="6" rx="2" /></>,
  traitements: <><path d="M9 3.5h6M10 3.5v3.2l-4.2 6.6A4 4 0 0 0 9.2 19.5h5.6a4 4 0 0 0 3.4-6.2L14 6.7V3.5" /><path d="M7.5 13.5h9" /></>,
  medicaments: <><rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-45 12 12)" /><path d="m9.5 9.5 5 5" /></>,
  notifications: <><path d="M18 15.5V11a6 6 0 0 0-12 0v4.5L4.5 17.5h15Z" /><path d="M10 20a2.2 2.2 0 0 0 4 0" /></>,
  profil: <><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></>,
  confidentialite: <><path d="M12 3.2 5 6v5.5c0 4.3 3 8 7 9.3 4-1.3 7-5 7-9.3V6Z" /><path d="m9.2 12.2 2 2 3.8-4" /></>,
  confirmee: <><circle cx="12" cy="12" r="8.5" /><path d="m8.3 12.3 2.4 2.4 5-5" /></>,
  horloge: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  stock: <><path d="M4 8.2 12 4l8 4.2v7.6L12 20l-8-4.2Z" /><path d="m4 8.2 8 4.2 8-4.2M12 12.4V20" /></>,
  calendrier: <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M8 14h2M14 14h2M8 17h2" /></>,
  alerte: <><path d="M10.3 4.4 2.9 17.3A2 2 0 0 0 4.6 20h14.8a2 2 0 0 0 1.7-2.7L13.7 4.4a2 2 0 0 0-3.4 0Z" /><path d="M12 9.5v4M12 16.8v.2" /></>,
  recherche: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></>,
  historique: <><path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5" /><path d="M4 4v4.5h4.5M12 8v4l2.8 1.8" /></>,
  patients: <><circle cx="9" cy="8.5" r="3.3" /><path d="M3 19.5a6 6 0 0 1 12 0" /><path d="M15.5 5.6a3.3 3.3 0 0 1 0 6M18 14.2a6 6 0 0 1 3 5.3" /></>,
  accueil: <><path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5.5A1.5 1.5 0 0 1 4 19Z" /></>,
  deconnexion: <><path d="M14 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H14" /><path d="M10 12h10M16.5 8.5 20 12l-3.5 3.5" /></>,
  fleche: <><path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5" /></>,
  ajouter: <><path d="M12 5v14M5 12h14" /></>,
  fermer: <><path d="M6 6l12 12M18 6 6 18" /></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  telecharger: <><path d="M12 4v11M7 10l5 5 5-5M5 19h14" /></>,
  croix: <><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></>,
  // Medication forms (shown next to the name: recognisable without reading)
  'forme-comprime': <><circle cx="12" cy="12" r="7.5" /><path d="M7 17 17 7" /></>,
  'forme-sirop': <><path d="M9.5 3.5h5M10.5 3.5v3L8 10v9a1.5 1.5 0 0 0 1.5 1.5h5A1.5 1.5 0 0 0 16 19v-9l-2.5-3.5v-3" /><path d="M8 13.5h8" /></>,
  'forme-gouttes': <><path d="M12 3.5s-5.5 6.2-5.5 10a5.5 5.5 0 0 0 11 0c0-3.8-5.5-10-5.5-10Z" /></>,
  'forme-injection': <><path d="m17 3.5 3.5 3.5M15.5 5l3.5 3.5M17.2 6.8 8.5 15.5l-3-3 8.7-8.7M9.5 9.5l1.5 1.5M12 7l1.5 1.5M5.5 15.5 3.5 20.5l5-2" /></>,
  'forme-creme': <><path d="M8.5 3.5h7l-.8 3h-5.4Z" /><path d="M9.3 6.5 7.5 19.5a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1L14.7 6.5" /><path d="M8.3 15.5h7.4" /></>,
  'forme-inhalateur': <><path d="M9.5 3.5h4v5h-4Z" /><path d="M8 8.5h7l1 11H7Z" /><path d="M16 14h4v4h-4.6" /></>,
  'forme-suppositoire': <><path d="M12 3.5c-2.8 0-4 4-4 7.5v9.5h8V11c0-3.5-1.2-7.5-4-7.5Z" /></>,
  'forme-poudre': <><rect x="5" y="3.5" width="14" height="17" rx="2" /><path d="M5 8h14M9 13h6M9 16h4" /></>,
  'forme-patch': <><rect x="3.5" y="7" width="17" height="10" rx="5" /><rect x="9" y="9.5" width="6" height="5" rx="1.2" /></>,
  corbeille: <><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5" /></>,
}

// Icons that show a direction: mirrored in right-to-left (Arabic)
const iconesDirectionnelles = new Set(['fleche', 'deconnexion', 'historique'])

export function LogoMediTrack() {
  return (
    <span className="meditrack-logo" dir="ltr" role="img" aria-label="MediTrack">
      <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">
        <rect width="40" height="40" rx="12" fill="#205B50" />
        <g transform="rotate(-45 20 20)">
          <rect x="9" y="15.5" width="22" height="9" rx="4.5" fill="#F3F8F6" />
          <path d="M20 15.5h6.5a4.5 4.5 0 0 1 0 9H20Z" fill="#A4C9BE" />
        </g>
      </svg>
      <span aria-hidden="true">Medi<span>Track</span></span>
    </span>
  )
}

// colore: the person's own soft colour (teinteAvatar), for lists of people.
// Without it: the MediTrack colour.
export function AvatarMediTrack({ nom, colore = false }) {
  const initiales = nom.trim().split(/\s+/).slice(0, 2).map((mot) => mot.charAt(0)).join('').toUpperCase()
  const teinte = colore ? teinteAvatar(nom) : undefined

  return <bdi className="tableau-avatar" data-teinte={teinte} aria-hidden="true">{initiales}</bdi>
}

// The picture of a medication's form (comprimé, sirop…); gélule = the capsule icon
const formesDessinees = ['comprime', 'sirop', 'gouttes', 'injection', 'creme', 'inhalateur', 'suppositoire', 'poudre', 'patch']

export function IconeForme({ forme }) {
  const nom = formesDessinees.includes(forme) ? `forme-${forme}` : 'medicaments'
  return <IconeMediTrack nom={nom} />
}

export function IconeMediTrack({ nom }) {
  const trace = traces[nom] ?? traces.tableau

  return (
    <span
      className="meditrack-icone"
      data-miroir={iconesDirectionnelles.has(nom) || undefined}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        focusable="false"
      >
        {trace}
      </svg>
    </span>
  )
}
