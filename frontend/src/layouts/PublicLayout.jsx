import { Outlet } from 'react-router-dom'
import { Footer } from '@/components/common/Footer'
import { Navbar } from '@/components/common/Navbar'

export function PublicLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F3F4F6] text-gray-900">
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
