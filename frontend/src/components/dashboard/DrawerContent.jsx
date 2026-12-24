import SavingsBasis from '../../components/SavingsBasis'
import { planLabel } from '@/utils/agentNames'
import { ResponsePlan } from '@/components/dashboard/ResponsePlan'
import { ScenarioClock } from '@/pages/gov/ScenarioClock'
import { useEffect, useState } from 'react'
import { apiClient } from '@/services/api'
import { useCascade } from '@/context/useCascade'

const instant = (t) =>
  new Date(
    typeof t === 'number'
      ? t * 1000
      : t.includes('T')
        ? t
        : t.replace(' ', 'T') + 'Z',
  )
const stamp = (t) =>
  instant(t).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
const day = (t) =>
  instant(t).toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' })
const states = {
  Planning: 'Planning',
  Review: 'Awaiting approval',
  Executing: 'Approved · in progress',
  Resolved: 'Resolved',
  Reset: 'Reset',
  Failed: 'Failed',
}
const field =
  'min-w-0 w-full rounded-lg border border-gray-200 bg-white p-2 text-xs'
function useHistory(path) {
  const [data, set] = useState(null),
    [error, fail] = useState('')
  useEffect(() => {
    let active = true,
      timer
    async function load() {
      try {
        const value = await apiClient.get(path)
        if (active) {
          set({ path, value })
          fail('')
        }
      } catch {
        if (active) fail('Unable to refresh incident history. Retrying…')
      }
      if (active) timer = setTimeout(load, 5000)
    }
    load()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [path])
  return [data?.path === path ? data.value : null, error]
}
function Section({ title, children }) {
  return (
    <details className="border-t border-gray-200 py-3">
      <summary className="cursor-pointer font-semibold text-teal-800">
        {title}
      </summary>
      <div className="mt-2 space-y-2">{children}</div>
    </details>
  )
}
function Record({ id }) {
  const [i, error] = useHistory('/api/incident-history/' + id)
  if (!i) return <p>{error || 'Loading incident…'}</p>
  const d = i.details,
    history = d.history || [],
    events = []
  function add(time, text) {
    if (time) events.push({ time, text })
  }
  add(i.created, 'Incident triggered · ' + i.actor)
  for (const e of i.events) {
    const title =
      e.phase === 'Executing'
        ? 'Plan approved'
        : e.phase === 'Reset'
          ? 'Archived / reset'
          : states[e.phase]
    add(e.at, title + (e.actor ? ' · ' + e.actor : ''))
  }
  if (!i.events.some((e) => e.phase === 'Executing'))
    add(i.jobs[0]?.approved, 'Plan approved')
  for (const job of i.jobs) {
    for (const [key, label] of Object.entries({
      sent: d.dispatch === 'smtp' ? 'Email submitted' : 'Demo notice delivered',
      accepted: 'Task accepted',
      started: 'Work started',
      completed: 'Work completed',
    }))
      add(job[key], job.department + ' · ' + label)
  }
  for (const m of i.mail)
    if (m.report) add(m.time, m.department + ' · Demo report received')
  history.forEach((step, n) => add(step.time, n + 1 + '. ' + d.plan[n].label))
  events.sort((a, b) => instant(a.time) - instant(b.time))
  const output = d.current || d.after || {}
  const forecast = !d.check && !history.length && d.after
  return (
    <div className="text-xs leading-relaxed text-slate-700 break-words px-3 pb-2">
      {error && <p role="alert">{error}</p>}
      <p className="text-gray-500 select-all">{id}</p>
      <p className="my-2 font-medium">{planLabel(i.agent)}</p>
      <p>{d.cause}</p>
      {d.check && <p className="my-2 font-medium">{d.check}</p>}
      {!i.events.length && (
        <p className="my-2 rounded bg-amber-50 p-2">
          Older record · only saved milestones are available.
        </p>
      )}
      <Section title="Timeline · IST">
        <ScenarioClock details={d} />
        <strong>Actual activity log</strong>
        {events.map(({ time, text }, n) => (
          <div key={n} className="border-l-2 border-teal-300 pl-2">
            <div className="tabular-nums text-gray-500">{stamp(time)}</div>
            {text}
          </div>
        ))}
      </Section>
      <Section title="Response plan">
        <ResponsePlan incident={i} />
      </Section>
      <Section title="Department notices and reports">
        <p>
          {{
            auto: 'Automatic demo',
            manual: 'Manual demo',
            smtp: 'External email',
          }[d.dispatch] || 'No department workflow recorded.'}
        </p>
        {i.jobs.map((j) => (
          <div key={j.department}>
            <b>{j.department}</b>
            <p>
              {j.error ||
                j.summary ||
                (j.completed
                  ? 'Work completed'
                  : j.started
                    ? 'Work started'
                    : j.accepted
                      ? 'Accepted'
                      : j.sent
                        ? 'Notice submitted'
                        : 'No delivery recorded')}
            </p>
          </div>
        ))}
        {i.mail.map((m) => (
          <details key={m.department + m.report}>
            <summary className="cursor-pointer">
              {m.department} · {m.report ? 'Completion report' : 'Notice'} ·{' '}
              {stamp(m.time)}
            </summary>
            <p className="whitespace-pre-line">{m.body}</p>
          </details>
        ))}
      </Section>
      <Section title="Impact and readings">
        <table className="w-full text-right">
          <thead>
            <tr>
              <th className="text-left">Indicator</th>
              <th>Before</th>
              <th>{forecast ? 'Forecast' : d.check ? 'After' : 'Latest'}</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(d.before || {}).map(([key, v]) => (
              <tr key={key}>
                <td className="text-left">{key}</td>
                <td>{v}</td>
                <td>{(forecast || output)[key] ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>Estimated savings · ₹{d.savings?.toLocaleString('en-IN')}</p>
                <SavingsBasis data={d} />
        {d.diagnostics?.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Section>
    </div>
  )
}
function History() {
  const [rows, error] = useHistory('/api/incident-history')
  const [search, query] = useState(''),
    [type, choose] = useState(''),
    [status, filter] = useState(''),
    [date, pick] = useState(''),
    [open, toggle] = useState('')
  const matches = (rows || []).filter(
    (r) =>
      (!type || type === r.name) &&
      (!status || status === r.status) &&
      (!date || date === day(r.created)) &&
      [r.area, r.name, r.id, planLabel(r.agent)]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  return (
    <div className="p-3 text-sm">
      <div className="grid grid-cols-2 gap-2">
        <input
          className={field + ' col-span-2'}
          type="search"
          aria-label="Search incidents"
          placeholder="Search incident, locality or ID"
          value={search}
          onChange={(e) => query(e.target.value)}
        />
        <select
          className={field}
          aria-label="Incident type"
          value={type}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">All types</option>
          {[...new Set(rows?.map((r) => r.name))].sort().map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <select
          className={field}
          aria-label="Incident status"
          value={status}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All statuses</option>
          {Object.entries(states).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Incident date in Pune"
          className={field}
          value={date}
          onChange={(e) => pick(e.target.value)}
        />
        <button
          className="text-xs font-semibold text-teal-800"
          onClick={() => {
            query('')
            choose('')
            filter('')
            pick('')
          }}
        >
          Clear filters
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <p className="my-3 text-xs text-gray-500">
        {rows
          ? matches.length +
            ' of ' +
            rows.length +
            ' incidents · Newest first · IST'
          : 'Loading incidents…'}
      </p>
      {rows && !matches.length && (
        <p>
          {rows.length
            ? 'No matching incidents.'
            : 'No incidents recorded yet.'}
        </p>
      )}
      {matches.map((r) => (
        <article
          key={r.id}
          className="mb-2 rounded-xl border border-gray-200 bg-white"
        >
          <button
            className="w-full text-left p-3 hover:bg-teal-50 rounded-xl"
            aria-expanded={open === r.id}
            onClick={() => toggle(open === r.id ? '' : r.id)}
          >
            <span className="flex justify-between gap-1">
              <strong>{r.name}</strong>
              <span className="text-teal-800">{open === r.id ? '−' : '+'}</span>
            </span>
            <span className="block text-xs text-gray-500 my-1">
              {r.area} · {stamp(r.created)}
            </span>
            <span className="text-xs font-semibold text-teal-800">
              {states[r.status]}
              {r.phase === 'Reset' && r.status !== 'Reset' ? ' · Archived' : ''}
            </span>
          </button>
          {open === r.id && <Record id={r.id} />}
        </article>
      ))}
    </div>
  )
}
export function DrawerContent({ children }) {
  const { backendMode } = useCascade()
  const [history, show] = useState(true)
  if (backendMode !== 'fastapi') return children
  return (
    <>
      <div className="flex gap-1 p-2 bg-white border-b border-gray-100">
        {['Incident history', 'Recommendations'].map((label, n) => (
          <button
            key={label}
            aria-pressed={history === (n === 0)}
            onClick={() => show(n === 0)}
            className={
              'flex-1 py-2 rounded-lg text-xs font-semibold ' +
              (history === (n === 0)
                ? 'bg-teal-700 text-white'
                : 'text-slate-600')
            }
          >
            {label}
          </button>
        ))}
      </div>
      {history ? (
        <div className="min-h-0 overflow-y-auto">
          <History />
        </div>
      ) : (
        children
      )}
    </>
  )
}
