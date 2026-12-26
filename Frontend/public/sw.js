/*
 * MediTrack service worker (Web Push, Step 3).
 *
 * The browser keeps this small file running in the background, even when the
 * MediTrack tab is closed. It does only two things:
 *   1. "push"              : Laravel sent a notification -> show it
 *   2. "notificationclick" : the user clicked a button or the notification itself
 *
 * It has NO login token (sessionStorage is not available here). The answer buttons
 * use the signed links prepared by Laravel (data.answer_urls), valid for one dose,
 * one answer, one user, until the end of the dose's day.
 */

const notificationParDefaut = {
  title: 'MediTrack',
  body: 'Vous avez une nouvelle notification.',
}

// 1. A push message arrives
self.addEventListener('push', (event) => {
  let message = notificationParDefaut

  try {
    message = event.data ? event.data.json() : notificationParDefaut
  } catch {
    // not JSON: show the default text
  }

  const { title, ...options } = message

  event.waitUntil(Promise.all([
    self.registration.showNotification(title || 'MediTrack', options),
    prevenirOngletsOuverts({ type: 'meditrack:push-received' }), // the bell reloads right away
  ]))
})

// 2. A click on the notification or on one of its buttons
self.addEventListener('notificationclick', (event) => {
  const notification = event.notification
  const donnees = notification.data ?? {}
  const action = event.action // 'taken', 'skipped', 'open' or '' (click on the notification itself)

  notification.close()

  if ((action === 'taken' || action === 'skipped') && donnees.answer_urls?.[action]) {
    event.waitUntil(repondre(donnees, action, notification.tag))
    return
  }

  event.waitUntil(ouvrirMediTrack(donnees.open_path ?? '/'))
})

// Send the answer to Laravel with the signed link, then show the result
async function repondre(donnees, statut, tag) {
  let titre = 'Réponse enregistrée'
  let texte = statut === 'taken' ? 'Prise confirmée.' : 'Prise signalée comme non prise.'

  try {
    const reponse = await fetch(donnees.answer_urls[statut], {
      method: 'POST',
      headers: { Accept: 'application/json' },
    })
    const resultat = await reponse.json().catch(() => ({}))

    if (!reponse.ok) {
      titre = 'Réponse non enregistrée'
      texte = reponse.status === 403
        ? 'Ce lien n’est plus valable. Ouvrez MediTrack pour répondre.'
        : (resultat.message ?? 'Ouvrez MediTrack pour répondre.')
    } else {
      texte = resultat.message ?? texte
      await prevenirOngletsOuverts({ type: 'meditrack:dose-answered', dose_record_id: donnees.dose_record_id })
    }
  } catch {
    titre = 'Réponse non enregistrée'
    texte = 'Impossible de joindre MediTrack. Ouvrez l’application pour répondre.'
  }

  // Same tag: replaces the reminder, no buttons this time
  await self.registration.showNotification(titre, {
    body: texte,
    icon: '/icon-192.png',
    tag,
    data: { open_path: donnees.open_path ?? '/' },
  })
}

// If MediTrack is open in a tab, tell it to reload (the bell, and today's doses after an answer)
async function prevenirOngletsOuverts(message) {
  const onglets = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  onglets.forEach((onglet) => onglet.postMessage(message))
}

// Bring an open MediTrack tab to the front, or open a new one
async function ouvrirMediTrack(chemin) {
  const onglets = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const ongletMediTrack = onglets.find((onglet) => new URL(onglet.url).origin === self.location.origin)

  if (ongletMediTrack) {
    return ongletMediTrack.focus()
  }

  return self.clients.openWindow(chemin)
}
