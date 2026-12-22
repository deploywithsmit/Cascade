import { useState } from 'react'
import { CheckCircle2, RotateCcw, Server, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/FormControls'
import { useCascade } from '@/context/useCascade'

export function SettingsPage() {
  const {
    backendMode: currentMode,
    apiEndpoint: currentEndpoint,
    rateLimitThreshold,
    setRateLimitThreshold,
    sessionSubmissionCount,
    setSessionSubmissionCount,
    resetDemoData,
  } = useCascade()

  const [backendMode,setBackendMode] = useState(currentMode)
  const [apiEndpoint,setApiEndpoint] = useState(currentEndpoint)
  const [savedNotice, setSavedNotice] = useState('')

  const handleSave = async (e) => {
    e.preventDefault()
    let endpoint
    try {
      const url = new URL(apiEndpoint)
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error()
      endpoint = url.href.replace(/\/+$/, '')
    } catch {
      setSavedNotice('Enter the gateway URL including http:// or https://.')
      return
    }
    if (backendMode === 'fastapi' && endpoint !== currentEndpoint) {
      try {
        const responses = await Promise.all(['/api/health', '/civic/health'].map(async path => {
          const response = await fetch(endpoint + path, {signal:AbortSignal.timeout(5000)})
          return response.ok && (await response.json()).status === 'ok'
        }))
        if (!responses.every(Boolean)) throw new Error()
      } catch {
        setSavedNotice('Both services must be reachable at that gateway. Settings unchanged.')
        return
      }
    }
    localStorage.setItem('cascade_mode', backendMode)
    localStorage.setItem('cascade_endpoint', endpoint)
    if (backendMode !== currentMode || endpoint !== currentEndpoint) {
      sessionStorage.removeItem('cascade_live_token')
      sessionStorage.removeItem('cascade_gov_auth')
      window.location.assign('/gov/access')
      return
    }
    setSavedNotice('Settings saved for this browser.')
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
                Configure how CASCADE connects to FastAPI &amp; Cascade Agentic AI services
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
                  <option value="simulated">Simulated Local Demo Data</option>
                  <option value="fastapi">Live FastAPI + Cascade Agentic AI (Default)</option>
                </Select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-800 mb-1.5">
                  Gateway URL (serves /api and /civic)
                </label>
                <Input
                  value={apiEndpoint}
                  onChange={(e) => setApiEndpoint(e.target.value)}
                  disabled={backendMode === "simulated"} placeholder="http://127.0.0.1:5173"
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
                  disabled={currentMode === 'fastapi'}
                  value={String(rateLimitThreshold)}
                  onChange={(e) => setRateLimitThreshold(Number(e.target.value))}
                >
                  <option value="2">2 submissions / session</option>
                  <option value="3">3 submissions / session (Default)</option>
                  <option value="5">{currentMode === 'fastapi' ? '5 submissions / rolling hour' : '5 submissions / session'}</option>
                  <option value="10">10 submissions / session</option>
                </Select>
                <p className="mt-1 text-xs text-gray-500">
                  Session submissions: {sessionSubmissionCount}. {currentMode === 'fastapi' && 'The server enforces the rolling limit.'}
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
                disabled={currentMode === 'fastapi'} onClick={() => setSessionSubmissionCount(0)}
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
            Restore original complaints, clusters, Agentic AI logs, and unapproved AI recommendations
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-gray-600">
            Resetting clears any test complaints submitted or AI recommendations approved during this
            demonstration session.
          </p>
          <Button
            type="button"
            variant="dangerOutline" disabled={currentMode === 'fastapi'}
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
