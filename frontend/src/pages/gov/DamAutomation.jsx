import { DailyForecast } from './DailyForecast'
import { useEffect, useState } from 'react'
import { apiClient as api } from '@/services/api'
import { Button } from '@/components/ui/Button'
import { stamp } from './incidentTime'
const fmt = (n) => n.toFixed(3)
function Plan({ cycle: c, send, busy }) {
  const d = c.data,
    r = d.report,
    p = d.plan
  const [note, set] = useState(''),
    [minimum, limit] = useState(0)
  return (
    <section className="water-sheet space-y-4">
      <div className="flex flex-wrap justify-between gap-2">
        <h2>
          {c.dam} · Revision {d.revision}
        </h2>
        <b className="text-teal-800">
          {c.demo ? 'Training · ' : ''}
          {c.state}
        </b>
      </div>
      <p>
        Requested {stamp(c.created)} IST · Report due {stamp(d.deadline)} IST
      </p>
      {d.exception && (
        <p role="alert" className="bg-amber-50 p-3">
          {d.exception}
        </p>
      )}
      {r && (
        <>
          <div className="bg-slate-50 p-3">
            <b>
              {r.source} · {stamp(r.observed_at)} IST
            </b>
            <p>
              Level {r.level_m} m · Stored {r.storage} of {r.capacity} MCM ·
              Protected {fmt(r.dead + r.reserve)} MCM
            </p>
            <p>
              Daily inflow {r.inflow} · Outflow {r.outflow} · Demand {r.demand}{' '}
              · Consumed {r.consumption} · Leakage {r.leakage} · Other losses{' '}
              {r.other_losses} MCM
            </p>
          </div>
          <details>
            <summary>Report and {r.history.length} historical readings</summary>
            <pre className="max-h-64 overflow-auto">
              {JSON.stringify(r, null, 2)}
            </pre>
          </details>
        </>
      )}
      {['Processing', 'Submitted'].includes(c.state) && (
        <p role="status">Preparing the forecast and comparing allocations…</p>
      )}
      {p && (
        <>
          <div className="studio-metrics grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ['Final storage', fmt(p.closing) + ' MCM'],
              ['Critical days', p.critical + ' / 15'],
              ['Unmet demand', fmt(p.gap) + ' MCM'],
              ['Reduction target', p.reduction + '%'],
            ].map(([label, value]) => (
              <div className="panel" key={label}>
                <p>{label}</p>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <div className="studio-split">
            <div className="min-w-0 space-y-3">
              <p className="text-xs">
                {d.weatherWarning ||
                  `${p.rows.filter(day => day.source === 'Open-Meteo').length} of 15 days from Open-Meteo.`}{' '}
                Historical averages have higher uncertainty. No calibrated flood
                or water-level prediction. MCM means million cubic metres.
              </p>
              <DailyForecast rows={p.rows} training={c.demo} />
              <details>
                <summary>Weather, calculations and alternatives</summary>
                <p>
                  Daily closing storage equals opening storage plus inflow and
                  direct rain less evaporation, outflow and overflow. Outflow
                  includes fixed commitments, supplied demand and reported
                  losses. The model preserves dead storage plus emergency
                  reserve and caps daily outflow.
                </p>
                {d.options.map((o) => (
                  <p key={o.reduction}>
                    {o.reduction}% reduction · {o.critical} critical days ·{' '}
                    {fmt(o.gap)} MCM unmet · {fmt(o.closing)} MCM remaining
                  </p>
                ))}
              </details>
            </div>
            <aside className="studio-brief">
              <div className="studio-band">Water management plan</div>
              <div className="p-4 space-y-3">
                <h3>
                  {d.ai} · {p.reduction}% demand reduction target
                </h3>
                <p>{d.reason}</p>
                <ol className="list-decimal pl-5 space-y-2">
                  {d.actions?.map((a) => (
                    <li key={a.action}>
                      <strong>{a.action}</strong>
                      <p>{a.why}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </aside>
          </div>{' '}
          {c.state === 'Review' && (
            <div className="space-y-3 border-t pt-3">
              <h3>Officer decision · expires {stamp(d.expires)} IST</h3>
              <label className="block">
                Decision note (at least 3 characters)
                <textarea
                  className="block border rounded p-2 w-full"
                  maxLength={500}
                  value={note}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
              <label>
                Minimum reduction for a revised plan{' '}
                <select
                  value={minimum}
                  onChange={(e) => limit(+e.target.value)}
                >
                  {[0, 5, 10, 15, 20].map((n) => (
                    <option key={n} value={n}>
                      {n}%
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex gap-2 flex-wrap">
                {Object.entries({
                  approve: 'Approve plan',
                  modify: 'Request changes',
                  reject: 'Reject plan',
                }).map(([action, label]) => (
                  <Button
                    key={action}
                    disabled={busy || note.trim().length < 3}
                    variant={action === 'approve' ? 'default' : 'outline'}
                    onClick={() =>
                      send(c.id + '/decision', {
                        action,
                        revision: d.revision,
                        note,
                        minimum,
                      })
                    }
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {c.state === 'Monitoring' && (
            <>
              <p>
                Monitoring daily readings. A missing report or unexpected
                deviation pauses coordination.
              </p>
              {c.demo && (
                <Button
                  disabled={busy}
                  onClick={() => send(c.id + '/simulate')}
                >
                  Simulate unexpected storage drop
                </Button>
              )}
            </>
          )}
          {d.updates?.map((u) => (
            <p key={u.reading.observed_at}>
              {stamp(u.reading.observed_at)} IST · {u.progress} ·{' '}
              {u.reading.storage} MCM stored
            </p>
          ))}
        </>
      )}
      <details>
        <summary>Audit log · {c.audit.length} events</summary>
        {c.audit.map((e, n) => (
          <details key={n}>
            <summary>
              {stamp(e.at)} IST · {e.actor} · {e.event}
            </summary>
            <pre className="text-xs overflow-auto max-h-64">
              {JSON.stringify(JSON.parse(e.body), null, 2)}
            </pre>
          </details>
        ))}
      </details>
    </section>
  )
}
export function DamAutomation() {
  const [data, update] = useState(),
    [error, fail] = useState(''),
    [busy, set] = useState(false),
    [selected, select] = useState(
      () => new URLSearchParams(window.location.search).get('cycle') || '',
    )
  async function load() {
    update(await api.get('/api/reservoir'))
  }
  useEffect(() => {
    const tick = () => load().catch((e) => fail(e.message))
    tick()
    const timer = setInterval(tick, 5000)
    return () => clearInterval(timer)
  }, [])
  async function send(path, body = {}) {
    set(true)
    fail('')
    try {
      const result = await api.post('/api/reservoir/' + path, body)
      if (result.id) select(result.id)
      await load()
    } catch (e) {
      fail(e.message)
    } finally {
      set(false)
    }
  }
  const [focus, setFocus] = useState('')
  const cycles = data?.cycles || []
  const c =
    cycles.find((v) => v.id === selected) ||
    (!focus
      ? cycles.find((v) => data.dams.some((d) => d.name === v.dam))
      : cycles.find((v) => v.dam === focus))
  const active = c?.dam || focus || data?.dams[0]?.name
  const recent = cycles.filter(
    (v) => v.dam === active || !data.dams.some((d) => d.name === v.dam),
  )
  function open(name) {
    setFocus(name)
    const matching = cycles.filter((v) => v.dam === name)
    select((matching.find((v) => !v.demo) || matching[0])?.id || '')
  }
  const site = data?.dams.find((d) => d.name === active)
  const reported = data?.dams.filter((d) =>
    cycles.some((v) => !v.demo && v.dam === d.name && v.data.report),
  ).length
  return (
    <div className="space-y-4">
      {data && (
        <div className="studio-metrics grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            ['Reservoirs', data.dams.length],
            ['Scheduled dams', data.dams.filter((d) => d.scheduled).length],
            ['With reports', reported],
            ['Without reports', data.dams.length - reported],
          ].map(([label, value]) => (
            <div className="panel" key={label}>
              <p>{label}</p>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      )}
      <div className="studio-split">
        <section className="water-sheet min-w-0 space-y-3">
          <h2>Pune reservoirs · 15-day operations</h2>
          {data && (
            <>
              <p>Select a dam to see its forecast, approval and audit log.</p>
              <div className="overflow-x-auto">
                <table className="w-full text-left tabular-nums">
                  <caption className="sr-only">
                    Pune reservoir comparison
                  </caption>
                  <thead>
                    <tr>
                      {[
                        'Dam & river',
                        'Reference capacity',
                        'Reported storage',
                        'Water level',
                        'Last reading · IST',
                        'Department cycle',
                      ].map((t) => (
                        <th key={t}>{t}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.dams.map((dam) => {
                      const list = cycles.filter(
                        (v) => v.dam === dam.name && !v.demo,
                      )
                      const record = list.find((v) => v.data.report)
                      const report = record?.data.report
                      const m = record?.data.updates?.at(-1)?.reading || report
                      return (
                        <tr
                          key={dam.name}
                          className={active === dam.name ? 'bg-teal-50' : ''}
                        >
                          <td>
                            <button
                              className="text-teal-800 font-semibold text-left underline underline-offset-4 cursor-pointer whitespace-nowrap"
                              aria-pressed={active === dam.name}
                              onClick={() => open(dam.name)}
                            >
                              {dam.name}
                            </button>
                            <div className="text-xs">{dam.river}</div>
                          </td>
                          <td>
                            {dam.capacityTmc
                              ? dam.capacityTmc + ' TMC'
                              : 'Unavailable'}
                          </td>
                          <td>
                            {m
                              ? fmt(m.storage) +
                                ' MCM · ' +
                                Math.round(
                                  (m.storage / report.capacity) * 100,
                                ) +
                                '%'
                              : 'Unavailable'}
                          </td>
                          <td>{m ? m.level_m + ' m' : 'Unavailable'}</td>
                          <td>{m ? stamp(m.observed_at) : 'No report'}</td>
                          <td>
                            {list[0]?.state ||
                              (dam.scheduled
                                ? 'Awaiting first cycle'
                                : 'Outside schedule')}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-xs">
                <a
                  className="underline text-teal-800"
                  href="https://www.mpcb.gov.in/sites/default/files/public_hearing/exe_summary/2025-01/Executive_Summary_English_08012025.pdf#page=3"
                  target="_blank"
                  rel="noreferrer"
                >
                  Khadakwasla project summary
                </a>{' '}
                · TMC means thousand million cubic feet. Percentages use each
                report’s capacity. Readings are from submitted reports only.
              </p>
            </>
          )}
        </section>
        <aside className="panel min-w-0 overflow-hidden studio-brief">
          <div className="studio-band">{active || 'Reservoir overview'}</div>
          <div className="p-4 space-y-3">
            {site && (
              <p>
                <strong>{site.river}</strong> ·{' '}
                {site.capacityTmc
                  ? site.capacityTmc + ' TMC reference capacity'
                  : 'Capacity unavailable'}
              </p>
            )}
            <p>
              Advisory only. Follow verified official instructions. No valves,
              gates or pumps are operated.
            </p>
            {data && (
              <p>
                {!data.enabled
                  ? 'External automation off'
                  : !data.configured
                    ? 'Setup incomplete'
                    : 'Automatic requests active · ' +
                      data.dams.filter((d) => d.scheduled).length +
                      ' dams'}{' '}
                ·{' '}
                Weather from <a className="underline" href="https://open-meteo.com/">Open-Meteo</a>
              </p>
            )}
            {data && (
              <>
                {' '}
                <div className="flex flex-wrap gap-2 items-center">
                  <Button
                    disabled={busy}
                    onClick={() =>
                      send('demo?dam=' + encodeURIComponent(active))
                    }
                  >
                    Run training cycle
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => send('demo?all_dams=true')}
                  >
                    Train all dams
                  </Button>
                </div>
                <p className="text-xs">
                  Training uses simulated dam readings and requests live weather. Missing days use simulated history. No emails.
                </p>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            {c && (
              <label className="block">
                Recent cycles
                <select
                  className="block border p-2 w-full"
                  value={c.id}
                  onChange={(e) => select(e.target.value)}
                >
                  {recent.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.dam} · {stamp(v.created)} ·{' '}
                      {v.demo ? 'Training' : 'Department'} · {v.state}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </aside>
      </div>

      {c ? (
        <Plan key={c.id + c.data.revision} cycle={c} send={send} busy={busy} />
      ) : (
        <p>
          {data
            ? 'No cycles yet. Start a training cycle to explore the workflow.'
            : 'Loading cycles…'}
        </p>
      )}
    </div>
  )
}
