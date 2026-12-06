'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Home, BookOpen, Trophy, User, LogOut } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

const NAV = [
  { href: '/home', label: 'Home', icon: Home },
  { href: '/quizzes', label: 'Quizzes', icon: BookOpen },
  { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { href: '/profile', label: 'Profile', icon: User },
]

export function useLogout() {
  const router = useRouter()
  return async () => {
    await createClient().auth.signOut()
    router.push('/login')
    router.refresh()
  }
}

// Phones and tablets: labelled tab bar pinned to the bottom.
export default function BottomNav() {
  const pathname = usePathname()
  return (
    <nav
      aria-label="Main"
      className="lg:hidden flex-shrink-0 bg-white dark:bg-slate-900 border-t border-gray-100 dark:border-slate-800 shadow-[0_-8px_30px_rgba(49,16,143,0.06)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="max-w-2xl mx-auto px-2 flex justify-around">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex-1 flex flex-col items-center gap-1 py-2.5 text-[11px] font-bold transition-colors ${
                active ? 'text-primary dark:text-violet-300' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
              }`}
            >
              <Icon className="w-6 h-6" strokeWidth={active ? 2.5 : 2} />
              {label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

// Desktop: fixed sidebar with the same links, plus log out.
export function SideNav() {
  const pathname = usePathname()
  const logout = useLogout()
  return (
    <aside className="hidden lg:flex fixed inset-y-0 left-0 w-64 flex-col bg-white dark:bg-slate-900 border-r border-gray-100 dark:border-slate-800 px-4 py-6">
      <Link href="/home" className="flex items-center gap-2 px-3 mb-8">
        <span className="w-8 h-8 rounded-lg bg-primary text-white text-xs font-bold flex items-center justify-center">GG</span>
        <span className="font-bold text-slate-800 dark:text-slate-100 text-lg tracking-tight">Genius Grid</span>
      </Link>
      <nav aria-label="Main" className="flex-1 space-y-1">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold text-sm transition-colors ${
                active
                  ? 'bg-violet-50 dark:bg-violet-950/50 text-primary dark:text-violet-300'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-gray-50 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 2} />
              {label}
            </Link>
          )
        })}
      </nav>
      <button
        onClick={logout}
        className="flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
      >
        <LogOut className="w-5 h-5" />
        Log out
      </button>
    </aside>
  )
}
