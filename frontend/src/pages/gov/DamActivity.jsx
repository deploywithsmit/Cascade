import { stamp } from './incidentTime'
import { ClipboardCheck, Mail, ChartNoAxesCombined, CircleCheck, CircleAlert, Clock3 } from 'lucide-react'

const titles = {
  'Review 15-day water plan': '15-day plan ready for officer review',
  'Validated report': 'Dam readings checked',
  'Projection and decision': 'Forecast and plan analysis',
  'Reservoir status report requested': 'Dam report requested',
  'SMTP accepted': 'Mail server accepted the email',
  'SMTP submission started': 'Sending email',
  'Delivery failed': 'Email could not be sent',
  'Manual report request': 'Officer requested a report',
  approve: 'Plan approved',
  reject: 'Plan rejected',
  modify: 'Changes requested',
}

function describe(event, data) {
  if (event === 'Validated report')
    return [data.storage != null && data.storage + ' MCM stored', data.level_m != null && 'Water level: ' + data.level_m + ' m'].filter(Boolean).join(' · ')
  if (event === 'Projection and decision')
    return data.exception || (data.plan?.rows ? data.plan.rows.length + ' days assessed for supply, demand and reserve levels.' : 'See the calculation record for details.')
  if (event === 'Review 15-day water plan')
    return 'Check the proposed water supply, reserve levels and shortage risks before deciding.'
  if (event === 'Manual report request') return data.resend ? 'Used the existing report link and deadline.' : 'Started a new reporting cycle.'
  if (event === 'Reservoir status report requested' && data.status === 'Simulated')
    return 'A training report was requested. No official email was sent for this step.'
  return data.note || data.progress || data.subject || (typeof data.message === 'string' ? data.message : '')
}

function Activity({ entry, demo }) {
  const { event, actor, at, body } = entry
  const data = JSON.parse(body) ?? {}
  const status = data.status
  const warning = /failed|overdue|missing|unavailable|reject|pause/i.test(event + ' ' + status)
  const Icon = warning ? CircleAlert : event === 'Projection and decision' ? ChartNoAxesCombined
    : status || data.subject ? Mail : event === 'Validated report' ? ClipboardCheck : CircleCheck
  const summary = describe(event, data)
  const sender = demo && actor === 'Water Department' ? 'Simulated department' : actor
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      <span className={'relative grid size-9 shrink-0 place-items-center rounded-full ring-4 ring-white ' + (warning ? 'bg-amber-100 text-amber-900' : 'bg-teal-50 text-teal-800')}>
        <Icon size={18} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 border-b border-slate-100 pb-3 [overflow-wrap:anywhere]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <strong className="text-sm text-slate-900">{titles[event] || event}</strong>
          {status && <span className={'rounded-full px-2 py-0.5 text-xs font-medium ' + (warning ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700')}>{status}</span>}
        </div>
        <div className="mt-1 text-xs text-slate-600">{sender} · {stamp(at)} IST</div>
        {summary && <div className="mt-2 text-sm leading-5 text-slate-700">{summary}</div>}
        {data.to && data.to !== 'Local demo' && <div className="mt-1 text-xs text-slate-600">To: {data.to}</div>}
        {body && body !== 'null' && <details className="mt-1 text-xs">
          <summary>Technical details</summary>
          <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{JSON.stringify(data, null, 2)}</pre>
        </details>}
      </div>
    </li>
  )
}

export function DamActivity({ cycle }) {
  return (
    <details className="rounded-xl border border-slate-200 bg-white p-4">
      <summary><Clock3 className="mx-1 inline" size={17} aria-hidden="true" /> Audit log · {cycle.audit.length} events</summary>
      <div className="mb-5 text-xs text-slate-600">{cycle.dam} · {cycle.demo ? 'Training' : 'Department'} · Newest first</div>
      <ol className="relative before:absolute before:bottom-6 before:left-[17px] before:top-3 before:w-px before:bg-teal-200">
        {cycle.audit.map((entry, index) => <Activity key={cycle.audit.length-index} entry={entry} demo={cycle.demo} />)}
      </ol>
    </details>
  )
}
