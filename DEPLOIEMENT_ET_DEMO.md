# MediTrack — Démarrage, démonstration et mise en production

Ce document explique comment lancer MediTrack pour la démonstration, puis ce qu'il faudrait changer pour une vraie mise en production.

---

## 1. Lancer l'application en local (démonstration)

Il faut **3 terminaux** dans VS Code (PowerShell). XAMPP doit être démarré (MySQL).

| Terminal | Dossier | Commande | Rôle |
|---|---|---|---|
| 1 | `Backend` | `php artisan serve` | API Laravel sur http://127.0.0.1:8000 |
| 2 | `Backend` | `php artisan schedule:work` | Crée les prises du jour et envoie les rappels (chaque minute) |
| 3 | `Frontend` | `npm run dev` | Application React sur http://localhost:5173 |

> Si le terminal 2 n'est pas lancé, aucune prise n'est créée pour aujourd'hui et aucun rappel n'est envoyé.

### Repartir de données de démonstration propres

Dans `Backend` :

```powershell
php artisan migrate:fresh --seed
```

⚠️ Cette commande **efface toute la base** `meditrack` puis recrée les comptes de démonstration. Ne l'utilisez jamais sur de vraies données.

Comptes créés (mot de passe pour tous : `password`) :

| Rôle | E-mail |
|---|---|
| Patient | fatima@meditrack.test |
| Patient | youssef@meditrack.test |
| Tuteur (accompagne Fatima) | ahmed@meditrack.test |
| Superviseur (Fatima et Youssef) | salma@meditrack.test |

---

## 2. Scénario de démonstration conseillé (≈ 10 minutes)

1. **Patient (Fatima)** : tableau de bord → la carte bordeaux montre la prochaine prise.
   - Avant l'heure : « À venir », aucun bouton (l'API refuse aussi une réponse en avance).
   - À l'heure : « À confirmer » → « Confirmer la prise ».
2. **Mon planning** : vue semaine puis vue jour.
3. **Mes médicaments** → ouvrir un médicament : stock, autonomie estimée, mouvements de stock (la prise confirmée a retiré 1 unité).
4. **Historique des prises** : filtres par période, médicament et résultat.
5. **Mes accompagnants** : montrer les 3 autorisations, choisies par le patient.
6. **Tuteur (Ahmed)** : « Suivi des patients » → résumé en 4 cases, onglets Aujourd'hui / Alertes / Historique. Confirmer une prise à la place du patient (une question de confirmation apparaît).
7. **Superviseur (Salma)** : accueil → « Examiner » sur une alerte → le dossier s'ouvre sur l'onglet Alertes, l'alerte est mise en évidence → « Marquer comme examinée ».
8. **Arabe** : bouton langue → toute l'interface passe de droite à gauche.
9. **Inscription** : créer un compte → écran « Vérifiez votre boîte mail » → cliquer le lien (Gmail, ou `laravel.log`) → connexion.
10. **Mot de passe oublié** : le lien arrive par e-mail (ou dans `laravel.log`, voir § 4).

---

## 3. Mise en production : ce qui doit changer

### Backend (`Backend/.env`)

| Variable | Démonstration | Production | Pourquoi |
|---|---|---|---|
| `APP_ENV` | `local` | `production` | Active le comportement de production |
| `APP_DEBUG` | `true` | **`false`** | Avec `true`, une erreur affiche le code et des informations sensibles |
| `APP_URL` | `http://localhost:8000` | adresse réelle de l'API (https) | Liens générés par Laravel |
| `FRONTEND_URL` | `http://localhost:5173` | adresse réelle de l'application React (https) | Autorisation CORS + lien de réinitialisation du mot de passe |
| `LOG_LEVEL` | `debug` | `warning` | Journaux moins détaillés |
| `MAIL_MAILER` | `log` | `smtp` (+ `MAIL_HOST`, `MAIL_USERNAME`, `MAIL_PASSWORD`…) | Voir § 4 |
| `DB_PASSWORD` | vide (XAMPP) | mot de passe fort | La base contient des données de santé |

Les clés secrètes (`APP_KEY`, mot de passe de la base, clé privée des notifications push si elles sont configurées) restent **uniquement** dans `Backend/.env`. Ce fichier ne doit jamais être envoyé sur GitHub.

### Fuseau horaire

Laravel fonctionne en **UTC** (`config/app.php`). L'interface compare les heures avec l'horloge du serveur en UTC. Le Maroc est actuellement en UTC+0 ou UTC+1 selon la période (Ramadan) : avant une vraie mise en service, il faut choisir un fuseau unique (`Africa/Casablanca`) et vérifier les heures de prise dans les deux sens (enregistrement et affichage).

### Commandes de déploiement (dossier `Backend`)

```powershell
composer install --no-dev --optimize-autoloader
php artisan migrate --force
php artisan config:cache
php artisan route:cache
```

Sur le serveur, `schedule:work` est remplacé par une tâche planifiée (cron) qui lance `php artisan schedule:run` chaque minute.

### Frontend (dossier `Frontend`)

1. Créer `Frontend/.env.production` avec `VITE_API_URL=https://adresse-de-l-api/api` (le code lit cette valeur dans `src/configApi.js`).
2. `npm run build` → le dossier `dist/` est le site à publier (fichiers statiques).
3. Publier en **https** : obligatoire pour les notifications du navigateur et pour protéger le jeton de connexion.

---

## 4. E-mails (confirmation du compte, mot de passe, invitations)

MediTrack envoie 5 e-mails :

