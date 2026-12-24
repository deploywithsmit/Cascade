import { DamActivity } from './DamActivity'
import { DailyForecast } from './DailyForecast'
import { useEffect, useState } from 'react'
import { apiClient as api } from '@/services/api'
import { Button } from '@/components/ui/Button'
import { stamp } from './incidentTime'
// Display-only WRD/Pravah snapshot. Never submit as a department report.
const publishedStorage = {
  'Khadakwasla Dam': { mcm: 22.56, pct: 40.35, date: '22 Dec 2026' },
  'Panshet Dam': { mcm: 196.46, pct: 65.14, date: '22 Dec 2026' },
  'Varasgaon Dam': { mcm: 281.64, pct: 77.56, date: '21 Dec 2026' },
  'Temghar Dam': { mcm: 43.28, pct: 41.22, date: '22 Dec 2026' },
}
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
      <DamActivity key={c.id} cycle={c} />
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
  const live = recent.find(v => !v.demo && v.dam === active)
  const pending = live?.state === 'Requested'
  const sending = pending && ['Queued', 'Sending'].includes(live.reportEmail)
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
          <h2>JalSankalp AI · Pune reservoirs</h2>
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
                        'Stored water',
                        'Capacity filled',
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
                      const snapshot = publishedStorage[dam.name]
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
                            {m ? fmt(m.storage) + ' MCM' : snapshot ? snapshot.mcm + ' MCM' : 'Awaiting report'}
                            {m && <div className="text-xs">Level · {m.level_m} m</div>}
                          </td>
                          <td>
                            {m ? ((m.storage / report.capacity) * 100).toFixed(2) + '%'
                              : snapshot ? snapshot.pct + '%' : '—'}
                          </td>
                          <td>
                            {m ? stamp(m.observed_at) : snapshot?.date || 'No report'}
                            <div className="text-xs text-teal-800">
                              {m ? 'Department' : snapshot ? 'Public snapshot' : ''}
                            </div>
                          </td>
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
                · <a className="underline text-teal-800" href="https://www.mumbailakewaterlevel.in/pune-dam-water-levels/" target="_blank" rel="noreferrer">
                  Public storage data (WRD / Pravah via Mumbai Lake Water Level)
                </a>. Dated snapshots are shown until a department report arrives.
                Only department readings include water height. MCM = million cubic metres.
                TMC = thousand million cubic feet.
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
                <div className="my-3 space-y-2 border-b pb-3">
                  <Button
                    disabled={busy || sending || !data.enabled || !data.configured || !site?.scheduled}
                    onClick={() => {
                      if (window.confirm(
                        (pending ? 'Resend the existing report link' : 'Send a report request') +
                        ' for ' + active + ' to the Water Department by email?' +
                        (data.localLinks ? ' The link only opens on this computer.' : '')
                      )) send('request?dam=' + encodeURIComponent(active))
                    }}
                  >
                    {pending ? 'Resend Report Request' : 'Request Live Dam Report'}
                  </Button>
                  <p className="text-xs" role="status">
                    Official Water Department email{live?.reportEmail && ' · ' + live.reportEmail}
                    {data.localLinks && ' · Report link works on this computer only.'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 items-center">
                  <Button
                    disabled={busy}
                    onClick={() =>
                      send('demo?notify_water=true&dam=' + encodeURIComponent(active))
                    }
                  >
                    Run Dam Simulation
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => send('demo?all_dams=true')}
                  >
                    Simulate All Dams
                  </Button>
                </div>
                <p className="text-xs">
                  Run Dam Simulation emails one training notice to the Water Department.
                  Simulate All Dams sends no email. Readings are simulated. Weather
                  uses live forecasts with simulated history for missing days.
                </p>
                {c?.simulationEmail && (
                  <p role="status" className="text-sm font-medium">
                    Water Department email · {c.simulationEmail === 'SMTP accepted'
                      ? 'Accepted by mail server'
                      : c.simulationEmail}
                  </p>
                )}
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
