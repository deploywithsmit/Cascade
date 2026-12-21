import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Bell, CheckCheck, Info, Sparkles } from 'lucide-react'
import { useCascade } from '@/context/useCascade'
import { cn } from '@/utils/cn'

export function NotificationPanel() {
  const [open, setOpen] = useState(false)
  const panelRef = useRef(null)
  const navigate = useNavigate()
  const { notifications, markAllNotificationsRead } = useCascade()

  const unreadCount = notifications.filter((n) => !n.read).length

  useEffect(() => {
    function handleOutside(e) {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Open notifications"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-[#E8F5F2] hover:text-[#11796E] transition-colors cursor-pointer"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white tabular-nums">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-gray-200 bg-white shadow-lg z-50">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <div>
              <h4 className="text-sm font-semibold text-gray-900">Control Room Alerts</h4>
              <p className="text-xs text-gray-500">{unreadCount} unread operational notices</p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#11796E] hover:underline cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
            {notifications.length === 0 ? (
              <div className="py-8 text-center text-sm text-gray-500">No active notifications</div>
            ) : (
              notifications.map((item) => {
                const isAlert = item.type === 'alert'
                const Icon = isAlert ? AlertTriangle : item.type === 'recommendation' ? Sparkles : Info
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      if (item.route) navigate(item.route)
                    }}
                    className={cn(
                      'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-50 cursor-pointer',
                      !item.read && (isAlert ? 'bg-[#FEF2F2]/50' : 'bg-[#E8F5F2]/40')
                    )}
                  >
                    <div
                      className={cn(
                        'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                        isAlert ? 'bg-[#FEF2F2] text-[#DC2626]' : 'bg-[#E8F5F2] text-[#11796E]'
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-gray-900 truncate">{item.title}</p>
                        <span className="text-[11px] text-gray-400 shrink-0">{item.time}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-gray-600 line-clamp-2">{item.description}</p>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
