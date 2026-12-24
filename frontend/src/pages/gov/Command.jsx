import SavingsBasis from '../../components/SavingsBasis'
import { ResponsePlan } from '@/components/dashboard/ResponsePlan'
import { stamp } from './incidentTime'
import { ScenarioClock } from './ScenarioClock'
import { useEffect, useState } from 'react'
import {
  Activity,
  ShieldCheck,
  RotateCcw,
  MapPinned,
  ChartColumn,
  Radio,
  ArrowRight,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { apiClient as api, API_CONFIG } from '@/services/api'
import { DistrictMap } from './DistrictMap'
import { colors } from './zoneColors'
import { Distribution } from './Distribution'
import './command.css'
const money = (n) => '₹' + Math.round(n).toLocaleString('en-IN')
function Timeline({ incident: i }) {
  const d = i.details,
    auto = d.dispatch === 'auto',
    jobs = i.jobs || []
  const next = d.plan?.[d.history?.length]
  return (
    <section className="panel">
      <div className="flex justify-between flex-wrap">
        <h2>Incident timeline</h2>
        <small>Pune time · IST</small>
      </div>
      <ScenarioClock details={d} />
      <details
        key={d.dispatch || 'pending'}
        open={!auto || d.schedule?.mode !== 'accelerated'}
      >
        <summary className="text-sm cursor-pointer font-semibold">
          Actual activity log · IST
        </summary>
        <div className="grid sm:grid-cols-3 gap-2 my-3">
          {[
            ['Incident triggered', i.created.replace(' ', 'T') + 'Z'],
            ['Plan approved', jobs[0]?.approved],
            [
              'Recovery verified',
              i.phase === 'Resolved' && d.history?.at(-1)?.time,
            ],
          ].map(([label, time]) => (
            <div className="rounded-lg bg-slate-50 p-3" key={label}>
              <p>{label}</p>
              <b>{stamp(time)}</b>
            </div>
          ))}
        </div>
        {!!jobs.length && (
          <>
            <p>
              {auto
                ? 'Automatic demo · simulated department updates'
                : d.dispatch === 'smtp'
                  ? 'Email submitted means the mail server accepted it. Acceptance confirms the department responded.'
                  : 'Local demo · open each task to act as the department.'}
            </p>
            <div className="grid sm:grid-cols-2 gap-3 my-2">
              {jobs.map((j) => {
                const notice = i.mail.find(
                  (m) => m.department === j.department && !m.report,
                )
                const link = notice?.body.match(
                  /department\.html#([\w-]+)/,
                )?.[1]
                return (
                  <div
                    key={j.department}
                    className="rounded-xl border border-slate-200 p-3"
                  >
                    <div className="flex justify-between">
                      <strong>{j.department}</strong>
                      <b className="text-teal-700">
                        {j.completed
                          ? 'Completed'
                          : j.started
                            ? 'In progress'
                            : j.accepted
                              ? 'Accepted'
                              : j.sent
                                ? 'Awaiting acceptance'
                                : 'Sending'}
                      </b>
                    </div>
                    {[
                      [
                        d.dispatch === 'smtp'
                          ? 'Email submitted'
                          : 'Notice delivered',
                        j.sent,
                      ],
                      ['Accepted', j.accepted],
                      ['Work started', j.started],
                      ['Work completed', j.completed],
                    ].map(([label, time]) => (
                      <div
                        key={label}
                        className="flex flex-wrap justify-between text-sm mt-2"
                      >
                        <span>{label}</span>
                        <span
                          className={time ? 'tabular-nums' : 'text-slate-400'}
                        >
                          {stamp(time)}
                        </span>
                      </div>
                    ))}
                    {j.error && <p role="alert">{j.error}</p>}
                    {link && !j.completed && i.phase === 'Executing' && (
                      <a
                        className="chip mt-3"
                        target="_blank"
                        rel="noreferrer"
                        href={'/department.html#' + link}
                      >
                        Open {j.department} task ↗
                      </a>
                    )}
                    {j.summary && (
                      <div className="mt-3 bg-teal-50 p-2 rounded-lg break-words">
                        <b>Completion report</b>
                        <p>{j.summary}</p>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            {!auto &&
              i.phase === 'Executing' &&
              next?.agent === 'coordinator' &&
              jobs.some((j) => !j.completed) && (
                <p>Waiting for department reports before verification.</p>
              )}
          </>
        )}
      </details>
    </section>
  )
}
function DepartmentMail({ incident }) {
  const mail = incident.mail || []
  if (!mail.length) return null
  return (
    <section className="panel">
      <h2>Department emails</h2>
      <p aria-live="polite">
        Demo mailbox ·{' '}
        {incident.details.dispatch === 'manual'
          ? 'See submitted reports in the timeline'
          : mail.length === 4
            ? 'Both completion reports received'
            : incident.phase === 'Resolved'
              ? 'Awaiting simulated reports · about 10 seconds after verification'
              : incident.phase === 'Failed'
                ? 'Verification failed · no completion reports'
                : 'Notices delivered locally · reports follow verification'}
      </p>
      {[...mail].reverse().map((m) => (
        <details
          className="border-t border-slate-100 py-3 mt-1"
          key={m.department + m.report}
        >
          <summary className="cursor-pointer font-semibold text-teal-800">
            {m.department} ·{' '}
            {m.report ? 'Completion report received' : 'Urgent notice sent'} ·{' '}
            {stamp(m.time)} IST
          </summary>
          <p className="mt-2 break-all">
            {m.from} → {m.to}
          </p>
          <strong>{m.subject}</strong>
          <div className="my-3 whitespace-pre-line text-sm break-words">
            {m.body}
          </div>
          <a
            className="text-teal-700 underline"
            download={
              m.department + (m.report ? '-report' : '-notice') + '.eml'
            }
            href={
              'data:message/rfc822;charset=utf-8,' + encodeURIComponent(m.eml)
            }
          >
            Download email
          </a>
        </details>
      ))}
    </section>
  )
}
function Incident({ incident: i, act, busy }) {
  const d = i.details,
    done = i.phase === 'Resolved',
    waiting = i.phase === 'Review' && !!d.plan
  const reviewMinutes =
    d.schedule?.mode === 'elapsed'
      ? Math.max(0, Math.ceil((d.schedule.reviewDue - i.serverTime) / 60))
      : 0
  const [mode, setMode] = useState('auto')
  const [price, set] = useState(d.pick.cost)
  return (
    <>
      <section className="panel">
        <div className="flex justify-between gap-2">
          <h2>{d.name}</h2>
          <b className="text-teal-700">{i.phase}</b>
        </div>
        <p>
          {d.response} · {d.area} · {d.population.toLocaleString()} residents ·
          Severity {d.severity}/100
        </p>
        <div className="mt-3 rounded-lg bg-slate-50 p-3">
          <strong>Likely cause</strong>
          <p>{d.cause}</p>
          <details className="mt-1 text-xs">
            <summary className="cursor-pointer text-teal-800">
              Initial readings
            </summary>
            {d.diagnostics.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </details>
        </div>
        <ResponsePlan incident={i} />
        {!d.plan && i.phase === 'Review' && (
          <p>Reset this older demo to generate a new plan.</p>
        )}
        {d.check && (
          <div className="mb-3 rounded-lg bg-teal-50 p-3">{d.check}</div>
        )}
        {waiting && (
          <label className="block mb-3">
            Department response
            <select
              className="block border rounded-lg p-2 w-full my-2"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              <option value="auto">Automatic demo</option>
              <option value="manual">Manual demo · task links</option>
              <option disabled={!i.smtpReady} value="smtp">
                Send real emails {!i.smtpReady && '· setup required'}
              </option>
            </select>
            <small>
              {mode === 'auto'
                ? 'Local notices and simulated reports.'
                : mode === 'manual'
                  ? 'Open the assigned tasks in the timeline after approval.'
                  : 'Approval emails ' + i.emailDepartments.join(' and ') + '. Work waits for a response.'}
            </small>
          </label>
        )}
        {waiting && (
          <p>
            WhatsApp demo · {d.area} residents only, after verified recovery.
          </p>
        )}

        {waiting && (
          <button
            className="solid w-full"
            disabled={busy || reviewMinutes > 0}
            onClick={async () => {
              await act('/twin/' + i.id + '/approve?mode=' + mode)
              document
                .getElementById('city-network')
                ?.scrollIntoView({ block: 'start' })
            }}
          >
            <ShieldCheck size={16} />
            {reviewMinutes
              ? 'Approval available in ' + reviewMinutes + ' min'
              : 'Approve simulation'}
          </button>
        )}
        <button
          className="chip w-full mt-2"
          disabled={busy}
          onClick={() => act('/twin/' + i.id + '/reset')}
        >
          <RotateCcw size={14} />
          Reset demo
        </button>
      </section>
      <section className="panel">
        <h2>
          {done
            ? 'Simulated outcome'
            : waiting
              ? 'Expected change'
              : 'Current conditions'}
        </h2>
        <table className="w-full text-left">
          <thead>
            <tr>
              <th>Indicator</th>
              <th>Before</th>
              <th>{waiting ? 'Forecast' : 'Now'}</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(d.before).map(([k, v]) => (
              <tr className="border-t border-gray-100" key={k}>
                <td className="py-2">{k}</td>
                <td>{v}</td>
                <td className="text-teal-700 font-bold">
                  {(waiting ? d.after : d.current || d.before)[k]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="panel">
        <h2>Economic impact</h2>
        <p>Simulated estimates · 12 hours without intervention</p>
        <h2>{money(d.baseline)} at risk</h2>
        {d.options.map((o) => (
          <div
            key={o.window}
            className="flex justify-between border-b border-slate-100 py-2"
          >
            <span>
              {o.window} {!o.eligible && '· blocked'}
            </span>
            <b>{money(o.total)}</b>
          </div>
        ))}
        <label className="block mt-3">
          Test intervention cost (₹)
          <input
            className="border rounded-lg p-2 block w-full"
            type="number"
            min="0"
            value={price}
            onChange={(e) => set(Math.max(0, +e.target.value))}
          />
        </label>
        <h2 className="text-teal-700">
          {money(d.baseline - d.pick.damage - price)} net avoided
        </h2>
        <p>
          Less residual damage of {money(d.pick.damage)} and intervention cost.
          This estimate uses modeled service disruption, delays and water loss.
        </p>
      </section>
    </>
  )
}
export function Command() {
  const [state, update] = useState(),
    [err, error] = useState(''),
    [busy, set] = useState(false),
    [tab, view] = useState('Map'),
    [clock, setClock] = useState('accelerated'),
    [start, setStart] = useState('13:00'),
    [hours, setHours] = useState(4),
    [ai, enable] = useState(true)
  async function refresh() {
    update(await api.get('/api/twin'))
  }
  useEffect(() => {
    if (API_CONFIG.useMockFallback) return
    const sync = () => refresh().catch((e) => error(e.message))
    sync()
    const timer = setInterval(sync, 1800)
    return () => clearInterval(timer)
  }, [])
  async function act(path, body = {}) {
    set(true)
    error('')
    try {
      await api.post('/api' + path, body)
      await refresh()
    } catch (e) {
      error(e.message)
    } finally {
      set(false)
    }
  }
  if (API_CONFIG.useMockFallback)
    return (
      <Link to="/gov/settings">
        Choose FastAPI in Settings to run the digital twin
      </Link>
    )
  if (!state) return <p>{err || 'Loading district conditions…'}</p>
  const i = state.incident,
    d = i?.details,
    active = d && i.phase !== 'Resolved',
    live = tab === 'Monitoring'
  return (
    <div className="command space-y-4">
      <div className="flex flex-wrap gap-2 items-center">
        {Object.entries({
          Map: MapPinned,
          Monitoring: Radio,
          Reports: ChartColumn,
        }).map(([label, Icon]) => (
          <button
            key={label}
            className="chip"
            aria-pressed={tab === label}
            onClick={() => view(label)}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
        <span className="ml-auto text-xs font-semibold px-3 py-2 rounded-lg bg-amber-50 text-amber-900">
          {live ? 'Observed data only' : 'Simulation · Sample data'}
        </span>
      </div>
      {err && (
        <p role="alert" className="text-red-700">
          {err}
        </p>
      )}
      {tab === 'Reports' ? (
        <Distribution state={state} act={act} busy={busy} />
      ) : live ? (
        <section className="panel">
          <h2>Sensor monitoring</h2>
          <p>
            Checked every five seconds · Operator-supplied observations only
          </p>
          {!state.observed.length ? (
            <p className="py-10">
              No connected measurements yet. Use Map for the synthetic city.
            </p>
          ) : (
            <>
              <DistrictMap key="observed" live state={state} />
              {state.observed.map((o) => (
                <p key={o.id}>
                  {o.project} · {o.segment.sensor} ·{' '}
                  {o.alert || o.analysis.status} ·{' '}
                  {o.usable ? o.analysis.loss_lps + ' L/s' : 'Unavailable'} ·{' '}
                  {o.source} · {o.observed_at} · {o.advice}
                </p>
              ))}
              <h2 className="mt-4">Recent changes</h2>
              {state.alerts.map((a) => (
                <p key={a.id}>
                  {a.created} UTC · {a.project} · {a.sensor} · {a.summary}
                </p>
              ))}
            </>
          )}
        </section>
      ) : (
        <>
          <div className="studio-metrics grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ['District health', active ? d.health + '/100' : '100/100'],
              [
                'Residents exposed',
                active ? d.population.toLocaleString() : '0',
              ],
              ['Pending approval', i?.phase === 'Review' ? 1 : 0],
              ['Estimated savings', d ? money(d.savings) : '—'],
            ].map(([k, v]) => (
              <div className="panel" key={k}>
                <p>{k}</p>
                <strong className="text-2xl tracking-tight">{v}</strong>
                {k === 'Estimated savings' && d && <SavingsBasis data={d} />}
              </div>
            ))}
          </div>
          <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(315px,30%)] gap-4 items-start">
            <div className="space-y-4 min-w-0">
              <section className="panel">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
                  <h2 id="city-network">City network</h2>
                  <span className="text-xs">
                    {active ? d.area + ' · ' + d.name : 'All six zones stable'}
                  </span>
                </div>
                {d?.plan && !['Review', 'Planning'].includes(i.phase) && (
                  <div
                    aria-live="polite"
                    className="rounded-lg bg-teal-50 p-3 mb-3 text-teal-950"
                  >
                    <strong>
                      {d.history.length
                        ? 'Step ' +
                          d.history.length +
                          ' of ' +
                          d.plan.length +
                          ' · ' +
                          d.plan[d.history.length - 1].label
                        : 'Approved · starting simulation'}
                    </strong>
                    {d.schedule && (
                      <p>
                        {d.schedule.mode === 'accelerated'
                          ? 'Simulation clock'
                          : 'Elapsed mode'}{' '}
                        ·{' '}
                        {stamp(
                          d.history.at(-1)?.scenarioTime || d.schedule.approved,
                        )}{' '}
                        IST · Target {stamp(d.schedule.finish)}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 my-2 text-sm">
                      {Object.entries(d.current).map(([k, v]) => (
                        <span key={k}>
                          {k} <b>{v}</b>
                        </span>
                      ))}
                    </div>
                    <p>
                      {money(d.remainingRisk ?? d.baseline)} remaining simulated
                      risk ·{' '}
                      {d.check || 'Next · ' + d.plan[d.history.length].label}
                    </p>
                  </div>
                )}
                <DistrictMap key={i?.id || 'city'} state={state} />
                <div className="flex flex-wrap gap-3 mt-3">
                  {Object.entries(colors).map(([k, v]) => (
                    <span className="flex items-center gap-1 text-xs" key={k}>
                      <span
                        className="rounded-full w-2 h-2"
                        style={{ background: v }}
                      />
                      {k}
                    </span>
                  ))}
                </div>
              </section>
              {i && <Timeline incident={i} />}
              {i && <DepartmentMail incident={i} />}
              {d && (
                <section className="panel">
                  <h2>
                    {d.history?.length
                      ? 'Recalculated cascade'
                      : 'Predicted cascade'}
                  </h2>
                  <div className="flex items-center gap-2 flex-wrap my-3">
                    {[
                      d.name,
                      ...d.effects
                        .reduce(
                          (a, e) => (e.path.length > a.length ? e.path : a),
                          [],
                        )
                        .slice(1),
                      'Economic loss',
                    ].map((s, n) => (
                      <span
                        key={n}
                        className="flex items-center gap-1 capitalize font-medium"
                      >
                        {!!n && <ArrowRight size={14} />}
                        {s.replaceAll('_', ' ')}
                      </span>
                    ))}
                  </div>
                  {d.effects.slice(0, 5).map((e) => (
                    <div
                      key={e.node}
                      title={e.explanation}
                      className="flex items-center gap-3 py-1"
                    >
                      <span className="capitalize w-36">
                        {e.node.replaceAll('_', ' ')}
                      </span>
                      <div className="flex-1 bg-slate-100 rounded">
                        <div
                          className="h-2 rounded bg-teal-600"
                          style={{ width: e.severity + '%' }}
                        />
                      </div>
                      {Math.round(e.severity)}
                    </div>
                  ))}
                  <Link
                    className="text-teal-700 underline"
                    to="/gov/dependencies"
                  >
                    Explore dependencies
                  </Link>
                </section>
              )}
            </div>
            <div className="studio-analysis space-y-4 min-w-0">
              {i ? (
                <Incident key={i.id} incident={i} act={act} busy={busy} />
              ) : (
                <section className="panel">
                  <h2 className="flex gap-2 items-center">
                    <Activity size={18} />
                    Start an incident
                  </h2>
                  <p>
                    Choose one scenario. Cascade will compare response options
                    and wait for your approval.
                  </p>
                  <details className="my-3">
                    <summary className="cursor-pointer font-medium text-teal-800">
                      Timing ·{' '}
                      {clock === 'accelerated'
                        ? 'Accelerated demo'
                        : 'Real elapsed time'}
                    </summary>{' '}
                    <div className="bg-slate-50 rounded-xl p-3 my-3 text-sm">
                      <label>
                        Incident clock
                        <select
                          className="block w-full p-2 rounded-md my-1"
                          value={clock}
                          onChange={(e) => setClock(e.target.value)}
                        >
                          <option value="accelerated">Accelerated demo</option>
                          <option value="elapsed">Real elapsed time</option>
                        </select>
                      </label>
                      <div className="flex flex-wrap gap-3">
                        {clock === 'accelerated' && (
                          <label>
                            Start · IST
                            <input
                              className="block rounded-md p-2"
                              type="time"
                              value={start}
                              onChange={(e) => setStart(e.target.value)}
                            />
                          </label>
                        )}
                        <label>
                          Base repair time
                          <select
                            className="block rounded-md p-2"
                            value={hours}
                            onChange={(e) => setHours(Number(e.target.value))}
                          >
                            {[1, 2, 3, 4, 6, 8, 12, 24].map((n) => (
                              <option key={n} value={n}>
                                {n} hours
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <p className="mt-2">
                        {clock === 'accelerated'
                          ? 'Review takes 8–22 simulated minutes. Repair varies by up to 25% around your selected time.'
                          : 'Approval unlocks after 15 real minutes. Repair steps use actual elapsed time.'}
                      </p>
                    </div>
                  </details>{' '}
                  <label className="flex gap-2 items-center my-4 text-teal-800">
                    <input
                      type="checkbox"
                      checked={ai}
                      onChange={(e) => enable(e.target.checked)}
                    />
                    Generate with Coordinator Agentic AI · paid calls
                  </label>
                  <div className="grid sm:grid-cols-2 xl:grid-cols-1 gap-1.5">
                    {state.cases.map((name, k) => (
                      <button
                        disabled={busy}
                        className="case"
                        key={name}
                        onClick={() =>
                          act('/twin', {
                            kind: k,
                            gemini: ai,
                            clock,
                            hours,
                            start:
                              clock === 'accelerated' ? start || null : null,
                          })
                        }
                      >
                        <span className="text-xs text-teal-700 tabular-nums">
                          {String(k + 1).padStart(2, '0')}
                        </span>
                        {name}
                        <ArrowRight className="ml-auto" size={14} />
                      </button>
                    ))}
                  </div>
                </section>
              )}
              <button className="chip w-full" onClick={() => view('Reports')}>
                15-day efficiency · {state.efficiency}% →
              </button>
              <Link
                className="block panel text-teal-700 font-semibold"
                to="/gov/agents"
              >
                Agentic AI activity →
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
