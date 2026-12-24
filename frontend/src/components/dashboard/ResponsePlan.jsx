import SavingsBasis from '../../components/SavingsBasis'
import { agentName, planLabel } from '@/utils/agentNames'
import {
  Check,
  Droplets,
  Route,
  MessagesSquare,
  ShieldCheck,
  Sparkles,
  ClipboardList,
} from 'lucide-react'
import { stamp } from '@/pages/gov/incidentTime'

const teams = {
  water: ['Water', Droplets, 'bg-blue-50 text-blue-800'],
  traffic: ['Traffic', Route, 'bg-amber-50 text-amber-900'],
  'civic-complaints': [
    'Citizen support',
    MessagesSquare,
    'bg-violet-50 text-violet-800',
  ],
  coordinator: ['Coordinator', ShieldCheck, 'bg-teal-50 text-teal-900'],
}
const rupees = (value) => '₹' + Math.round(value).toLocaleString('en-IN')

export function ResponsePlan({ incident: i }) {
  const d = i.details,
    history = d.history || [],
    count = history.length
  const ai = i.agent.startsWith('Gemini response')
  const Icon = ai ? Sparkles : ClipboardList
  const minutes = Math.round(d.pick.hours * 60)
  const active = i.phase === 'Executing'
  return (
    <div className="my-3 text-[13px] leading-relaxed [overflow-wrap:anywhere]">
      {d.plan ? (
        <>
          <div className="rounded-xl studio-band p-4 text-white">
            <div className="flex items-center gap-2 font-semibold text-teal-100">
              <Icon size={16} />
              {ai ? 'Coordinator Agentic AI response plan' : 'Rule-based response plan'}
            </div>
            <div className="mt-2 text-base font-semibold leading-snug">
              {i.phase === 'Review'
                ? 'First step'
                : active
                  ? 'Next step'
                  : count === d.plan.length
                    ? 'Final step'
                    : 'First step'}{' '}
              ·{' '}
              {
                d.plan[active ? count : count === d.plan.length ? count - 1 : 0]
                  ?.label
              }
            </div>
            <div className="mt-2">{d.action}</div>
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/25 pt-2">
              <div>
                <div className="text-xs text-teal-100">Repair estimate</div>
                <b className="text-sm">
                  {Math.floor(minutes / 60)} h {minutes % 60} min
                </b>
              </div>
              <div>
                <div className="text-xs text-teal-100">Est. savings</div>
                <b className="text-sm">{rupees(d.savings)}</b>
                <SavingsBasis data={d} />
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <b>Action sequence</b>
            <span className="text-xs text-slate-600">
              {i.phase === 'Review'
                ? d.plan.length + ' proposed steps'
                : count + ' of ' + d.plan.length + ' complete'}
            </span>
          </div>
          <ol className="mt-2 space-y-2">
            {d.plan.map((step, n) => {
              const [name, TeamIcon, tint] = teams[step.agent] || [
                step.agent,
                ClipboardList,
                'bg-slate-50 text-slate-800',
              ]
              const record = history[n],
                next = active && n === count
              return (
                <li
                  key={step.kind}
                  className={
                    'rounded-xl border p-3 ' +
                    (next
                      ? 'border-teal-500 bg-teal-50'
                      : 'border-slate-200 bg-white')
                  }
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={
                        'grid size-6 place-items-center rounded-full text-xs font-bold ' +
                        (record
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-100 text-slate-700')
                      }
                    >
                      {record ? (
                        <Check size={15} aria-label="Completed" />
                      ) : (
                        n + 1
                      )}
                    </span>
                    <span
                      className={
                        'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold ' +
                        tint
                      }
                    >
                      <TeamIcon size={14} />
                      {agentName(step.agent) || name}
                    </span>
                    {next && <b className="text-xs text-teal-800">Up next</b>}
                  </div>
                  <div className="mt-2 font-semibold text-sm text-slate-900">
                    {step.label}
                  </div>
                  {step.reason && (
                    <div className="mt-1 text-slate-600">{step.reason}</div>
                  )}
                  {record && (
                    <details className="mt-2 text-xs">
                      <summary className="cursor-pointer font-medium text-teal-800">
                        Readings · {stamp(record.scenarioTime || record.time)}{' '}
                        IST
                      </summary>
                      {Object.entries(record.metrics).map(([key, value]) => (
                        <div className="flex justify-between" key={key}>
                          <span>{key}</span>
                          <b>{value}</b>
                        </div>
                      ))}
                      <div>Remaining risk · {rupees(record.risk)}</div>
                    </details>
                  )}
                </li>
              )
            })}
          </ol>
          <div className="my-3 text-xs text-slate-600">
            <b>{d.pick.window}</b> ·{' '}
            {d.options[1]?.eligible
              ? 'Lowest eligible cost including disruption.'
              : 'Waiting would exceed the repair target.'}
          </div>
        </>
      ) : (
        <div className="rounded-xl bg-teal-50 p-3" role="status">
          {planLabel(d.action || i.agent)}
          {d.pick && d.action && (
            <div>
              {d.pick.window} · {d.pick.hours} h estimated recovery
            </div>
          )}
        </div>
      )}
      {!!i.traces.length && (
        <details className="my-3 text-xs text-slate-600">
          <summary className="cursor-pointer font-semibold text-teal-800">
            Agentic AI activity · {i.traces.length} tool calls
          </summary>
          {i.traces.map((t, n) => (
            <div className="mt-2" key={n}>
              <b>{agentName(t.agent)}</b> ·{' '}
              {t.name.replaceAll('_', ' ')}
              <div>{stamp(t.created_at.replace(' ', 'T') + 'Z')} IST</div>
            </div>
          ))}
        </details>
      )}
    </div>
  )
}
