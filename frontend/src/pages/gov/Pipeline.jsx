import { useState } from 'react'
import { stamp } from './incidentTime'

const states = {
  steady: 'Steady operation',
  pump: 'Pump change',
  valve: 'Valve change',
  shutdown: 'Shutdown',
  demand: 'Demand change',
  elevation: 'Elevation change',
  fault: 'Sensor fault',
  stuck: 'Stuck sensor',
}
const labels = {
  normal: 'No leak signal',
  investigate: 'Check readings',
  'sensor warning': 'Unreliable readings',
  suspected: 'Suspected leak',
  'field confirmed': 'Field confirmation recorded',
}
const fmt = (n) =>
  Number.isFinite(n)
    ? n.toLocaleString('en-IN', { maximumFractionDigits: 3 })
    : 'Unavailable'
const grid = 'grid gap-3 sm:grid-cols-2 xl:grid-cols-4'
const input =
  'block w-full min-w-0 rounded border border-slate-400 bg-white mt-1 p-2 tabular-nums'

export function PipeInputs({ inputs, change, busy }) {
  const [index, select] = useState(1)
  const pos = inputs.segments[index] ? index : 0
  const pipe = inputs.segments[pos]
  function edit(key, value, global = false) {
    const copy = structuredClone(inputs)
    const target = global ? copy : copy.segments[pos]
    target[key] = value
    change(JSON.stringify(copy, null, 2))
  }
  function field(key, label, global = false) {
    const value = (global ? inputs : pipe)[key]
    return (
      <label className="min-w-0">
        {label}
        <input
          className={input}
          type="number"
          step={key === 'minutes' || key === 'window_min' ? 1 : 'any'}
          min="0"
          value={typeof value === 'number' ? value : ''}
          onChange={(e) => edit(key, e.target.valueAsNumber, global)}
        />
      </label>
    )
  }
  return (
    <fieldset disabled={busy} className="space-y-3">
      <legend className="font-semibold">Pipeline readings</legend>
      <label className="block">
        Segment to edit
        <select
          className={input}
          value={pos}
          onChange={(e) => select(Number(e.target.value))}
        >
          {inputs.segments.map((s, n) => (
            <option key={n} value={n}>
              {String(s.sensor)} · {String(s.upstream)} → {String(s.downstream)}{' '}
              · {String(s.road)}
            </option>
          ))}
        </select>
      </label>
      <p>
        Use readings from the same interval. Pressure is measured in bar and
        flow in litres per second (L/s). Recalculate checks every segment.
      </p>
      <div className={grid}>
        {field('pressure_bar', 'Current pressure (bar)')}
        {field('inlet_lps', 'Inlet flow (L/s)')}
        {field('outlet_lps', 'Outlet flow (L/s)')}
        {field('minutes', 'Duration (minutes)')}
      </div>
      <details>
        <summary>Known water use and operating conditions</summary>
        <p className="my-2">
          Enter legitimate flows separately to avoid counting them as leakage.
          Leave missing readings blank instead of entering zero.
        </p>
        <div className={grid}>
          {field('branches_lps', 'Branch use (L/s)')}
          {field('tank_fill_lps', 'Tank filling (L/s)')}
          {field('baseline_bar', 'Usual pressure (bar)')}
          {field('previous_bar', 'Previous pressure (bar)')}
          <label>
            Operating state
            <select
              className={input}
              value={pipe.state}
              onChange={(e) => edit('state', e.target.value)}
            >
              {Object.entries(states).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {field('tolerance_lps', 'Meter tolerance (L/s)')}
        </div>
      </details>
      <details>
        <summary>Detection thresholds · all segments</summary>
        <div className={grid}>
          {field('threshold_bar', 'Minimum drop (bar)', true)}
          {field('window_min', 'Minimum duration (min)', true)}
          {field('major_lps', 'High loss rate (L/s)', true)}
        </div>
      </details>
    </fieldset>
  )
}

function Segment({ r }) {
  const leak = !!r.range_m3
  const status = labels[r.status] || r.status
  const [incoming, outgoing] = r.flow_lps
  const [previous, current] = r.pressure_bar
  const reasons = [
    r.hospital && 'hospital served',
    r.population >= 10000 && 'large population',
    r.drop_bar >= 3 && 'large pressure drop',
    r.loss_lps >= r.major_lps && 'high loss rate',
  ].filter(Boolean)
  return (
    <details
      open={r.status !== 'normal'}
      className="border-t border-slate-200 pt-3"
    >
      <summary>
        {r.sensor} · {r.segment} · {r.road} · {status}
      </summary>
      <p>
        {r.zone} · {fmt(r.population)} residents · {r.observation_min} min
        observation {r.state && '· ' + states[r.state]}
      </p>
      {leak && (
        <div className="mt-3 border-l-4 border-amber-600 bg-amber-50 p-3 text-amber-950">
          <strong className="capitalize">{r.severity} priority</strong>
          {reasons.length ? ' · ' + reasons.join(', ') : ''}
          <div className="text-lg font-semibold">
            {fmt(r.loss_lps)} L/s · {fmt(r.loss_m3)} m³ estimated loss
          </div>
          <p>
            Over {r.observation_min} minutes, assuming a constant rate. Meter
            tolerance gives a range of {r.range_m3.map(fmt).join(' to ')} m³.
            One m³ equals 1,000 litres.
          </p>
        </div>
      )}
      {r.issues?.map((issue) => (
        <p key={issue} className="my-2 text-amber-900 font-medium">
          {issue}
        </p>
      ))}
      <dl className="grid sm:grid-cols-2 gap-3 my-3 bg-slate-50 p-3">
        <div>
          <dt className="font-semibold">Pressure drop · bar</dt>
          <dd>{fmt(r.drop_bar)}</dd>
          <dd>
            Usual {fmt(r.baseline_bar)} · Previous {fmt(previous)} · Current{' '}
            {fmt(current)}
          </dd>
        </div>
        <div>
          <dt className="font-semibold">Unexplained flow · L/s</dt>
          <dd>{fmt(r.imbalance_lps)}</dd>
          <dd>
            Inlet {fmt(incoming)} · Outlet {fmt(outgoing)} · Branches{' '}
            {fmt(r.branches_lps)} · Tank {fmt(r.tank_fill_lps)}
          </dd>
        </div>
      </dl>
      {r.window_min && (
        <p>
          A suspected leak requires steady operation, a drop from usual pressure
          of at least {r.threshold_bar} bar for {r.window_min} minutes or more,
          and unexplained flow above {r.tolerance_lps} L/s.
        </p>
      )}
      {leak && (
        <p className="mt-2">
          Isolation review ·{' '}
          {r.isolation_candidates.length
            ? 'Model candidates ' +
              r.isolation_candidates.join(', ') +
              '. Engineering verification required.'
            : 'Withheld. Check sensor quality, backup supply, valve coverage and remaining pressure.'}
        </p>
      )}
    </details>
  )
}

export function PipelineResults({ analysis: p }) {
  if (!p?.candidates?.length)
    return <p role="alert">No pipeline readings available. Reload a sample.</p>
  return (
    <section className="water-sheet space-y-3">
      <h2>AquaPulse · Pipeline assessment</h2>
      <p>
        Simulated readings ·{' '}
        {p.observed_at
          ? stamp(p.observed_at) + ' IST'
          : 'Timestamp unavailable'}
      </p>
      <div role="status" className="border-l-4 border-teal-700 bg-teal-50 p-3">
        <strong>
          {p.warning
            ? 'Check readings before a decision'
            : p.loss_lps
              ? 'Request field inspection'
              : 'Continue monitoring'}
        </strong>
        <p>
          {p.candidates.length} segments checked ·{' '}
          {p.candidates.filter((r) => r.range_m3).length} flagged for leakage
        </p>
        {p.warning && (
          <p>
            Unverified segments are excluded from loss estimates. Approval is
            blocked.
          </p>
        )}
      </div>
      {p.candidates.map((r) => (
        <Segment key={r.sensor} r={r} />
      ))}
      <p className="text-xs">
        This model identifies a segment, not the exact leak location. Verify
        conditions with the responsible utility before any action. No valves are
        controlled here.
      </p>
      {p.hydraulics?.blocked?.map((reason) => (
        <p key={reason}>Network review · {reason}</p>
      ))}
      <details>
        <summary>Technical evidence</summary>
        <pre className="text-xs max-h-80 overflow-auto">
          {JSON.stringify(p, null, 2)}
        </pre>
      </details>
    </section>
  )
}
