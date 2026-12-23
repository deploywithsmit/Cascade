import { useState, useEffect } from 'react'
import { trafficReadings } from '@/services/trafficReadings'
import { Input, Select } from '@/components/ui/FormControls'
import { Button } from '@/components/ui/Button'
import { useCascade } from '@/context/useCascade'

export function PlanForm({ cluster, onComplete }) {
  const { generatePlan, geminiConfigured } = useCascade()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const trafficOnly = cluster.category.toLowerCase() === 'traffic'
  const [lookup, setLookup] = useState(0)
  const [readings, setReadings] = useState(null)
  useEffect(() => {
    if (!open) return
    let active = true
    const fail = () => {
      if (active) setReadings({ current: '', offpeak: '', failed: true })
      active = false
    }
    const timer = setTimeout(fail, 20000)
    trafficReadings(cluster).then(values => {
      if (active) setReadings(values)
    }).catch(fail).finally(() => clearTimeout(timer))
    return () => { active = false; clearTimeout(timer) }
  }, [open, cluster, lookup])
  function edit(e) {
    setReadings({ ...readings, [e.target.name]: e.target.value, manual: true })
  }
  if (!open)
    return (
      <Button disabled={cluster.riskStatus === 'Resolved'} onClick={() => setOpen(true)}>
        Plan response
      </Button>
    )
  async function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await generatePlan({
        cluster_id: cluster.number,
        traffic_support: fields.has('traffic_support'),
        traffic: {
          congestion_pct: Number(fields.get('current')),
          off_peak_pct: Number(fields.get('offpeak')),
        },
        water: trafficOnly ? { leak: 'none', affected_households: 0 }
          : { leak: fields.get('leak'), affected_households: Number(fields.get('homes')) },
      })
      onComplete()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="space-y-3 text-sm">
      <p role="status">
        {!readings ? 'Checking Google Maps traffic…' : readings.manual ? 'Manual traffic readings' :
          readings.failed ? 'Traffic unavailable. Enter readings manually or check Geocoding API and Routes API access.' :
          <>Google Maps · Sample route west to east through {readings.area}. Estimated extra travel time versus historical duration, capped at 100%. Off-peak uses the next 2 am IST.</>}
      </p>
      {readings && <button type="button" disabled={busy} className="text-teal-800 underline"
        onClick={() => { setReadings(null); setLookup(n => n + 1) }}>Refresh traffic</button>}
      <p>Planning uses paid Cascade Agentic AI calls.</p>
      <div className="grid grid-cols-2 gap-3">
        <label>
          Congestion now (%)
          <Input required type="number" name="current" min="0" max="100" disabled={!readings || busy} value={readings?.current ?? ''} onChange={edit} />
        </label>
        <label>
          Off-peak (%)
          <Input required type="number" name="offpeak" min="0" max="100" disabled={!readings || busy} value={readings?.offpeak ?? ''} onChange={edit} />
        </label>
        {!trafficOnly && <>
        <label>
          Water leak
          <Select name="leak" required defaultValue="">
            <option value="">Choose severity</option>
            <option value="none">None</option>
            <option value="minor">Minor</option>
            <option value="major">Major</option>
          </Select>
        </label>
        <label>
          Affected households
          <Input required type="number" name="homes" min="0" max="10000000" />
        </label>
        </>}
      </div>
      {trafficOnly && <p>Traffic and civic response only. Report any water leak separately.</p>}
      {cluster.category.toLowerCase() === 'water' && (
        <label className="flex items-center gap-2">
          <input type="checkbox" name="traffic_support" />
          This water issue also needs traffic management
        </label>
      )}
      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}
      {geminiConfigured === false && <p>Set GEMINI_API_KEY on the planning service to enable plans.</p>}
      <Button type="submit" disabled={!readings || busy || geminiConfigured === false}>
        {busy ? 'Coordinating…' : 'Generate with Coordinator Agentic AI'}
      </Button>
    </form>
  )
}
