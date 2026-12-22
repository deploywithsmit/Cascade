import { useState, useEffect } from 'react'
import { apiClient, API_CONFIG } from '@/services/api'
import { Outlet } from 'react-router-dom'
import { Footer } from '@/components/common/Footer'
import { Navbar } from '@/components/common/Navbar'

export function PublicLayout() {
  const [area, select] = useState('')
  const [updates, setUpdates] = useState([])
  useEffect(() => {
    if (API_CONFIG.useMockFallback || !area) return
    let active = true
    const load = () =>
      apiClient
        .get('/api/citizen-updates?area=' + encodeURIComponent(area))
        .then((rows) => {
          if (active && Array.isArray(rows)) setUpdates(rows)
        })
        .catch(() => {})
    load()
    const timer = setInterval(load, 15000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [area])
  return (
    <div className="citizen-studio min-h-screen flex flex-col bg-[#F3F4F6] text-gray-900">
      <Navbar />
      {!API_CONFIG.useMockFallback && (
        <details className="bg-teal-50 px-6 py-3 text-sm text-teal-950">
          <summary className="cursor-pointer font-semibold">
            WhatsApp demo · Local service updates
          </summary>
          <select
            aria-label="Locality"
            className="p-2 rounded-lg mt-2"
            value={area}
            onChange={(e) => {
              setUpdates([])
              select(e.target.value)
            }}
          >
            <option value="">Choose locality</option>
            {[
              'Kothrud',
              'Shivajinagar',
              'Yerawada',
              'Hadapsar',
              'Swargate',
              'Katraj',
            ].map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          {area && !updates.length && (
            <p>No recent updates for this locality.</p>
          )}
          {updates.map((text, n) => (
            <p key={n} className="mt-2">
              {text}
            </p>
          ))}
        </details>
      )}
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
