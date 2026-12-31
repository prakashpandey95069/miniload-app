import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeftRight,
  ClipboardList,
  Home,
  Info,
  LogIn,
  ShieldCheck,
  Smartphone,
  Truck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PWAInstallModal } from './PWAInstallButton';

export default function MobileBottomNav() {
  const location = useLocation();
  const { user } = useAuth();
  const { t } = useLanguage();
  const { isInstalled, isInstallable, install } = usePWAInstall();
  const [showInstallModal, setShowInstallModal] = useState(false);

  const handleInstallAction = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) setShowInstallModal(true);
      return;
    }
    setShowInstallModal(true);
  };

  let items = [];

  if (!user) {
    items = [
      { key: 'home', label: t('nav_home'), to: '/', icon: Home },
      { key: 'return', label: t('nav_return_loads'), to: '/return-loads', icon: ArrowLeftRight },
      { key: 'book', label: t('nav_book'), to: '/booking', icon: Truck },
      { key: 'about', label: t('nav_about'), to: '/about', icon: Info },
      { key: 'login', label: t('nav_login'), to: '/login', icon: LogIn },
    ];
  } else if (user.role === 'driver') {
    items = [
      { key: 'home', label: t('nav_home'), to: '/', icon: Home },
      { key: 'return', label: t('nav_return_loads'), to: '/return-loads', icon: ArrowLeftRight },
      { key: 'driver', label: t('nav_driver'), to: '/dashboard/driver', icon: Truck },
      { key: 'about', label: t('nav_about'), to: '/about', icon: Info },
      !isInstalled
        ? { key: 'install', label: 'Get App', onClick: handleInstallAction, icon: Smartphone }
        : null,
    ].filter(Boolean);
  } else if (user.role === 'admin') {
    items = [
      { key: 'home', label: t('nav_home'), to: '/', icon: Home },
      { key: 'return', label: t('nav_return_loads'), to: '/return-loads', icon: ArrowLeftRight },
      { key: 'admin', label: t('nav_admin'), to: '/dashboard/admin', icon: ShieldCheck },
      { key: 'about', label: t('nav_about'), to: '/about', icon: Info },
    ];
  } else {
    items = [
      { key: 'home', label: t('nav_home'), to: '/', icon: Home },
      { key: 'return', label: t('nav_return_loads'), to: '/return-loads', icon: ArrowLeftRight },
      { key: 'book', label: t('nav_book'), to: '/booking', icon: Truck },
      { key: 'trips', label: t('nav_trips'), to: '/dashboard/user', icon: ClipboardList },
      { key: 'about', label: t('nav_about'), to: '/about', icon: Info },
    ];
  }

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-[1150] bg-white/95 dark:bg-[#14161D]/95 backdrop-blur-md border-t border-black/10 dark:border-white/12 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] shadow-[0_-4px_20px_rgba(0,0,0,0.06)]"
      >
        <div
          className="grid min-h-[60px] h-16 max-w-lg mx-auto px-1.5"
          style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
        >
          {items.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.to &&
              (item.to === '/'
                ? location.pathname === '/'
                : location.pathname.startsWith(item.to));

            const content = (
              <>
                <span
                  className={`absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 rounded-b-full transition-opacity ${
                    isActive ? 'bg-brand-yellow opacity-100' : 'opacity-0'
                  }`}
                />
                <Icon
                  className={`w-5 h-5 transition-transform ${
                    isActive
                      ? 'text-brand-yellow scale-105'
                      : 'text-muted group-hover:text-brand-black'
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={`text-[11px] font-semibold tracking-tight whitespace-nowrap truncate max-w-full px-0.5 ${
                    isActive ? 'text-brand-black' : 'text-muted'
                  }`}
                >
                  {item.label}
                </span>
              </>
            );

            if (item.onClick) {
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  className="group relative flex flex-col items-center justify-center gap-1 select-none active:scale-95 transition-transform"
                >
                  {content}
                </button>
              );
            }

            return (
              <Link
                key={item.key}
                to={item.to}
                className="group relative flex flex-col items-center justify-center gap-1 select-none active:scale-95 transition-transform"
              >
                {content}
              </Link>
            );
          })}
        </div>
      </nav>

      <PWAInstallModal isOpen={showInstallModal} onClose={() => setShowInstallModal(false)} />
    </>
  );
}
