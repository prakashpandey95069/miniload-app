import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import NotificationBell from './NotificationBell';
import PWAInstallButton from './PWAInstallButton';

export default function Navbar() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const dashboardPath =
    user?.role === 'admin'
      ? '/dashboard/admin'
      : user?.role === 'driver'
      ? '/dashboard/driver'
      : '/dashboard/user';

  const dashboardLabel =
    user?.role === 'admin'
      ? 'Admin'
      : user?.role === 'driver'
      ? 'Driver Panel'
      : 'My Bookings';

  return (
    <nav className="w-full max-w-full bg-white border-b border-surface-alt px-3.5 sm:px-6 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 flex items-center justify-between gap-2 sm:gap-3 sticky top-0 z-[1100] transition-colors duration-200">
      <Link to="/" className="font-display font-extrabold text-brand-black text-lg sm:text-xl whitespace-nowrap shrink-0">
        Mini<span className="text-brand-yellow">Load</span>
      </Link>

      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
        <PWAInstallButton compact />

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-pressed={isDark}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border border-black/10 bg-surface-alt hover:bg-black/8 dark:border-white/15 dark:bg-surface-alt dark:hover:bg-white/12 text-brand-black text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow"
        >
          {isDark ? (
            <>
              <Sun className="w-4 h-4 text-brand-yellow shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Light</span>
            </>
          ) : (
            <>
              <Moon className="w-4 h-4 text-brand-black shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Dark</span>
            </>
          )}
        </button>

        {user ? (
          <>
            <Link
              to={dashboardPath}
              className="hidden sm:inline-block text-sm font-semibold text-brand-black hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              {dashboardLabel}
            </Link>
            <NotificationBell />
            <span className="text-sm font-medium text-muted hidden md:block whitespace-nowrap shrink-0">
              Hi, {user.name}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Logout"
              title="Logout"
              className="flex items-center gap-1.5 text-sm font-semibold text-danger hover:brightness-90 px-2 sm:px-3 py-2 rounded-xl sm:rounded-full whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </>
        ) : (
          <>
            <Link to="/login" className="text-sm font-semibold text-brand-black hover:opacity-70 whitespace-nowrap shrink-0">
              Login
            </Link>
            <Link
              to="/register"
              className="text-sm font-display font-bold text-brand-black bg-brand-yellow hover:brightness-95 px-4 sm:px-5 py-2 rounded-full whitespace-nowrap shrink-0"
            >
              Register
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}