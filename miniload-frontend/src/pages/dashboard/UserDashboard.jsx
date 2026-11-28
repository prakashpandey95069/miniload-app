import React, { useCallback, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Package,
  Clock,
  CheckCircle2,
  PlusCircle,
  SlidersHorizontal,
  History,
  Gift,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import BookingHistory from '../../components/BookingHistory';
import PushOptInBanner from '../../components/PushOptInBanner';
import ProfileNotificationSettings from '../../components/ProfileNotificationSettings';
import ReferralRewardsCard from '../../components/ReferralRewardsCard';

export default function UserDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const [bookings, setBookings] = useState([]);

  const activeTab = searchParams.get('tab') === 'profile' ? 'profile' : 'bookings';

  const handleSelectTab = (tab) => {
    if (tab === 'profile') {
      setSearchParams({ tab: 'profile' }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const handleBookingsLoaded = useCallback((loadedBookings) => {
    setBookings(loadedBookings);
  }, []);

  const stats = [
    { label: 'Total Trips', value: bookings.length, icon: Package },
    {
      label: 'Active',
      value: bookings.filter(
        (b) => b.status !== 'delivered' && b.status !== 'cancelled'
      ).length,
      icon: Clock,
    },
    { label: 'Completed', value: bookings.filter((b) => b.status === 'delivered').length, icon: CheckCircle2 },
  ];

  return (
    <div className="min-h-screen bg-surface font-body">
      <div className="bg-brand-black px-6 pt-8 pb-20">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-brand-yellow font-display font-semibold text-sm">Welcome back</p>
            <h1 className="text-white font-display font-extrabold text-2xl sm:text-3xl mt-1">
              {user?.name}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => handleSelectTab('profile')}
              className="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/15 text-white font-display font-bold px-4 py-3 rounded-2xl text-sm transition whitespace-nowrap shrink-0"
            >
              <Gift className="w-4 h-4 text-brand-yellow" aria-hidden="true" /> Refer &amp; Earn ₹100
            </button>

            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center justify-center gap-2 bg-brand-yellow hover:brightness-95 text-brand-black font-display font-bold px-5 py-3 rounded-2xl text-sm transition whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-4 h-4" /> New Booking
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 -mt-12 relative z-10 space-y-6 pb-14">
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          {stats.map((s) => (
            <div
              key={s.label}
              className="bg-white rounded-2xl border border-black/8 p-4 sm:p-5 flex items-center gap-3.5"
            >
              <div className="w-10 h-10 rounded-xl bg-surface-alt flex items-center justify-center shrink-0 text-brand-black">
                <s.icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="font-display font-extrabold text-xl sm:text-2xl text-brand-black tabular-nums leading-none">
                  {s.value}
                </p>
                <p className="text-xs text-muted mt-1 truncate">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Workspace Section Switcher */}
        <div
          role="tablist"
          aria-label="Customer dashboard sections"
          className="inline-flex items-center gap-1 p-1 bg-surface-alt rounded-xl border border-black/6"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bookings'}
            onClick={() => handleSelectTab('bookings')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-display font-bold transition whitespace-nowrap ${
              activeTab === 'bookings'
                ? 'bg-white text-brand-black shadow-xs'
                : 'text-muted hover:text-brand-black'
            }`}
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            Booking History
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
            onClick={() => handleSelectTab('profile')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-display font-bold transition whitespace-nowrap ${
              activeTab === 'profile'
                ? 'bg-white text-brand-black shadow-xs'
                : 'text-muted hover:text-brand-black'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            Profile, Rewards &amp; Alerts
          </button>
        </div>

        {activeTab === 'profile' ? (
          <div className="space-y-6">
            <ReferralRewardsCard />
            <ProfileNotificationSettings />
          </div>
        ) : (
          <>
            <PushOptInBanner />
            <BookingHistory onBookingsLoaded={handleBookingsLoaded} />
          </>
        )}
      </div>
    </div>
  );
}