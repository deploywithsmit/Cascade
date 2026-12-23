import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { stamp } from './incidentTime'

const cases = {
  normal: ['Baseline', 'Uses all entered inflow and demand.'],
  delayed: [
    'Delayed monsoon',
    'Uses 40% of the entered inflow and runoff each month.',
  ],
  drought: ['Drought', 'Uses 10% of the entered inflow and runoff each month.'],
  growth: [
    'Higher demand',
    'Raises sector demand by 25%. Supply limits stay fixed.',
  ],
  unrepaired: [
    'Persistent leak',
    'Applies the estimated leak for 720 hours each month instead of 24 hours in month one. With no leak this matches baseline.',
  ],
}
const number = (v) => (Number.isFinite(v) ? v.toFixed(2) : 'Unavailable')
const warn = (m) =>
  m.reserve_risk ||
  m.deficit > 1e-9 ||
  m.unmet_commitment > 1e-9 ||
  m.unmet_losses > 1e-9

export function ReservoirInputs({ inputs, change, busy }) {
  const u = inputs.unit
  function field(name, label, index) {
    const value = index === undefined ? inputs[name] : inputs[name][index]
    return (
      <label className="block text-sm font-medium" key={label}>
        {label}
        <input
          type="number"
          step="any"
          min="0"
          disabled={busy}
          value={typeof value === 'number' ? value : ''}
          className="mt-1 block w-full rounded border border-slate-400 px-3 py-2 font-normal tabular-nums"
          onChange={(e) => {
            const next = structuredClone(inputs)
            const n = e.target.valueAsNumber
            if (index === undefined) next[name] = n
            else next[name][index] = n
            change(JSON.stringify(next, null, 2))
          }}
        />
      </label>
    )
  }
  return (
    <fieldset className="space-y-3">
      <legend className="font-semibold">Reservoir volumes · {u}</legend>
      <p>
        Enter the total water stored, including dead storage and reserve. Use
        one unit throughout. Results are in MCM (million cubic metres).
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {field('storage', 'Storage (' + u + ')')}
        {field('capacity', 'Capacity')}
        {field('dead', 'Dead storage')}
        {field('reserve', 'Protected reserve')}
      </div>
      <p className="text-xs text-slate-600">
        Dead storage is unavailable. Reserve is kept aside before allocating
        water. Their sum must fit within capacity.
      </p>
      <details>
        <summary>Monthly inflow, commitments and evaporation</summary>
        <p className="my-2">
          Enter incoming water per month in {u}, excluding rainfall runoff added
          separately. Commitments are set aside before sector demand.
        </p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {inputs.inflow.map((_, i) => field('inflow', 'Month ' + (i + 1), i))}
          {field('committed', 'Committed per month')}
          {field('evaporation_mm', 'Evaporation (mm/month)')}
          {field('surface_km2', 'Surface area (km²)')}
        </div>
      </details>
    </fieldset>
  )
}

