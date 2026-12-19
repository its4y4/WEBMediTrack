import { urlApi } from './configApi.js'

/*
 * Web Push on the browser side 
 * Used by BoutonNotificationsPush (activate / deactivate) and BoutonDeconnexion (logout).
 *
 * How it works:
 *   1. the browser asks the user for permission,
 *   2. it registers the service worker (public/sw.js),
 *   3. it creates a "subscription" (the push address of this browser),
 *   4. we send it to Laravel (POST /api/push-subscriptions) for the logged-in user.
 */

// The VAPID PUBLIC key (Frontend/.env). Never the private key: it stays in Backend/.env.
const clePubliqueVapid = import.meta.env.VITE_VAPID_PUBLIC_KEY

const cheminServiceWorker = '/sw.js'

// Does this browser support Web Push, and is the key configured?
export function pushDisponible() {
  return Boolean(clePubliqueVapid)
    && 'serviceWorker' in navigator
    && 'PushManager' in window
    && 'Notification' in window
}

// The subscription of THIS browser, or null
async function lireAbonnement() {
  const enregistrement = await navigator.serviceWorker.getRegistration(cheminServiceWorker)
  return enregistrement ? enregistrement.pushManager.getSubscription() : null
}

/**
 * Current state, for the button:
 *   'indisponible' : browser not compatible or key missing
 *   'refuse'       : the user blocked notifications for this site
 *   'actif'        : notifications are activated on this browser FOR THE LOGGED-IN USER
 *   'inactif'      : not activated yet
 *
 * A subscription belongs to a browser, not to a person. If this browser was
 * subscribed by ANOTHER user (e.g. Fatima closed the tab without logging out,
 * then Ahmed logs in), it is removed from the browser: Fatima's notifications
 * must not appear during Ahmed's session. Ahmed can then activate his own.
 */
export async function lireEtatPush(token) {
  if (!pushDisponible()) return 'indisponible'
  if (Notification.permission === 'denied') return 'refuse'

  const abonnement = await lireAbonnement()
  if (!abonnement || Notification.permission !== 'granted') return 'inactif'
  if (!token) return 'inactif'

  const reponse = await appelerApi(token, 'POST', { endpoint: abonnement.endpoint }, '/check')
  if (!reponse.ok) return 'inactif' // Laravel unreachable: the user can click "Activer" again

  const { active } = await reponse.json()
  if (active) return 'actif'

  await abonnement.unsubscribe() // belonged to someone else (or was deleted in Laravel)
  return 'inactif'
}

// The browser gives the key as text (base64url); PushManager needs bytes
function cleEnOctets(base64Url) {
  const remplissage = '='.repeat((4 - (base64Url.length % 4)) % 4)
  const base64 = (base64Url + remplissage).replace(/-/g, '+').replace(/_/g, '/')
  const brut = window.atob(base64)
  return Uint8Array.from(brut, (caractere) => caractere.charCodeAt(0))
}

function appelerApi(token, methode, corps, suffixe = '') {
  return fetch(`${urlApi}/push-subscriptions${suffixe}`, {
    method: methode,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(corps),
  })
}

/**
 * Activate notifications on this browser for the logged-in user.
 * Returns the new state ('actif' or 'refuse'); throws an Error with a message otherwise.
 */
export async function activerPush(token) {
  if (!pushDisponible()) throw new Error('Votre navigateur ne permet pas les notifications.')

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'refuse' : 'inactif'

  await navigator.serviceWorker.register(cheminServiceWorker)
  const enregistrement = await navigator.serviceWorker.ready

  const abonnement = (await enregistrement.pushManager.getSubscription())
    ?? await enregistrement.pushManager.subscribe({
      userVisibleOnly: true, // required by browsers: every push shows a notification
      applicationServerKey: cleEnOctets(clePubliqueVapid),
    })

  const encodages = PushManager.supportedContentEncodings ?? ['aesgcm']
  const reponse = await appelerApi(token, 'POST', {
    ...abonnement.toJSON(), // { endpoint, keys: { p256dh, auth } }
    content_encoding: encodages.includes('aes128gcm') ? 'aes128gcm' : 'aesgcm',
  })

  if (!reponse.ok) {
    // Laravel refused: do not leave a browser subscription that Laravel does not know
    await abonnement.unsubscribe().catch(() => {})
    throw new Error('Activation impossible. Réessayez.')
  }

  return 'actif'
}

/**
 * Deactivate notifications on this browser: removed in Laravel AND in the browser.
 * Called by the button and at logout (shared computer: the next user must not receive them).
 */
export async function desactiverPush(token) {
  if (!pushDisponible()) return 'indisponible'

  const abonnement = await lireAbonnement()
  if (!abonnement) return 'inactif'

  if (token) {
    // If Laravel cannot be reached, we still unsubscribe the browser:
    // Laravel will delete the unknown address the next time it tries to send to it.
    await appelerApi(token, 'DELETE', { endpoint: abonnement.endpoint }).catch(() => null)
  }

  await abonnement.unsubscribe()
  return 'inactif'
}
