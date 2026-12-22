import { useState } from 'react'
import { Input, Select } from '@/components/ui/FormControls'
import { Button } from '@/components/ui/Button'
import { useCascade } from '@/context/useCascade'

export function PlanForm({ cluster, onComplete }) {
  const { generatePlan, geminiConfigured } = useCascade()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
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
        traffic: {
          congestion_pct: Number(fields.get('current')),
          off_peak_pct: Number(fields.get('offpeak')),
        },
        water: { leak: fields.get('leak'), affected_households: Number(fields.get('homes')) },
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
      <p>Enter current readings for {cluster.location}. Planning uses paid Cascade Agentic AI calls.</p>
      <div className="grid grid-cols-2 gap-3">
        <label>
          Congestion now (%)
          <Input required type="number" name="current" min="0" max="100" />
        </label>
        <label>
          Off-peak (%)
          <Input required type="number" name="offpeak" min="0" max="100" />
        </label>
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
      </div>
      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}
      {geminiConfigured === false && <p>Set GEMINI_API_KEY on the planning service to enable plans.</p>}
      <Button type="submit" disabled={busy || geminiConfigured === false}>
        {busy ? 'Coordinating…' : 'Generate with Coordinator Agentic AI'}
      </Button>
    </form>
  )
}
