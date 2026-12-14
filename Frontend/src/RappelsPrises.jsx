import { utiliserLangue } from './langue.js'

export default function RappelsPrises({ rappels }) {
  const { t } = utiliserLangue()

  return (
    <section>
      <h2>{t('Rappels de prise')}</h2>

      <div aria-live="polite">
        {rappels.length === 0 ? (
          <p>{t('Aucun rappel en cours.')}</p>
        ) : (
          <ul>
            {rappels.map((prise) => (
              <li key={prise.id}>
                <strong dir="ltr">{prise.scheduled_at.slice(11, 16)}</strong>
                {' · '}
                {prise.medication_name}
                {prise.dosage && ` (${prise.dosage})`}
                {' · '}{t('À confirmer')}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
