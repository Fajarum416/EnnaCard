import { useEffect, useState } from 'react'
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react'
import { Logo } from '../../components/Logo'
import { ThemeToggle } from '../../components/ui/Primitives'
import { useAuth } from '../../store/useAuth'
import { useTheme } from '../../store/useTheme'

const ADMIN_NAV = [
  { to: '/admin', label: 'Ringkasan', end: true, Icon: LayoutDashboard },
  { to: '/admin/users', label: 'Daftar Pengguna', Icon: Users },
  { to: '/admin/vocab', label: 'Kelola Kosakata', Icon: BookOpen },
  { to: '/admin/kanji', label: 'Kelola Kanji', kanji: true },
  { to: '/admin/settings', label: 'Setting', Icon: Settings },
]

function getPageMeta(pathname: string): { crumb: string; title: string } {
  if (pathname === '/admin') {
    return { crumb: 'Admin / Ringkasan', title: 'Ringkasan Admin' }
  }
  if (pathname.startsWith('/admin/users/')) {
    return { crumb: 'Admin / Pengguna / Detail', title: 'Detail Pengguna' }
  }
  if (pathname.startsWith('/admin/users')) {
    return { crumb: 'Admin / Pengguna', title: 'Daftar Pengguna' }
  }
  if (pathname.startsWith('/admin/vocab')) {
    return { crumb: 'Admin / Kosakata', title: 'Kelola Kosakata' }
  }
  if (pathname.startsWith('/admin/kanji')) {
    return { crumb: 'Admin / Kanji', title: 'Kelola Kanji' }
  }
  if (pathname.startsWith('/admin/settings')) {
    return { crumb: 'Admin / Setting', title: 'Setting & Stiker' }
  }
  return { crumb: 'Admin', title: 'Panel Admin' }
}

interface AdminLayoutProps {
  onLogout?: () => void
}

export default function AdminLayout({ onLogout }: AdminLayoutProps) {
  const { user, role, loading } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    setDrawerOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!drawerOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [drawerOpen])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-base-200 text-base-content">
        <span className="loading loading-spinner loading-md text-primary" aria-label="Memeriksa hak akses admin" />
      </div>
    )
  }

  if (!user || role !== 'admin') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-base-200 text-base-content p-6 text-center">
        <h2 className="text-xl font-bold mb-1">Akses Terbatas</h2>
        <p className="text-xs sm:text-sm text-base-content/65">
          Halaman ini hanya dapat diakses oleh akun dengan peran administrator.
        </p>
        <Navigate to="/" replace />
      </div>
    )
  }

  const pageMeta = getPageMeta(location.pathname)

  return (
    <div className="drawer lg:drawer-open min-h-screen bg-base-200 text-base-content">
      <input
        id="admin-drawer"
        type="checkbox"
        className="drawer-toggle"
        checked={drawerOpen}
        onChange={(e) => setDrawerOpen(e.target.checked)}
      />

      {/* Main Content */}
      <div className="drawer-content flex flex-col min-w-0">
        {/* Sticky Top Navbar */}
        <header className="navbar sticky top-0 z-30 min-h-14 h-14 md:min-h-16 md:h-16 bg-base-100/95 backdrop-blur-md border-b border-base-300 px-3 sm:px-5 md:px-6 lg:px-8 gap-3 pt-safe">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <label
              htmlFor="admin-drawer"
              aria-label="Buka menu admin"
              className="btn btn-ghost btn-square btn-sm border border-base-300 lg:hidden cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </label>
            <div className="min-w-0">
              <p className="text-[10px] text-base-content/60 font-medium truncate m-0 leading-tight">
                {pageMeta.crumb}
              </p>
              <h1 className="text-sm sm:text-base font-bold text-base-content truncate m-0 leading-tight">
                {pageMeta.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <span className="hidden sm:inline text-xs font-medium text-base-content/65">
              Panel Admin
            </span>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 md:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Sidebar */}
      <div className="drawer-side z-40">
        <label
          htmlFor="admin-drawer"
          aria-label="Tutup menu admin"
          data-back-dismiss={drawerOpen ? 'true' : undefined}
          className="drawer-overlay"
        />
        <aside className="flex flex-col w-60 md:w-64 lg:w-72 min-h-full bg-base-100 border-r border-base-300">
          <div className="h-14 md:h-16 px-4 md:px-5 border-b border-base-300 flex items-center justify-between gap-2 shrink-0">
            <NavLink to="/admin" className="flex items-center gap-2 no-underline">
              <Logo className="h-7 md:h-8 w-auto block select-none" />
              <span className="badge badge-soft badge-primary badge-xs font-semibold">Admin</span>
            </NavLink>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="btn btn-ghost btn-square btn-xs lg:hidden"
              aria-label="Tutup menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <ul className="menu menu-sm md:menu-md flex-1 w-full p-2.5 md:p-3.5 gap-1 md:gap-1.5">
            {ADMIN_NAV.map((item) => {
              const Icon = item.Icon
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `gap-2.5 md:gap-3 rounded-lg md:py-2.5 md:px-3.5 md:text-sm ${isActive ? 'menu-active font-semibold' : ''}`
                    }
                  >
                    {item.kanji ? (
                      <span className="font-jp font-bold text-sm md:text-base w-4 md:w-5 text-center leading-none">漢</span>
                    ) : (
                      Icon && <Icon className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
                    )}
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                </li>
              )
            })}
          </ul>

          <div className="p-2.5 md:p-3.5 border-t border-base-300 shrink-0">
            <ul className="menu menu-sm md:menu-md w-full p-0 gap-1 md:gap-1.5">
              <li>
                <NavLink to="/" className="gap-2.5 md:gap-3 rounded-lg py-2 md:py-2.5 md:px-3.5 md:text-sm">
                  <ArrowLeft className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
                  <span>Aplikasi Siswa</span>
                </NavLink>
              </li>
              {onLogout && (
                <li>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="gap-2.5 md:gap-3 rounded-lg py-2 md:py-2.5 md:px-3.5 md:text-sm text-error"
                  >
                    <LogOut className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
                    <span>Keluar</span>
                  </button>
                </li>
              )}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  )
}
