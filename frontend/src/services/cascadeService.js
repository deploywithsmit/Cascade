import { DEMO_OTP_CODE, DEMO_PASSCODE } from '@/data/mockData'
import { API_CONFIG, apiClient } from './api'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Service layer structured cleanly for FastAPI + Gemini backend swap-in.
 */
export const cascadeService = {
  async verifyGovernmentPasscode(passcode) {
    if (!API_CONFIG.useMockFallback) {
      const { data } = await apiClient.post('/auth/gov-access', { passcode })
      return data
    }
    await wait(550)
    if (passcode.trim() === DEMO_PASSCODE) {
      return {
        authenticated: true,
        token: 'demo-gov-session-token',
        officerLabel: 'Municipal Control Officer',
      }
    }
    throw new Error('Invalid control-room passcode. Verify credentials and try again.')
  },

  async sendOtp(phoneNumber) {
    if (!API_CONFIG.useMockFallback) {
      const { data } = await apiClient.post('/public/otp/send', { phoneNumber })
      return data
    }
    await wait(400)
    return {
      sent: true,
      maskedPhone: `+91 ••••••${phoneNumber.slice(-4)}`,
      demoOtpHint: DEMO_OTP_CODE,
    }
  },

  async verifyOtp(phoneNumber, code) {
    if (!API_CONFIG.useMockFallback) {
      const { data } = await apiClient.post('/public/otp/verify', { phoneNumber, code })
      return data
    }
    await wait(400)
    if (code === DEMO_OTP_CODE) {
      return { verified: true, message: 'Mobile number verified successfully.' }
    }
    throw new Error('Invalid 6-digit OTP code. Please check and try again.')
  },

  async submitPublicComplaint(payload, { existingClusters, submissionCount, rateLimitThreshold }) {
    if (!API_CONFIG.useMockFallback) {
      const { data } = await apiClient.post('/public/complaints', payload)
      return data
    }
    await wait(700)

    if (submissionCount >= rateLimitThreshold) {
      return {
        outcome: 'RATE_LIMITED',
        message:
          'To keep our citizen reporting channel responsive for everyone, temporary submissions from this browser session are capped. Please wait a few minutes or adjust the demo limit in Settings.',
        retryAfterMinutes: 15,
      }
    }

    const locLower = payload.location.toLowerCase()
    const descLower = payload.description.toLowerCase()

    // Check semantic/location match against existing clusters for duplicate cluster detection demo
    const matchedCluster = existingClusters.find((cluster) => {
      if (cluster.category !== payload.category) return false
      const locTokens = cluster.location.toLowerCase().split(/[\s,]+/).filter((w) => w.length > 3)
      const locationOverlap = locTokens.some((tok) => locLower.includes(tok))
      const keywordOverlap = cluster.keywords?.some(
        (kw) => locLower.includes(kw) || descLower.includes(kw)
      )
      return locationOverlap || keywordOverlap
    })

    const newComplaintId = `CMP-2026-${Math.floor(4820 + Math.random() * 170)}`

    if (matchedCluster) {
      return {
        outcome: 'DUPLICATE_CLUSTER',
        complaintId: newComplaintId,
        cluster: {
          ...matchedCluster,
          reportCount: matchedCluster.reportCount + 1,
          lastReportedAt: new Date().toISOString(),
        },
        payload,
      }
    }

    return {
      outcome: 'NEW_COMPLAINT',
      complaintId: newComplaintId,
      clusterId: `CLU-${payload.category.slice(0, 3).toUpperCase()}-${Math.floor(320 + Math.random() * 60)}`,
      payload,
    }
  },
}