export function ReservoirResults({ balance: b }) {
  const [key, choose] = useState('delayed')
  if (b.warning || !b.scenarios?.[key]?.length)
    return (
      <p role="alert">
        {b.warning || 'Forecast unavailable.'} Reload the sample to get a fresh
        simulation.
      </p>
    )
  const months = b.scenarios[key],
    first = months.find(warn),
    floor = months.find((m) => m.essential_gap > 1e-9)
  const max = Math.max(
    1,
    ...Object.values(b.scenarios)
      .flat()
      .map((m) => m.closing),
  )
  return (
    <section className="water-sheet space-y-4">
      <div>
        <h2>JalSankalp AI · Reservoir outlook</h2>
        <p>
          {b.project} · Simulated input from {stamp(b.observed_at)} IST · No
          live feed
        </p>
      </div>
      <dl className="grid grid-cols-2 sm:grid-cols-4 border-y border-slate-200 py-3 gap-3">
        {Object.entries({
          'Total stored': b.gross_mcm,
          'Above dead storage': b.live_mcm,
          'Protected reserve': b.reserve,
          'Usable at start':
            b.usable_mcm ?? Math.max(0, b.live_mcm - b.reserve),
        }).map(([label, v]) => (
          <div key={label}>
            <dt className="text-xs text-slate-600">{label}</dt>
            <dd className="font-semibold text-base text-slate-900">
              {number(v)} MCM
            </dd>
          </div>
        ))}
      </dl>
      <div
        className="flex gap-2 flex-wrap"
        role="group"
        aria-label="Compare assumptions"
      >
        {Object.entries(cases).map(([id, [label]]) => (
          <Button
            size="sm"
            key={id}
            variant={key === id ? 'default' : 'outline'}
            aria-pressed={key === id}
            onClick={() => choose(id)}
          >
            {label}
          </Button>
        ))}
      </div>
      <div aria-live="polite" className="space-y-2">
        <p>{cases[key][1]}</p>
        <div
          className={
            'border-l-4 p-3 ' +
            (first
              ? 'border-amber-600 bg-amber-50 text-amber-950'
              : 'border-teal-700 bg-teal-50 text-teal-950')
          }
        >
          <strong>
            {first
              ? 'First supply concern in month ' + first.month
              : 'No supply gap in this simulation'}
          </strong>
          {first && (
            <p>
              Unmet demand in month {first.month} is {number(first.deficit)}{' '}
              MCM. Check the monthly balance for reserve and commitment gaps.
            </p>
          )}
          {floor && (
            <p>
              Month {floor.month} falls {number(floor.essential_gap)} MCM short
              of the household minimum. Refer this scenario for officer review.
            </p>
          )}
        </div>
      </div>
      <div>
        <h3>Closing usable storage · MCM</h3>
        <p className="text-xs mb-3">
          Water left after losses, commitments and allocations, excluding
          reserve. Zero does not mean the reservoir is empty.
        </p>
        {months.map((m) => (
          <div
            className="grid grid-cols-[4.5rem_1fr_4.5rem] gap-2 items-center py-1"
            key={m.month}
          >
            Month {m.month}
            <meter
              aria-label={'Month ' + m.month + ' closing usable water in MCM'}
              className="w-full h-5"
              min={0}
              max={max}
              value={Math.max(0, m.closing)}
            />
            <b className="text-right tabular-nums">{number(m.closing)}</b>
          </div>
        ))}
      </div>
      <details>
        <summary>Monthly balance and sector allocations</summary>
        <p className="my-2">
          All amounts in MCM. Shortage is requested water minus allocated water.
          A sector cap can cause a shortage even when water remains.
        </p>
        {months.map((m) => (
          <details key={m.month} className="border-t py-2">
            <summary>
              Month {m.month} · {number(m.deficit)} MCM unmet{' '}
              {warn(m) ? '· Review' : ''}
            </summary>
            <dl className="grid sm:grid-cols-2 gap-x-6 my-2">
              {Object.entries({
                'Opening usable': m.opening,
                'Incoming water': m.inflow,
                Evaporation: m.evaporation,
                'Leak loss': m.loss,
                'Commitments met': m.committed,
                'Commitment gap': m.unmet_commitment,
                'Reserve shortfall': m.reserve_shortfall,
                'Losses exceeding live water': m.unmet_losses,
                'Overflow above capacity': m.spill,
                'Household minimum gap': m.essential_gap,
                'Closing usable': m.closing,
              }).map(([label, v]) => (
                <div className="flex gap-2 justify-between" key={label}>
                  <dt>{label}</dt>
                  <dd>{number(v)}</dd>
                </div>
              ))}
            </dl>
            <div className="overflow-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr>
                    <th className="text-left">Sector</th>
                    <th>Demand</th>
                    <th>Allocated</th>
                    <th>Shortage</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.keys(m.demand).map((k) => (
                    <tr key={k}>
                      <th className="text-left capitalize">{k}</th>
                      <td>{number(m.demand[k])}</td>
                      <td>{number(m.allocation[k])}</td>
                      <td>{number(m.shortage[k])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        ))}
      </details>
      <details>
        <summary>Model assumptions and conservation review</summary>
        <p>
          {b.policy} · {b.source} · Effective {b.effective}. Final usable water
          across the five scenarios ranges from{' '}
          {b.range_mcm.map(number).join(' to ')} MCM. This range is not a
          probability estimate.
        </p>
        <p>
          Commitments and the household minimum come first. Industrial reuse
          reduces demand where eligible. The officer assessment always uses the
          delayed monsoon case.
        </p>
        {b.pani_kapat.length ? (
          b.pani_kapat.map((c) => (
            <p key={c.month}>
              Month {c.month} · {c.phase} · Modelled reduction target{' '}
              {number(c.target_reduction_mcm)} MCM over {c.duration_days} days.
              Potential savings {number(c.potential_savings_mcm)} MCM.
            </p>
          ))
        ) : (
          <p>No delayed monsoon conservation review flagged.</p>
        )}
        <p>{b.alternative}. These are illustrative options only.</p>
      </details>
    </section>
  )
}
