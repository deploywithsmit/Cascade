import { DEMO_OTP_CODE, DEMO_PASSCODE } from '@/data/mockData'
import { API_CONFIG, apiClient, submitReport } from './api'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Service layer structured cleanly for FastAPI + Cascade Agentic AI backend swap-in.
 */
export const cascadeService = {
  async verifyGovernmentPasscode(passcode) {
    if (!API_CONFIG.useMockFallback) {
      const data = await apiClient.post('/api/auth/gov-access', { passcode })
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
      const data = await apiClient.post('/civic/otp/request', { phone: phoneNumber })
      return { demoOtpHint: data.otp_code }
    }
    await wait(400)
    return {
      sent: true,
      maskedPhone: `+91 ••••••${phoneNumber.slice(-4)}`,
      demoOtpHint: DEMO_OTP_CODE,
    }
  },

  async submitPublicComplaint(payload, { existingClusters, submissionCount, rateLimitThreshold }) {
    if (!API_CONFIG.useMockFallback) {
      return submitReport(payload)
    }
    if (payload.otpCode && payload.otpCode !== DEMO_OTP_CODE) throw new Error('Invalid OTP code.')
    await wait(700)

    if (submissionCount >= rateLimitThreshold) {
      return {
        outcome: 'RATE_LIMITED',
        message:
          'To keep our citizen reporting channel responsive for everyone, temporary submissions from this browser session are capped. Please wait a few minutes or adjust the demo limit in Settings.',
        retryAfterMinutes: 15,
      }
    }

    // Use the civic service's area rules. A shared issue word alone is not a location.
    const area = value => value.toLowerCase().trim().replace(/\s+/g, ' ')
      .replace(/\bm\.?\s*g\.?\s+road\b/g, 'mg road')
      .replace(/(\b(?:road|street|avenue))\s+junction(?:,?\s+sector\s+\d+)?$/, '$1')
    const reportedArea = area(payload.location)
    const matchedCluster = existingClusters.find(cluster =>
      cluster.category === payload.category && area(cluster.location) === reportedArea
    )

    const newComplaintId = `CMP-${new Date().getFullYear()}-${Date.now()}`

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
      clusterId: `CLU-${payload.category.slice(0, 3).toUpperCase()}-${Date.now()}`,
      payload,
    }
  },
}
