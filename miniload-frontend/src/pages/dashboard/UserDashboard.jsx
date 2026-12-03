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
import SavedAddressesCard from '../../components/SavedAddressesCard';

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
    <div className="min-h-screen bg-surface font-body overflow-x-clip">
      <div className="bg-brand-black px-4 sm:px-6 pt-6 sm:pt-8 pb-16 sm:pb-20">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-brand-yellow font-display font-semibold text-sm">Welcome back</p>
            <h1 className="text-white font-display font-extrabold text-2xl sm:text-3xl mt-1 break-words">
              {user?.name}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => handleSelectTab('profile')}
              className="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/15 text-white font-display font-bold px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl text-xs sm:text-sm transition whitespace-nowrap shrink-0"
            >
              <Gift className="w-4 h-4 text-brand-yellow shrink-0" aria-hidden="true" /> Refer &amp; Earn ₹100
            </button>

            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center justify-center gap-2 bg-brand-yellow hover:brightness-95 text-brand-black font-display font-bold px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl text-xs sm:text-sm transition whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-4 h-4 shrink-0" /> New Booking
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 -mt-10 sm:-mt-12 relative z-10 space-y-5 sm:space-y-6 pb-14">
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          {stats.map((s) => (
            <div
              key={s.label}
              className="bg-white rounded-2xl border border-black/8 p-3 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3.5 min-w-0"
            >
              <div className="flex items-center justify-between sm:justify-center shrink-0">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-surface-alt flex items-center justify-center text-brand-black">
                  <s.icon className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                </div>
                <p className="sm:hidden font-display font-extrabold text-xl text-brand-black tabular-nums leading-none">
                  {s.value}
                </p>
              </div>
              <div className="min-w-0">
                <p className="hidden sm:block font-display font-extrabold text-2xl text-brand-black tabular-nums leading-none">
                  {s.value}
                </p>
                <p className="text-[11px] sm:text-xs font-medium text-muted sm:mt-1 leading-tight">
                  {s.label}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Workspace Section Switcher */}
        <div
          role="tablist"
          aria-label="Customer dashboard sections"
          className="grid grid-cols-2 w-full sm:inline-flex sm:w-auto items-center gap-1 p-1 bg-surface-alt rounded-xl border border-black/6"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bookings'}
            onClick={() => handleSelectTab('bookings')}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2.5 sm:py-2 rounded-lg text-xs font-display font-bold transition whitespace-nowrap min-w-0 ${
              activeTab === 'bookings'
                ? 'bg-white text-brand-black shadow-xs'
                : 'text-muted hover:text-brand-black'
            }`}
          >
            <History className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Booking History</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
            onClick={() => handleSelectTab('profile')}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2.5 sm:py-2 rounded-lg text-xs font-display font-bold transition whitespace-nowrap min-w-0 ${
              activeTab === 'profile'
                ? 'bg-white text-brand-black shadow-xs'
                : 'text-muted hover:text-brand-black'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden truncate">Places &amp; Rewards</span>
            <span className="hidden sm:inline">Saved Places, Rewards &amp; Alerts</span>
          </button>
        </div>

        {activeTab === 'profile' ? (
          <div className="space-y-6">
            <SavedAddressesCard />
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