| E-mail | Quand |
|---|---|
| Confirmez votre adresse e-mail | Après l'inscription (lien valable 24 h) |
| Bienvenue sur MediTrack | Juste après la confirmation |
| Réinitialisation du mot de passe | « Mot de passe oublié » (lien valable 60 min) |
| Votre mot de passe a été modifié | Après un changement ou une réinitialisation (alerte de sécurité) |
| X vous invite à l'accompagner | Quand un patient invite un tuteur (compte existant uniquement) |

**Règle :** un compte ne peut pas se connecter tant que son adresse n'est pas confirmée. La page de connexion propose alors « Renvoyer le lien de confirmation ». Les comptes de démonstration et les superviseurs créés en ligne de commande sont déjà confirmés.

### Option A — Démonstration sans e-mail réel

`MAIL_MAILER=log` : rien n'est envoyé, chaque e-mail (avec son lien) est écrit dans `Backend/storage/logs/laravel.log`. Copier le lien dans le navigateur.

### Option B — Vrais e-mails avec Gmail

1. Utiliser un compte Gmail dédié au projet (pas votre compte personnel).
2. Activer la **validation en deux étapes** : Compte Google → Sécurité.
3. Créer un **mot de passe d'application** : Compte Google → Sécurité → « Mots de passe des applications » → nom « MediTrack ». Google affiche 16 lettres.
4. Dans `Backend/.env` (jamais dans le frontend, jamais sur GitHub) :

```env
APP_NAME=MediTrack
MAIL_MAILER=smtp
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USERNAME=meditrack.projet@gmail.com
MAIL_PASSWORD="abcd efgh ijkl mnop"
MAIL_FROM_ADDRESS="meditrack.projet@gmail.com"
MAIL_FROM_NAME="${APP_NAME}"
```

5. `php artisan config:clear`, puis relancer `php artisan serve`.
6. Tester : créer un compte avec votre propre adresse → l'e-mail arrive (vérifier aussi « Spam » / « Promotions »).

Si l'envoi échoue (mauvais mot de passe, pas d'internet), l'action est quand même enregistrée (compte créé, invitation envoyée…) et l'erreur est écrite dans `laravel.log`. L'utilisateur voit un message et peut redemander le lien.

Limite Gmail : environ 500 e-mails par jour, suffisant pour la démonstration. En production, utiliser un service d'envoi (Brevo, Resend, Postmark).

Sécurité déjà en place : liens signés et limités dans le temps, 3 à 5 demandes par minute au maximum, même réponse que le compte existe ou non (on ne révèle pas qui a un compte), toutes les sessions sont fermées après un changement de mot de passe.

---

## 5. Mes données et suppression du compte

Dans **Mon profil**, organisé comme une page de paramètres (Votre compte, Préférences, Confidentialité, Vos données) :
- **Télécharger mes données** (section « Vos données ») : un rapport PDF lisible (compte, médicaments, traitements, prises, stock, alertes, accompagnants, journal). Il s'ouvre dans la fenêtre d'impression du navigateur : choisir « Enregistrer au format PDF » (pas de bibliothèque PHP à installer, et l'arabe s'affiche correctement). Jamais le mot de passe ni les coordonnées des autres personnes.
- **Supprimer mon compte** : définitif, mot de passe actuel obligatoire et case « Je comprends » à cocher.
  - Patient : tout son suivi est effacé (clés étrangères `cascadeOnDelete`) ; ses tuteurs et superviseurs sont prévenus et les notifications qui le concernaient disparaissent de leur cloche.
  - Tuteur : ses accompagnements se terminent et les patients sont prévenus ; ce qu'il a fait pour eux reste dans leur historique, sans son nom (`nullOnDelete`).
  - Un e-mail de confirmation est envoyé à l'ancienne adresse.
- Les comptes **superviseurs** ne peuvent pas se supprimer eux-mêmes : ils sont gérés par l'administrateur technique (commandes `php artisan meditrack:...`).

## 6. Notifications : qui reçoit quoi

| Événement | Patient | Tuteur (actif) | Superviseur (affecté) |
|---|---|---|---|
| Heure de la prise, puis rappel (+15 min) | 🔔 avec « Je l'ai prise / pas prise » | — | — |
| Prise sans réponse (+45 min) | 🔔 | 🔔 (boutons si « confirmer les prises ») | 🔔 « Voir l'alerte » |
| **Stock faible** (une fois), puis **stock épuisé** (une fois) | 🔔 → Mes médicaments | 🔔 → dossier, onglet Alertes | 🔔 → l'alerte |
| Modification faite par un tuteur | 🔔 | — | — |
| Invitation | — | 🔔 + ✉️, **Accepter / Refuser dans la cloche** | — |
| Invitation acceptée / refusée, fin d'accompagnement | 🔔 | 🔔 | — |

Notifications du navigateur (hors de l'application) : le patient voit le nom de son médicament sur son propre appareil ;
un tuteur ou un superviseur voit seulement le **prénom** du patient, jamais le médicament (décision D6).
Les alertes de stock n'envoient pas de notification du navigateur entre 22 h et 7 h (elles restent dans la cloche).

Autorisations du tuteur : « Ajouter et modifier ses médicaments » **inclut** « Ajouter du stock » ; « Ajouter du stock » seul reste possible.

## 7. Limites connues (à présenter honnêtement)

- Les rappels et alertes sont des **aides au suivi**, pas des avis médicaux. MediTrack ne propose jamais de modifier un traitement ou une dose.
- Le dossier patient (tuteur/superviseur) affiche les **10 dernières** prises répondues et les **10 dernières** alertes.
- L'accueil tuteur/superviseur charge le dossier de chaque patient séparément : adapté à quelques dizaines de patients, pas à des centaines.
- Le jeton de connexion est gardé dans l'onglet (`sessionStorage`) : fermer l'onglet déconnecte l'utilisateur.
