import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from 'lucide-react'
import { CascadeLogo } from '@/components/common/CascadeLogo'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/FormControls'
import { useCascade } from '@/context/useCascade'
import { DEMO_PASSCODE } from '@/data/mockData'
import { cascadeService } from '@/services/cascadeService'

export function GovAccessPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { loginGov, isGovAuthenticated } = useCascade()

  const [passcode, setPasscode] = useState('')
  const [showPasscode, setShowPasscode] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const redirectTo = location.state?.from || '/gov/overview'

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!passcode.trim()) {
      setError('Please enter the shared control-room passcode.')
      return
    }

    setLoading(true)
    try {
      const { token } = await cascadeService.verifyGovernmentPasscode(passcode)
      loginGov(token)
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setError(err.message || 'Invalid passcode. Access denied.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="access-studio min-h-screen flex flex-col justify-between bg-[#F3F4F6] px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#11796E] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Public Citizen Portal
        </Link>
      </div>

      <div className="mx-auto w-full max-w-md my-8">
        <Card className="border-gray-200 shadow-sm">
          <CardHeader className="text-center border-b border-gray-100 pb-6">
            <div className="mx-auto mb-3">
              <CascadeLogo size="lg" />
            </div>
            <div className="inline-flex mx-auto items-center gap-1.5 rounded-full bg-[#E8F5F2] px-3 py-1 text-xs font-semibold text-[#11796E]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Restricted Municipal Interface
            </div>
            <CardTitle className="mt-3 text-2xl font-bold text-gray-900">
              Government Control Room
            </CardTitle>
            <CardDescription className="mt-1">
              Enter the shared municipal operations passcode to monitor dependency cascades, AI
              Agentic AI activity, and recommendations.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-6 space-y-5">
            {isGovAuthenticated && (
              <div className="rounded-lg border border-[#11796E]/25 bg-[#E8F5F2] p-3 text-xs text-[#0D5F56] flex items-center justify-between gap-2">
                <span>Active control-room session detected.</span>
                <Button size="sm" variant="default" onClick={() => navigate('/gov/overview')}>
                  Resume Session
                </Button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="gov-passcode" className="block text-sm font-medium text-gray-800 mb-1.5">
                  Shared Access Passcode
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <Input
                    id="gov-passcode"
                    type={showPasscode ? 'text' : 'password'}
                    value={passcode}
                    onChange={(e) => {
                      setPasscode(e.target.value)
                      if (error) setError('')
                    }}
                    placeholder="Enter control-room passcode"
                    autoComplete="current-password"
                    className="pl-9 pr-10 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((s) => !s)}
                    aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 cursor-pointer"
                  >
                    {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#DC2626]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" size="lg" disabled={loading} className="w-full">
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying Access...
                  </>
                ) : (
                  'Access Dashboard'
                )}
              </Button>
            </form>

            {/* Helpful Demo Credentials Helper */}
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-3.5 text-xs text-gray-600 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-medium text-gray-800">Demo Passcode: </span>
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[#11796E] border border-gray-200">
                  {DEMO_PASSCODE}
                </code>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPasscode(DEMO_PASSCODE)
                  setError('')
                }}
                className="font-semibold text-[#11796E] hover:underline cursor-pointer"
              >
                Fill Demo Passcode
              </button>
            </div>
          </CardContent>
        </Card>
      </div>

      <p className="text-center text-xs text-gray-500">
        CASCADE Municipal Decision-Support System • Authorized Officials Only
      </p>
    </div>
  )
}
