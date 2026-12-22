import { stamp } from './incidentTime'
export function ScenarioClock({ details: d }) {
  const s = d.schedule
  if (!s) return null
  const accelerated = s.mode === 'accelerated'
  const last = d.history.at(-1)?.scenarioTime
  const rows = [
    ['Issue detected', s.start],
    ...(s.planAt && d.plan ? [['Plan prepared', s.planAt]] : []),
    [
      s.approved ? 'Plan approved' : 'Approval target',
      s.approved || s.reviewDue,
    ],
  ]
  if (s.approved) {
    if (d.dispatch !== 'smtp')
      rows.push(['Traffic and Water notified', s.approved])
    d.history.forEach((entry, n) => {
      const step = d.plan[n]
      const dept = {
        traffic: 'Traffic',
        water: 'Water',
        'civic-complaints': 'Civic',
        coordinator: 'Coordinator',
      }[step.agent]
      rows.push([dept + ' · ' + step.label, entry.scenarioTime])
    })
    if (!d.check) rows.push(['Recovery target', s.finish])
  }
  return (
    <div className="rounded-xl bg-teal-50 p-3 my-3 text-sm text-teal-950">
      <strong>
        {accelerated ? 'Accelerated simulation' : 'Elapsed time'} · IST
      </strong>
      <p>
        {Math.round(s.review / 60)} min review · {Math.floor(s.duration / 3600)}{' '}
        h {Math.floor((s.duration % 3600) / 60)} min repair target
      </p>
      {rows.map(([name, time], n) => (
        <div
          key={n}
          className="flex flex-wrap justify-between gap-1 py-1 border-b border-teal-100"
        >
          <span>{name}</span>
          <b className="tabular-nums">{stamp(time)}</b>
        </div>
      ))}
      {last && (
        <p className="mt-2">
          Time since detection · {Math.floor((last - s.start) / 3600)} h{' '}
          {Math.floor(((last - s.start) % 3600) / 60)} min
        </p>
      )}
      {d.broadcast && (
        <div className="rounded-lg bg-white p-3 mt-2">
          <strong>WhatsApp · {d.broadcast.audience}</strong>
          <p>{d.broadcast.text}</p>
          <small>{d.broadcast.status} · No external messages sent</small>
        </div>
      )}
    </div>
  )
}
