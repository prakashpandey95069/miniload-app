import React, { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export default function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    let timer = null;
    let hadDropped = false;

    const handleOffline = () => {
      hadDropped = true;
      if (timer) clearTimeout(timer);
      setShowReconnected(false);
    };

    const handleOnline = () => {
      if (!hadDropped) return;
      hadDropped = false;
      setShowReconnected(true);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setShowReconnected(false), 3200);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (isOnline && !showReconnected) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-5 left-1/2 -translate-x-1/2 z-[1250] flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold shadow-lg border max-w-[calc(100vw-1.5rem)] whitespace-nowrap transition-all ${
        isOnline
          ? 'bg-success text-white border-success/40'
          : 'bg-amber-500 text-brand-black border-amber-600/30'
      }`}
    >
      {isOnline ? (
        <>
          <Wifi className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Back online — live tracking restored</span>
        </>
      ) : (
        <>
          <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Offline mode — cached app view active</span>
        </>
      )}
    </div>
  );
}
