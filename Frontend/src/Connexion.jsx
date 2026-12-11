export default function Connexion({ retournerAccueil }) {
  return (
    <main className="accueil">
      <h1>Connexion à MediTrack</h1>

      <p>
        <label htmlFor="email">Adresse e-mail</label>
        <br />
        <input id="email" type="email" autoComplete="username" />
      </p>

      <p>
        <label htmlFor="mot-de-passe">Mot de passe</label>
        <br />
        <input
          id="mot-de-passe"
          type="password"
          autoComplete="current-password"
        />
      </p>

      <button type="button" onClick={retournerAccueil}>
        Retour à l’accueil
      </button>
    </main>
  )
}