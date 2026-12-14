import logo from './assets/logo-meditrack.png'

const positions = {
  tableau: 0,
  traitements: 1,
  medicaments: 2,
  notifications: 3,
  profil: 4,
  confidentialite: 5,
  confirmee: 6,
  horloge: 7,
  stock: 8,
  calendrier: 9,
  alerte: 10,
  recherche: 11,
}

export function LogoMediTrack() {
  return <img className="meditrack-logo" src={logo} alt="MediTrack" width="171" height="36" />
}

export function AvatarMediTrack({ nom }) {
  const initiales = nom.trim().split(/\s+/).slice(0, 2).map((mot) => mot.charAt(0)).join('').toUpperCase()

  return <bdi className="tableau-avatar" aria-hidden="true">{initiales}</bdi>
}

export function IconeMediTrack({ nom }) {
  return (
    <span
      className="meditrack-icone"
      style={{ '--icone-position': positions[nom] }}
      aria-hidden="true"
    />
  )
}
