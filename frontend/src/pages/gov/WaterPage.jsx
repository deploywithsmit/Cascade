import { agentName } from '@/utils/agentNames'
import { DamAutomation } from './DamAutomation'
import { PipeInputs, PipelineResults } from './Pipeline'
import { ReservoirInputs, ReservoirResults } from './Reservoir'
import { useEffect, useState } from 'react'
import { apiClient as api, API_CONFIG } from '@/services/api'
import { Button } from '@/components/ui/Button'
const card = 'water-sheet space-y-3'
const num = (v) => Number(v).toFixed(2)
function Evidence({ title, value }) {
  return (
    <details className="py-2 border-t border-gray-100">
      <summary className="cursor-pointer text-[#11796E] font-medium">
        {title}
      </summary>
      <pre className="overflow-auto text-xs max-h-80 p-3 bg-gray-50">
        {JSON.stringify(value, null, 2)}
      </pre>
    </details>
  )
}
function Findings({ data: d, mode }) {
  const b = d.jalsankalp,
    p = d.aquapulse,
    c = d.simulate_response
  return (
    <>
      {p && mode !== 'dam' && <PipelineResults analysis={p} />}
      {b &&
        (mode === 'leak' ? (
          <details className={card}>
            <summary>JalSankalp AI · <span>Reservoir outlook</span></summary>
            <ReservoirResults balance={b} />
          </details>
        ) : (
          <ReservoirResults balance={b} />
        ))}
      {p && mode === 'dam' && (
        <details className={card}>
          <summary>AquaPulse · Pipeline assessment · {p.next}</summary>
          <PipelineResults analysis={p} />
        </details>
      )}
      <section className={card}>
        <h2 className="font-bold">
          Officer review · {c?.recommendation || 'Awaiting evidence'}
        </h2>
        <p>
          This assessment uses delayed monsoon conditions and pipeline evidence.
          Switching the chart only compares scenarios.
        </p>
        <p>{c?.reasons.join(' · ')}</p>
        <ol className="list-decimal pl-5 space-y-2">
          {c?.actions?.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ol>
        <details>
          <summary>Supply, access and technical evidence</summary>
          {d.distribution?.zones.map((z) => (
            <p key={z.zone}>
              {z.zone} · {z.daily_m3} m³ demand · {z.stored_m3} m³ stored ·{' '}
              {z.trips.length} tanker trips · {z.unserved_m3} m³ remaining
            </p>
          ))}
          {d.reuse && (
            <p>
              Potential industrial substitution · {num(d.reuse.industrial_mcm)}{' '}
              MCM monthly · {d.reuse.groundwater}
            </p>
          )}
          {d.traffic?.roads.length > 0 && (
            <p>
              {d.traffic.roads.join(', ')} · Diversion{' '}
              {d.traffic.diversion || 'unavailable'} · Estimated delay now / off
              peak {d.traffic.delay_minutes.map(num).join(' / ')} min
            </p>
          )}
          {c?.options.map((o) => (
            <p key={o.window}>
              {o.window} · {num(o.loss_m3)} m³ additional loss ·{' '}
              {o.feasible ? 'Feasible for review' : 'Blocked'}
            </p>
          ))}
          {[
            'distribution',
            'reuse',
            'traffic',
            'correlate',
            'simulate_response',
          ].map(
            (k) =>
              d[k] && (
                <Evidence key={k} title={k.replaceAll('_', ' ')} value={d[k]} />
              ),
          )}
        </details>
      </section>
    </>
  )
}
export function WaterPage() {
  const [text, setText] = useState(''),
    [result, setResult] = useState(null),
    [history, setHistory] = useState({ runs: [], incidents: [] }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [event, setEvent] = useState(null)
  const [automated, show] = useState(() =>
    new URLSearchParams(window.location.search).has('cycle'),
  )
  const [sample, selectSample] = useState(null)
  const [checkedAt, setCheckedAt] = useState(Date.now)
  const refresh = () =>
    api
      .get('/api/water')
      .then((data) => {
        setHistory(data)
        setCheckedAt(Date.now())
      })
      .catch((e) => setError(e.message))
  useEffect(() => {
    if (API_CONFIG.useMockFallback) return
    refresh()
    const id = setInterval(refresh, 5000)
    return () => clearInterval(id)
  }, [])
  async function perform(fn) {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      const problem = e.response?.data?.detail?.[0]
      setError(
        e instanceof SyntaxError
          ? 'Invalid JSON. Check brackets and commas or reload a sample.'
          : problem?.loc
            ? [problem.loc.slice(1).join(' '), problem.msg]
                .filter(Boolean)
                .join(' · ')
            : e.message,
      )
    } finally {
      await refresh()
      setBusy(false)
    }
  }
  let inputs
  try {
    inputs = JSON.parse(text)
    if (
      typeof inputs?.unit !== 'string' ||
      !Array.isArray(inputs.inflow) ||
      !Array.isArray(inputs.segments) ||
      !inputs.segments.length ||
      !inputs.segments.every(
        (s) => s && typeof s === 'object' && typeof s.sensor === 'string',
      )
    )
      inputs = null
  } catch {
    inputs = null
  }
  function change(t) {
    setError('')
    setText(t)
    setResult(null)
    setEvent(crypto.randomUUID())
  }
  if (API_CONFIG.useMockFallback)
    return <p>Select FastAPI in Settings to use water planning.</p>
  return (
    <div className="water-workspace space-y-4 text-sm text-slate-700">
      <nav className="flex gap-2 flex-wrap" aria-label="Water planning mode">
        <Button
          variant={!automated ? 'default' : 'outline'}
          aria-pressed={!automated}
          onClick={() => show(false)}
        >
          Scenario calculator
        </Button>
        <Button
          variant={automated ? 'default' : 'outline'}
          aria-pressed={automated}
          onClick={() => show(true)}
        >
          15-day dam operations
        </Button>
      </nav>
      {automated ? (
        <DamAutomation />
      ) : (
        <>
          <div className="studio-split">
            <div className="space-y-4 min-w-0">
              <section className={card}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h2>Check supply and pipeline leaks</h2>
                  <span className="bg-amber-50 text-amber-950 border border-amber-200 px-2 py-1 text-xs font-semibold">
                    Simulation only
                  </span>
                </div>
                <p>
                  <strong>JalSankalp AI</strong> forecasts reservoir supply.{' '}
                  <strong>AquaPulse</strong> checks pressure and flow for possible
                  leaks. Choose Combined emergency to see how a leak affects supply.
                </p>
                <p className="border-l-4 border-slate-300 pl-3 text-xs">
                  No live dam readings or control connections. For safety
                  decisions follow verified instructions from the responsible
                  authorities.
                </p>
                <div className="flex gap-2 flex-wrap">
                  {['dam', 'leak', 'combined'].map((k, i) => (
                    <Button
                      variant={sample === k ? 'default' : 'outline'}
                      aria-pressed={sample === k}
                      disabled={busy}
                      key={k}
                      onClick={() =>
                        perform(async () => {
                          const x = await api.get('/api/water/demo/' + k)
                          selectSample(k)
                          change(JSON.stringify(x, null, 2))
                          setResult(await api.post('/api/water/preview', x))
                        })
                      }
                    >
                      {
                        ['JalSankalp AI · Dam shortage', 'AquaPulse · Pipeline leak', 'Combined emergency'][
                          i
                        ]
                      }
                    </Button>
                  ))}
                </div>
                {text && (
                  <>
                    {inputs && sample !== 'dam' && (
                      <PipeInputs
                        key={sample}
                        inputs={inputs}
                        change={change}
                        busy={busy}
                      />
                    )}
                    {inputs &&
                      (sample === 'leak' ? (
                        <details>
                          <summary>Reservoir inputs</summary>
                          <ReservoirInputs
                            inputs={inputs}
                            busy={busy}
                            change={change}
                          />
                        </details>
                      ) : (
                        <ReservoirInputs
                          inputs={inputs}
                          busy={busy}
                          change={change}
                        />
                      ))}
                    {inputs && sample === 'dam' && (
                      <details>
                        <summary>Pipeline readings</summary>
                        <PipeInputs
                          inputs={inputs}
                          change={change}
                          busy={busy}
                        />
                      </details>
                    )}
                    <details>
                      <summary>Advanced scenario JSON</summary>
                      <label className="block">
                        Edit readings, policy and constraints. Reloading a
                        sample replaces edits.
                        <textarea
                          className="block w-full h-48 border rounded-lg p-3 font-mono text-xs"
                          value={text}
                          disabled={busy}
                          onChange={(e) => change(e.target.value)}
                        />
                      </label>
                    </details>
                    {!result && !busy && (
                      <p role="status">
                        Inputs changed. Recalculate to update the forecast.
                      </p>
                    )}
                    <div className="flex flex-wrap gap-3">
                      <Button
                        disabled={busy}
                        onClick={() =>
                          perform(async () =>
                            setResult(
                              await api.post(
                                '/api/water/preview',
                                JSON.parse(text),
                              ),
                            ),
                          )
                        }
                      >
                        Recalculate
                      </Button>
                      <Button
                        variant="outline"
                        disabled={
                          busy ||
                          !result ||
                          !!result.jalsankalp?.warning ||
                          checkedAt - Date.parse(inputs?.observed_at) > 3600000
                        }
                        onClick={() =>
                          perform(async () => {
                            try {
                              const task = await api.post(
                                '/api/water/investigate/' + event,
                                JSON.parse(text),
                                { timeout: 1200000 },
                              )
                              if (task.error) setError(task.error)
                              setEvent(crypto.randomUUID())
                            } catch (e) {
                              if (e.response) setEvent(crypto.randomUUID())
                              throw e
                            }
                          })
                        }
                      >
                        Investigate with Water Agentic AI · paid
                      </Button>
                    </div>
                  </>
                )}
                {busy && <p role="status">Processing the scenario…</p>}
                {result && !busy && (
                  <p role="status" className="text-teal-800">
                    Preview ready below. Only a Water Agentic AI investigation creates a
                    saved review.
                  </p>
                )}
                {result &&
                  checkedAt - Date.parse(inputs?.observed_at) > 3600000 && (
                    <p role="alert">
                      Sample is over one hour old. Reload it before
                      investigating.
                    </p>
                  )}
                {error && (
                  <p role="alert" className="text-red-700">
                    {error}
                  </p>
                )}
              </section>
              {result && (
                <>
                  <h2 className="font-bold">
                    Calculation preview · Simulation only
                  </h2>
                  <Findings data={result} mode={sample} />
                </>
              )}
            </div>
            <section className={card + ' studio-review'}>
              <h2 className="font-bold">Water Agentic AI and officer review</h2>
              {!history.runs.length && (
                <p>
                  No saved investigations yet. Use a sample for a free
                  calculation preview.
                </p>
              )}
              <Evidence title="Incident register" value={history.incidents} />
              {history.runs.map((r) => (
                <article key={r.task_id} className="border-t py-3 space-y-3">
                  <strong>
                    {r.started_at} UTC · {r.status} ·{' '}
                    {r.decision || 'Unreviewed'}
                  </strong>
                  <p>{r.error || r.messages.at(-1)?.result?.reason}</p>
                  {r.mail_status && <p role="status">Department email · {r.mail_status}</p>}
                  {r.status === 'completed' && !r.decision && r.allowed === 1 &&
                    <p>Approval emails a simulation notice to {r.evidence.traffic?.roads?.length ? 'Water and Traffic' : 'Water'}.</p>}
                  {checkedAt - Date.parse(r.payload.observed_at) > 3600000 && (
                    <p className="text-amber-800">
                      Historical readings · Refresh before approval
                    </p>
                  )}
                  <p>
                    {r.messages
                      .map((m) => agentName(m.source_agent) + ' (' + m.status + ')')
                      .join(' → ')}
                  </p>
                  <details>
                    <summary className="cursor-pointer">
                      Inspect investigation and evidence
                    </summary>
                    <Evidence
                      title="Inputs and observation time"
                      value={r.payload}
                    />
                    <Findings data={r.evidence} />
                    <Evidence
                      title="Tool calls and handoffs"
                      value={r.messages}
                    />
                  </details>
                  {r.status === 'completed' && !r.decision && (
                    <div className="flex gap-2">
                      {['approve', 'reject'].map((decision) => (
                        <Button
                          variant="outline"
                          key={decision}
                          disabled={
                            busy ||
                            ((!r.allowed ||
                              checkedAt - Date.parse(r.payload.observed_at) >
                                3600000) &&
                              decision === 'approve')
                          }
                          onClick={() =>
                            perform(async () => {
                              const note = window.prompt(
                                'Review note for this simulation',
                              )
                              if (note !== null)
                                await api.post(
                                  '/api/tasks/' + r.task_id + '/decision',
                                  { decision, note },
                                )
                            })
                          }
                        >
                          {decision} recommendation
                        </Button>
                      ))}
                    </div>
                  )}
                  {r.decision && (
                    <p>
                      {r.officer_session || 'Officer'} · {r.decided_at} UTC ·{' '}
                      {r.note}
                    </p>
                  )}
                </article>
              ))}
            </section>
          </div>
        </>
      )}
    </div>
  )
}
