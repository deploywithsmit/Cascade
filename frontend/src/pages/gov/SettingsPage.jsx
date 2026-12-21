import { useState } from 'react'
import { CheckCircle2, RotateCcw, Server, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/FormControls'
import { useCascade } from '@/context/useCascade'

export function SettingsPage() {
  const {
    backendMode,
    setBackendMode,
    apiEndpoint,
    setApiEndpoint,
    rateLimitThreshold,
    setRateLimitThreshold,
    sessionSubmissionCount,
    setSessionSubmissionCount,
    resetDemoData,
  } = useCascade()

  const [savedNotice, setSavedNotice] = useState('')

  const handleSave = (e) => {
    e.preventDefault()
    setSavedNotice('Settings updated for the active browser session.')
    setTimeout(() => setSavedNotice(''), 3000)
  }

  return (
    <div className="max-w-4xl space-y-6">
      <Card>
        <CardHeader className="border-b border-gray-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Server className="h-4 w-4 text-[#11796E]" />
                Backend &amp; FastAPI Integration Settings
              </CardTitle>
              <CardDescription>
                Configure how CASCADE connects to FastAPI &amp; Gemini services
              </CardDescription>
            </div>
            <Badge variant="teal">
              {backendMode === 'simulated' ? 'Simulated Demo Mode' : 'FastAPI Configured'}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-6">
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-gray-800 mb-1.5">
                  Data Source Mode
                </label>
                <Select value={backendMode} onChange={(e) => setBackendMode(e.target.value)}>
                  <option value="simulated">Simulated Local Demo Data (Default)</option>
                  <option value="fastapi">External FastAPI + Gemini API</option>
                </Select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-800 mb-1.5">
                  FastAPI Base Endpoint
                </label>
                <Input
                  value={apiEndpoint}
                  onChange={(e) => setApiEndpoint(e.target.value)}
                  placeholder="http://localhost:8000/api/v1"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-gray-800 mb-1.5">
                  Public Citizen Rate-Limit Threshold
                </label>
                <Select
                  value={String(rateLimitThreshold)}
                  onChange={(e) => setRateLimitThreshold(Number(e.target.value))}
                >
                  <option value="2">2 submissions / session</option>
                  <option value="3">3 submissions / session (Default)</option>
                  <option value="5">5 submissions / session</option>
                  <option value="10">10 submissions / session</option>
                </Select>
                <p className="mt-1 text-xs text-gray-500">
                  Current session count: {sessionSubmissionCount}. Exceeding triggers Screen 4
                  Rate-Limit state.
                </p>
              </div>
            </div>

            {savedNotice && (
              <div className="flex items-center gap-2 rounded-lg border border-[#11796E]/25 bg-[#E8F5F2] px-3.5 py-2.5 text-xs font-medium text-[#0D5F56]">
                <CheckCircle2 className="h-4 w-4 text-[#11796E]" />
                <span>{savedNotice}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button type="submit">Save Configuration</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSessionSubmissionCount(0)}
              >
                Reset Citizen Rate-Limit Counter
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b border-gray-100">
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#11796E]" />
            Demonstration State Controls
          </CardTitle>
          <CardDescription>
            Restore original complaints, clusters, agent logs, and unapproved AI recommendations
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-gray-600">
            Resetting clears any test complaints submitted or AI recommendations approved during this
            demonstration session.
          </p>
          <Button
            type="button"
            variant="dangerOutline"
            onClick={() => {
              resetDemoData()
              setSavedNotice('All demonstration datasets restored to initial baseline.')
            }}
            className="shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
            Reset Demo Dataset
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
