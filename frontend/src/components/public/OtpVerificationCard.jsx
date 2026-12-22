import { useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'

import { cascadeService } from '@/services/cascadeService'
import { cn } from '@/utils/cn'
import { validateOtpCode } from '@/utils/validators'

export function OtpVerificationCard({
  phoneNumber = '9876543210',
  initialCode,
  preview = false,
  onVerified,
  onSkip,
  submittingAfterVerify = false,
}) {
  const [hint, setHint] = useState(initialCode)
  const [digits, setDigits] = useState(['', '', '', '', '', ''])
  const [status, setStatus] = useState('pending') // 'pending' | 'verifying' | 'verified' | 'error'
  const [feedback, setFeedback] = useState('')
  const [resendTimer, setResendTimer] = useState(25)
  const [resending, setResending] = useState(false)
  const inputsRef = useRef([])

  useEffect(() => {
    if (resendTimer <= 0) return
    const t = setInterval(() => setResendTimer((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [resendTimer])

  const handleChange = (idx, rawValue) => {
    const val = rawValue.replace(/\D/g, '')
    if (!val) {
      const next = [...digits]
      next[idx] = ''
      setDigits(next)
      setStatus('pending')
      setFeedback('')
      return
    }
    const next = [...digits]
    next[idx] = val.slice(-1)
    setDigits(next)
    setStatus('pending')
    setFeedback('')
    if (idx < 5) {
      inputsRef.current[idx + 1]?.focus()
    }
  }

  const handleKeyDown = (idx, e) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputsRef.current[idx - 1]?.focus()
    }
  }

  const handlePaste = (e) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!pasted) return
    const next = ['', '', '', '', '', '']
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i]
    }
    setDigits(next)
    setStatus('pending')
    setFeedback('')
    const focusIdx = Math.min(pasted.length, 5)
    inputsRef.current[focusIdx]?.focus()
  }

  const handleVerify = async (e) => {
    e.preventDefault()
    const validationErr = validateOtpCode(digits)
    if (validationErr) {
      setStatus('error')
      setFeedback(validationErr)
      return
    }

    setStatus('verifying')
    setFeedback('')
    try {
      const code = digits.join('')
      if (preview) {
        if (code !== hint) throw new Error('Invalid preview code.')
      } else {
        await onVerified(code)
      }
      setStatus('verified')
      setFeedback(preview ? 'Preview only. No report was submitted.' : 'Verified.')
    } catch (err) {
      setStatus('error')
      setFeedback(err.message || 'Invalid OTP code. Please try again.')
    }
  }

  const handleResend = async () => {
    setResending(true)
    setFeedback('')
    try {
      const sent = preview ? {demoOtpHint: initialCode} : await cascadeService.sendOtp(phoneNumber)
      setHint(sent.demoOtpHint)
      setResendTimer(30)
      setStatus('pending')
      setDigits(['', '', '', '', '', ''])
      inputsRef.current[0]?.focus()
    } catch (error) {
      setStatus('error')
      setFeedback(error.message)
    } finally {
      setResending(false)
    }
  }

  const maskedPhone = `+91 ••••••${String(phoneNumber).slice(-4)}`

  return (
    <Card className="border-gray-200 shadow-sm">
      <CardHeader className="border-b border-gray-100 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8F5F2] text-[#11796E]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg">Optional Phone OTP Verification</CardTitle>
              <CardDescription>
                Verify <span className="font-medium text-gray-800">{maskedPhone}</span> with the mock SMS code.
              </CardDescription>
            </div>
          </div>
          <Badge variant={status === 'verified' ? 'solidTeal' : status === 'error' ? 'red' : 'teal'}>
            {status === 'verified'
              ? 'Verified'
              : status === 'error'
                ? 'Verification Failed'
                : 'Optional Step'}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-6 space-y-5">
        <div className="rounded-lg border border-[#11796E]/20 bg-[#E8F5F2]/60 px-3.5 py-2.5 text-xs text-[#0D5F56] flex flex-wrap items-center justify-between gap-2">
          <span>
            Simulated Demo OTP: <strong className="font-mono font-semibold">{hint}</strong> (enter another code to test invalid state)
          </span>
          <button
            type="button"
            onClick={() => {
              if (hint) setDigits(hint.split(''))
              setStatus('pending')
              setFeedback('')
            }}
            className="font-semibold text-[#11796E] hover:underline cursor-pointer"
          >
            Auto-fill Demo OTP
          </button>
        </div>

        <form onSubmit={handleVerify} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2.5 text-center sm:text-left">
              Enter 6-Digit Verification Code
            </label>
            <div className="flex items-center justify-center sm:justify-start gap-2 sm:gap-3" onPaste={handlePaste}>
              {digits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputsRef.current[idx] = el
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  aria-label={`OTP digit ${idx + 1}`}
                  value={digit}
                  onChange={(e) => handleChange(idx, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(idx, e)}
                  disabled={status === 'verified' || submittingAfterVerify}
                  className={cn(
                    'h-12 w-10 sm:h-13 sm:w-12 rounded-lg border text-center text-lg font-bold tabular-nums transition-colors focus:outline-none focus:ring-2',
                    status === 'error'
                      ? 'border-[#DC2626] bg-[#FEF2F2]/40 text-[#DC2626] focus:ring-[#DC2626]/20'
                      : status === 'verified'
                        ? 'border-[#11796E] bg-[#E8F5F2]/60 text-[#11796E]'
                        : 'border-gray-300 bg-white text-gray-900 focus:border-[#11796E] focus:ring-[#11796E]/20'
                  )}
                />
              ))}
            </div>
          </div>

          {status === 'error' && feedback && (
            <div className="flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#DC2626]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {status === 'verified' && feedback && (
            <div className="flex items-center gap-2 rounded-lg border border-[#11796E]/25 bg-[#E8F5F2] px-3.5 py-2.5 text-sm text-[#0D5F56]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#11796E]" />
              <span>{feedback}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3">
              <Button
                type="submit"
                disabled={status === 'verifying' || status === 'verified' || submittingAfterVerify}
              >
                {status === 'verifying' || submittingAfterVerify ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying...
                  </>
                ) : status === 'verified' ? (
                  'OTP Verified'
                ) : (
                  'Verify OTP'
                )}
              </Button>

              <button
                type="button"
                disabled={resendTimer > 0 || resending || submittingAfterVerify || status === 'verified'}
                onClick={handleResend}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#11796E] disabled:text-gray-400 hover:underline cursor-pointer disabled:cursor-not-allowed"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', resending && 'animate-spin')} />
                {resendTimer > 0 ? `Resend OTP in ${resendTimer}s` : 'Resend OTP'}
              </button>
            </div>

            {onSkip && (
              <Button type="button" variant="outline" onClick={async () => {
            try { await onSkip() } catch (error) { setStatus('error'); setFeedback(error.message) }
          }} disabled={submittingAfterVerify}>
                Skip OTP &amp; Submit Directly
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
