'use client'

import { usePathname } from 'next/navigation'
import BottomNav, { SideNav } from './BottomNav'

const NAV_PATHS = ['/home', '/quizzes', '/leaderboard', '/profile']

export default function MobileLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const showNav = NAV_PATHS.includes(pathname)

  if (showNav) {
    // Content scrolls; bottom bar (phones) or sidebar (desktop) stays put.
    return (
      <div className="h-[100dvh] flex flex-col bg-appbg dark:bg-slate-900 overflow-hidden">
        <SideNav />
        <main className="flex-1 overflow-y-auto overscroll-y-contain lg:pl-64">
          <div className="max-w-2xl lg:max-w-5xl mx-auto w-full">
            {children}
          </div>
        </main>
        <BottomNav />
      </div>
    )
  }

  // Pages without nav (onboarding, login, signup, quiz, results…)
  return (
    <div className="min-h-screen bg-appbg dark:bg-slate-900">
      <div className="max-w-2xl lg:max-w-3xl mx-auto min-h-screen">
        {children}
      </div>
    </div>
  )
}
