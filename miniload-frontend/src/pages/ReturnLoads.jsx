import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Check,
  IndianRupee,
  Loader2,
  MapPin,
  Phone,
  PlusCircle,
  Search,
  ShieldCheck,
  TrendingDown,
  Truck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  browseReturnTrucks,
  closeReturnTruck,
  fetchMyReturnActivity,
  postReturnTruck,
  respondReturnOffer,
  submitReturnOffer,
} from '../services/returnLoadService';
import { connectSocket } from '../services/socket';

const HEAVY_VEHICLES = [
  { value: 'canter_14ft', label: '14ft Canter Truck', maxTons: 4 },
  { value: 'truck_20ft', label: '20ft–22ft Closed Truck', maxTons: 10 },
  { value: 'container_32ft', label: '32ft Container (SXL/MXL)', maxTons: 18 },
  { value: 'open_10_wheeler', label: '10–12 Wheeler Open Truck', maxTons: 25 },
  { value: 'trailer_40ft', label: '40ft Flatbed / Semi Trailer', maxTons: 35 },
];

const POPULAR_CORRIDORS = [
  { origin: 'Bangalore', destination: 'Gorakhpur' },
  { origin: 'Gorakhpur', destination: 'Bangalore' },
  { origin: 'Mumbai', destination: 'Delhi' },
  { origin: 'Delhi', destination: 'Kolkata' },
  { origin: 'Chennai', destination: 'Hyderabad' },
  { origin: 'Ahmedabad', destination: 'Lucknow' },
];

const formatInr = (value) => `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;

const formatShortDate = (value) => {
  if (!value) return 'Flexible';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return 'Flexible';
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const toDefaultDateInput = () => {
  const dt = new Date();
  return dt.toISOString().slice(0, 10);
};

export default function ReturnLoads() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab =
    searchParams.get('tab') === 'post'
      ? 'post'
      : searchParams.get('tab') === 'my'
      ? 'my'
      : 'browse';
  const [activeTab, setActiveTab] = useState(initialTab);

  // Browse state (initialize safely from query params when arriving from Home)
  const initialOrigin = (searchParams.get('origin') || '').trim().slice(0, 60);
  const initialDest = (searchParams.get('destination') || '').trim().slice(0, 60);
  const [originFilter, setOriginFilter] = useState(initialOrigin);
  const [destFilter, setDestFilter] = useState(initialDest);
  const [vehicleFilter, setVehicleFilter] = useState('');
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [trucks, setTrucks] = useState([]);
  const [stats, setStats] = useState({
    openTrucks: 0,
    urgentTrucks: 0,
    avgDiscountPct: 0,
    totalSavedInr: 0,
  });
  const [loadingBrowse, setLoadingBrowse] = useState(true);
  const [browseError, setBrowseError] = useState('');

  // Bid drawer state
  const [biddingTruck, setBiddingTruck] = useState(null);
  const [offerForm, setOfferForm] = useState({
    companyName: '',
    goodsDescription: '',
    weightTons: '',
    offeredRate: '',
    message: '',
  });
  const [offerBusy, setOfferBusy] = useState(false);
  const [offerFeedback, setOfferFeedback] = useState('');
  const [offerError, setOfferError] = useState('');

  // Post truck state
  const [postForm, setPostForm] = useState({
    vehicleType: 'trailer_40ft',
    truckNumber: '',
    capacityTons: '28',
    originCity: '',
    destinationCity: '',
    availableFrom: toDefaultDateInput(),
    standardMarketRate: '85000',
    currentAskRate: '56000',
    minExpectedRate: '48000',
    isUrgentEmpty: true,
    notes: '',
  });
  const [postBusy, setPostBusy] = useState(false);
  const [postFeedback, setPostFeedback] = useState('');
  const [postError, setPostError] = useState('');

  // My activity state
  const [myTrucks, setMyTrucks] = useState([]);
  const [myOffers, setMyOffers] = useState([]);
  const [loadingMy, setLoadingMy] = useState(false);
  const [myError, setMyError] = useState('');
  const [myMessage, setMyMessage] = useState('');
  const [counterDrafts, setCounterDrafts] = useState({});
  const [busyOfferId, setBusyOfferId] = useState(null);

  const switchTab = (next) => {
    setActiveTab(next);
    if (next === 'browse') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab: next }, { replace: true });
    }
  };

  const loadTrucks = useCallback(
    async (overrides = {}) => {
      setLoadingBrowse(true);
      setBrowseError('');
      try {
        const res = await browseReturnTrucks({
          origin: overrides.origin ?? originFilter,
          destination: overrides.destination ?? destFilter,
          vehicleType: overrides.vehicleType ?? vehicleFilter,
          urgent: overrides.urgent ?? urgentOnly,
        });
        setTrucks(Array.isArray(res.trucks) ? res.trucks : []);
        if (res.stats) setStats(res.stats);
      } catch (err) {
        setBrowseError(err.message || 'Could not load return trucks.');
      } finally {
        setLoadingBrowse(false);
      }
    },
    [originFilter, destFilter, vehicleFilter, urgentOnly]
  );

  const loadMyActivity = useCallback(async () => {
    if (!user) return;
    setLoadingMy(true);
    setMyError('');
    try {
      const res = await fetchMyReturnActivity();
      setMyTrucks(Array.isArray(res.myTrucks) ? res.myTrucks : []);
      setMyOffers(Array.isArray(res.myOffers) ? res.myOffers : []);
    } catch (err) {
      setMyError(err.message || 'Could not load your deals.');
    } finally {
      setLoadingMy(false);
    }
  }, [user]);

  useEffect(() => {
    loadTrucks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeTab === 'my' && user) {
      loadMyActivity();
    }
  }, [activeTab, user, loadMyActivity]);

  // Live Socket.IO refresh for new return trucks & offer responses
  useEffect(() => {
    const socket = connectSocket();
    if (!socket) return undefined;

    const handleNewTruck = () => {
      loadTrucks();
    };
    const handleOfferUpdate = () => {
      loadTrucks();
      if (user) loadMyActivity();
    };

    socket.on('return-truck:posted', handleNewTruck);
    socket.on('return-offer:updated', handleOfferUpdate);

    return () => {
      socket.off('return-truck:posted', handleNewTruck);
      socket.off('return-offer:updated', handleOfferUpdate);
    };
  }, [loadTrucks, loadMyActivity, user]);

  const openBidModal = (truck) => {
    setBiddingTruck(truck);
    setOfferError('');
    setOfferFeedback('');
    setOfferForm({
      companyName: user?.name || '',
      goodsDescription: '',
      weightTons: String(Math.min(truck.capacity_tons, Math.max(1, Math.round(truck.capacity_tons * 0.7)))),
      offeredRate: String(Math.round(truck.current_ask_rate * 0.92)),
      message: '',
    });
  };

  const handleOfferSubmit = async (e) => {
    e.preventDefault();
    if (!biddingTruck) return;
    setOfferError('');
    setOfferFeedback('');
    setOfferBusy(true);
    try {
      const res = await submitReturnOffer(biddingTruck.id, {
        companyName: offerForm.companyName,
        goodsDescription: offerForm.goodsDescription,
        weightTons: Number(offerForm.weightTons),
        offeredRate: Number(offerForm.offeredRate),
        message: offerForm.message,
      });
      setOfferFeedback(res.message || 'Offer sent!');
      loadTrucks();
      if (user) loadMyActivity();
    } catch (err) {
      setOfferError(err.message || 'Could not send offer.');
    } finally {
      setOfferBusy(false);
    }
  };

  const handlePostTruckSubmit = async (e) => {
    e.preventDefault();
    setPostError('');
    setPostFeedback('');
    setPostBusy(true);
    try {
      const res = await postReturnTruck({
        ...postForm,
        capacityTons: Number(postForm.capacityTons),
        standardMarketRate: Number(postForm.standardMarketRate),
        currentAskRate: Number(postForm.currentAskRate),
        minExpectedRate: Number(postForm.minExpectedRate),
      });
      setPostFeedback(res.message || 'Return truck published!');
      setPostForm((prev) => ({
        ...prev,
        truckNumber: '',
        originCity: '',
        destinationCity: '',
        notes: '',
      }));
      loadTrucks();
      if (user) loadMyActivity();
    } catch (err) {
      setPostError(err.message || 'Could not post return truck.');
    } finally {
      setPostBusy(false);
    }
  };

  const handleOfferAction = async (offerId, action, counterRate = null) => {
    setBusyOfferId(offerId);
    setMyError('');
    setMyMessage('');
    try {
      const res = await respondReturnOffer(offerId, {
        action,
        ...(counterRate !== null ? { counterRate: Number(counterRate) } : {}),
      });
      setMyMessage(res.message || 'Updated.');
      await Promise.all([loadMyActivity(), loadTrucks()]);
    } catch (err) {
      setMyError(err.message || 'Action failed.');
    } finally {
      setBusyOfferId(null);
    }
  };

  const handleCloseListing = async (truckId) => {
    setMyError('');
    setMyMessage('');
    try {
      const res = await closeReturnTruck(truckId);
      setMyMessage(res.message || 'Listing closed.');
      await Promise.all([loadMyActivity(), loadTrucks()]);
    } catch (err) {
      setMyError(err.message || 'Could not close listing.');
    }
  };

  const postSavingPreview = Math.max(
    0,
    (Number(postForm.standardMarketRate) || 0) - (Number(postForm.currentAskRate) || 0)
  );
  const postDiscountPct =
    Number(postForm.standardMarketRate) > 0
      ? Math.round((postSavingPreview / Number(postForm.standardMarketRate)) * 100)
      : 0;

  return (
    <main className="min-h-dvh bg-surface font-body">
      {/* Hero Banner with Unbranded Indian Highway Trailer */}
      <section className="relative bg-[#15140F] text-white overflow-hidden">
        <img
          src="/images/long-route-trailer.jpg"
          alt="Indian highway articulated cargo trailer on expressway at sunrise"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-40"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#15140F] via-[#15140F]/75 to-[#15140F]/55"
        />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-8 pt-10 sm:pt-14 pb-12 sm:pb-16">
          <p className="text-brand-yellow font-display font-bold text-xs uppercase tracking-wider">
            {t('rl_kicker')}
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-[1.08] tracking-tight mt-2 max-w-3xl text-balance">
            {t('rl_title')}
          </h1>
          <p className="mt-3 text-white/80 text-sm sm:text-base max-w-2xl leading-relaxed">
            {t('rl_subtitle')}
          </p>

          {/* Compact Real Savings Stats */}
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 max-w-3xl">
            <div className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-2xl p-4">
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-brand-yellow tabular-nums">
                {stats.openTrucks}
              </p>
              <p className="text-xs text-white/75 mt-1">{t('rl_stat_open')}</p>
            </div>
            <div className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-2xl p-4">
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-white tabular-nums">
                {stats.urgentTrucks}
              </p>
              <p className="text-xs text-white/75 mt-1">{t('rl_stat_urgent')}</p>
            </div>
            <div className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-2xl p-4">
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-emerald-400 tabular-nums">
                {stats.avgDiscountPct}%
              </p>
              <p className="text-xs text-white/75 mt-1">{t('rl_stat_discount')}</p>
            </div>
            <div className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-2xl p-4">
              <p className="font-display font-extrabold text-xl sm:text-2xl text-white tabular-nums truncate">
                {formatInr(stats.totalSavedInr)}
              </p>
              <p className="text-xs text-white/75 mt-1">{t('rl_stat_saved')}</p>
            </div>
          </div>

          {/* Primary Segmented Tabs */}
          <div
            role="tablist"
            aria-label="Return load marketplace sections"
            className="mt-8 inline-flex flex-wrap items-center gap-1 p-1 bg-white/12 backdrop-blur-sm rounded-2xl border border-white/15"
          >
            {[
              { id: 'browse', label: t('rl_tab_browse'), icon: Search },
              { id: 'post', label: t('rl_tab_post'), icon: PlusCircle },
              { id: 'my', label: t('rl_tab_my'), icon: Truck },
            ].map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => switchTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-display font-bold rounded-xl transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-brand-yellow text-[#15140F]'
                      : 'text-white/85 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-10 space-y-8">
        {/* ---------------- BROWSE EMPTY RETURN TRUCKS ---------------- */}
        {activeTab === 'browse' && (
          <div className="space-y-6">
            {/* Search & Route Filters */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadTrucks();
              }}
              className="bg-white rounded-3xl border border-black/10 p-4 sm:p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="relative">
                  <MapPin
                    className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={originFilter}
                    onChange={(e) => setOriginFilter(e.target.value)}
                    placeholder={t('rl_filter_from')}
                    className="w-full bg-surface-alt rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
                  />
                </div>

                <div className="relative">
                  <MapPin
                    className="w-4 h-4 text-brand-yellow absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={destFilter}
                    onChange={(e) => setDestFilter(e.target.value)}
                    placeholder={t('rl_filter_to')}
                    className="w-full bg-surface-alt rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
                  />
                </div>

                <select
                  value={vehicleFilter}
                  onChange={(e) => setVehicleFilter(e.target.value)}
                  className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm text-brand-black outline-none border border-transparent focus:border-brand-yellow"
                >
                  <option value="">{t('rl_filter_all_vehicles')}</option>
                  {HEAVY_VEHICLES.map((v) => (
                    <option key={v.value} value={v.value}>
                      {v.label} (up to {v.maxTons} MT)
                    </option>
                  ))}
                </select>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 bg-brand-yellow hover:brightness-95 text-[#15140F] font-display font-bold text-sm px-5 py-2.5 rounded-xl transition whitespace-nowrap"
                >
                  <Search className="w-4 h-4" aria-hidden="true" />
                  <span>{t('rl_filter_search')}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-muted">{t('rl_popular_routes')}:</span>
                  {POPULAR_CORRIDORS.map((cor) => (
                    <button
                      key={`${cor.origin}-${cor.destination}`}
                      type="button"
                      onClick={() => {
                        setOriginFilter(cor.origin);
                        setDestFilter(cor.destination);
                        loadTrucks({ origin: cor.origin, destination: cor.destination });
                      }}
                      className="text-brand-black hover:underline underline-offset-2 font-medium"
                    >
                      {cor.origin} → {cor.destination}
                    </button>
                  ))}
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-brand-black cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={urgentOnly}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setUrgentOnly(next);
                      loadTrucks({ urgent: next });
                    }}
                    className="rounded accent-brand-yellow w-4 h-4"
                  />
                  <span>{t('rl_filter_urgent')}</span>
                </label>
              </div>
            </form>

            {browseError && (
              <div className="rounded-2xl bg-danger/10 text-danger px-4 py-3 text-sm font-medium">
                {browseError}
              </div>
            )}

            {loadingBrowse ? (
              <div className="flex items-center justify-center py-16 text-muted gap-2 text-sm">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Loading live return trucks...</span>
              </div>
            ) : trucks.length === 0 ? (
              <div className="bg-white rounded-3xl border border-black/10 p-10 text-center space-y-3">
                <Truck className="w-10 h-10 text-muted mx-auto" aria-hidden="true" />
                <h2 className="font-display font-bold text-lg text-brand-black">
                  {t('rl_empty_title')}
                </h2>
                <p className="text-sm text-muted max-w-md mx-auto">{t('rl_empty_desc')}</p>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => switchTab('post')}
                    className="inline-flex items-center gap-2 bg-brand-yellow hover:brightness-95 text-[#15140F] font-display font-bold text-sm px-5 py-2.5 rounded-xl transition"
                  >
                    <PlusCircle className="w-4 h-4" aria-hidden="true" />
                    <span>{t('rl_tab_post')}</span>
                  </button>
                  {(originFilter || destFilter || vehicleFilter || urgentOnly) && (
                    <button
                      type="button"
                      onClick={() => {
                        setOriginFilter('');
                        setDestFilter('');
                        setVehicleFilter('');
                        setUrgentOnly(false);
                        loadTrucks({ origin: '', destination: '', vehicleType: '', urgent: false });
                      }}
                      className="text-sm font-semibold text-brand-black hover:underline underline-offset-2"
                    >
                      Reset filters
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {trucks.map((truck) => {
                  const isMine = user && Number(truck.owner_user_id) === Number(user.id);
                  return (
                    <article
                      key={truck.id}
                      className="bg-white rounded-3xl border border-black/10 p-5 sm:p-6 flex flex-col justify-between gap-4 hover:border-brand-yellow/80 transition-colors"
                    >
                      <div className="space-y-3">
                        {/* Unboxed Metadata Line */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                          <span className="font-semibold text-brand-black">
                            {truck.vehicle_label}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{truck.capacity_tons} MT</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-brand-black">{truck.truck_number}</span>
                          {truck.is_urgent_empty && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-bold text-danger">
                                {t('rl_urgent_tag')}
                              </span>
                            </>
                          )}
                        </div>

                        {/* Route Heading */}
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <h2 className="font-display font-extrabold text-xl text-brand-black">
                            {truck.origin_city}
                          </h2>
                          <ArrowRight className="w-5 h-5 text-brand-yellow shrink-0" aria-hidden="true" />
                          <h2 className="font-display font-extrabold text-xl text-brand-black">
                            {truck.destination_city}
                          </h2>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                            {t('rl_available')}: {formatShortDate(truck.available_from)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                            {truck.owner_name}
                            {truck.owner_verified ? ` (${t('rl_verified_owner')})` : ''}
                          </span>
                          {truck.active_offers_count > 0 && (
                            <span className="tabular-nums">
                              {truck.active_offers_count} {t('rl_offers_label')}
                            </span>
                          )}
                        </div>

                        {truck.notes && (
                          <p className="text-xs text-muted leading-relaxed">{truck.notes}</p>
                        )}
                      </div>

                      {/* Pricing & Savings Breakdown */}
                      <div className="pt-4 border-t border-black/8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                        <div className="grid grid-cols-3 gap-3 text-left">
                          <div>
                            <p className="text-[11px] text-muted">{t('rl_market_rate')}</p>
                            <p className="text-sm font-semibold text-muted line-through tabular-nums">
                              {formatInr(truck.standard_market_rate)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-muted">{t('rl_return_rate')}</p>
                            <p className="font-display font-extrabold text-lg text-brand-black tabular-nums leading-tight">
                              {formatInr(truck.current_ask_rate)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-success font-semibold">{t('rl_you_save')}</p>
                            <p className="font-display font-bold text-sm text-success tabular-nums leading-tight inline-flex items-center gap-1">
                              <TrendingDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              {truck.discount_pct}% ({formatInr(truck.savings_inr)})
                            </p>
                          </div>
                        </div>

                        {isMine ? (
                          <button
                            type="button"
                            onClick={() => switchTab('my')}
                            className="px-4 py-2.5 rounded-xl bg-surface-alt text-brand-black font-display font-bold text-xs whitespace-nowrap"
                          >
                            Manage Bids
                          </button>
                        ) : user ? (
                          <button
                            type="button"
                            onClick={() => openBidModal(truck)}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-yellow hover:brightness-95 text-[#15140F] font-display font-bold text-xs whitespace-nowrap transition"
                          >
                            <IndianRupee className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{t('rl_bid_btn')}</span>
                          </button>
                        ) : (
                          <Link
                            to="/login"
                            className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-brand-black text-white font-display font-bold text-xs whitespace-nowrap"
                          >
                            {t('nav_login')}
                          </Link>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ---------------- POST EMPTY RETURN TRUCK ---------------- */}
        {activeTab === 'post' && (
          <section className="max-w-3xl mx-auto bg-white rounded-3xl border border-black/10 p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="font-display font-extrabold text-2xl text-brand-black">
                {t('rl_post_title')}
              </h2>
              <p className="text-sm text-muted mt-1">{t('rl_post_desc')}</p>
            </div>

            {!user ? (
              <div className="rounded-2xl bg-surface-alt p-6 text-center space-y-3">
                <p className="text-sm font-semibold text-brand-black">
                  {t('rl_login_to_bid')}
                </p>
                <div className="flex items-center justify-center gap-3">
                  <Link
                    to="/login"
                    className="px-5 py-2.5 rounded-xl bg-brand-yellow text-[#15140F] font-display font-bold text-sm"
                  >
                    {t('nav_login')}
                  </Link>
                  <Link
                    to="/register"
                    className="px-5 py-2.5 rounded-xl border border-black/15 text-brand-black font-display font-bold text-sm"
                  >
                    {t('nav_register')}
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handlePostTruckSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-display font-bold text-brand-black mb-1.5">
                      {t('rl_vehicle_type')}
                    </label>
                    <select
                      value={postForm.vehicleType}
                      onChange={(e) => {
                        const selected = HEAVY_VEHICLES.find((v) => v.value === e.target.value);
                        setPostForm((prev) => ({
                          ...prev,
                          vehicleType: e.target.value,
                          capacityTons: selected ? String(selected.maxTons) : prev.capacityTons,
                        }));
                      }}
                      className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm text-brand-black outline-none border border-transparent focus:border-brand-yellow"
                    >
                      {HEAVY_VEHICLES.map((v) => (
                        <option key={v.value} value={v.value}>
                          {v.label} (up to {v.maxTons} MT)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-display font-bold text-brand-black mb-1.5">
                      {t('rl_truck_no')}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="UP53 AB 4580"
                      value={postForm.truckNumber}
                      onChange={(e) =>
                        setPostForm((prev) => ({ ...prev, truckNumber: e.target.value.toUpperCase() }))
                      }
                      className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-display font-bold text-brand-black mb-1.5">
                      {t('rl_origin_city')}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Bangalore"
                      value={postForm.originCity}
                      onChange={(e) =>
                        setPostForm((prev) => ({ ...prev, originCity: e.target.value }))
                      }
                      className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-display font-bold text-brand-black mb-1.5">
                      {t('rl_dest_city')}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Gorakhpur"
                      value={postForm.destinationCity}
                      onChange={(e) =>
                        setPostForm((prev) => ({ ...prev, destinationCity: e.target.value }))
                      }
                      className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-display font-bold text-brand-black mb-1.5">
                      {t('rl_capacity_tons')}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      max="60"
                      required
                      value={postForm.capacityTons}
                      onChange={(e) =>
                        setPostForm((prev) => ({ ...prev, capacityTons: e.target.value }))
                      }
                      className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm text-brand-black tabular-nums outline-none border border-transparent focus:border-brand-yellow"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-display font-bold text-brand-black mb-1.5">
                      {t('rl_avail_date')}
                    </label>
                    <input
                      type="date"
                      required
                      value={postForm.availableFrom}
                      onChange={(e) =>
                        setPostForm((prev) => ({ ...prev, availableFrom: e.target.value }))
                      }
                      className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm text-brand-black outline-none border border-transparent focus:border-brand-yellow"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-display font-bold text-brand-black mb-1.5">
                      {t('rl_standard_rate')}
                    </label>
                    <input
                      type="number"
                      min="1000"
                      required
                      value={postForm.standardMarketRate}
                      onChange={(e) =>
                        setPostForm((prev) => ({ ...prev, standardMarketRate: e.target.value }))
                      }
                      className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm text-brand-black tabular-nums outline-none border border-transparent focus:border-brand-yellow"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-display font-bold text-brand-black mb-1.5">
                      {t('rl_ask_rate')}
                    </label>
                    <input
                      type="number"
                      min="500"
                      required
                      value={postForm.currentAskRate}
                      onChange={(e) =>
                        setPostForm((prev) => ({ ...prev, currentAskRate: e.target.value }))
                      }
                      className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm text-brand-black tabular-nums outline-none border border-transparent focus:border-brand-yellow"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-display font-bold text-brand-black mb-1.5">
                      {t('rl_min_rate')}
                    </label>
                    <input
                      type="number"
                      min="500"
                      required
                      value={postForm.minExpectedRate}
                      onChange={(e) =>
                        setPostForm((prev) => ({ ...prev, minExpectedRate: e.target.value }))
                      }
                      className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm text-brand-black tabular-nums outline-none border border-transparent focus:border-brand-yellow"
                    />
                  </div>
                </div>

                {/* Live Discount Preview */}
                {postSavingPreview > 0 && (
                  <div className="rounded-2xl bg-success/10 px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-success">
                      {t('rl_profit_preview')} ({postDiscountPct}% lower than normal market rate)
                    </span>
                    <span className="font-display font-extrabold text-sm text-success tabular-nums">
                      {formatInr(postSavingPreview)} saved
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-display font-bold text-brand-black mb-1.5">
                    {t('rl_notes_label')}
                  </label>
                  <textarea
                    rows="2"
                    placeholder="e.g. Empty trailer ready near Peenya Industrial Area. Tarpaulin available."
                    value={postForm.notes}
                    onChange={(e) => setPostForm((prev) => ({ ...prev, notes: e.target.value }))}
                    className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-brand-black cursor-pointer">
                  <input
                    type="checkbox"
                    checked={postForm.isUrgentEmpty}
                    onChange={(e) =>
                      setPostForm((prev) => ({ ...prev, isUrgentEmpty: e.target.checked }))
                    }
                    className="rounded accent-brand-yellow w-4 h-4"
                  />
                  <span>{t('rl_urgent_check')}</span>
                </label>

                {postError && (
                  <p className="text-xs font-medium text-danger">{postError}</p>
                )}
                {postFeedback && (
                  <p className="text-xs font-semibold text-success inline-flex items-center gap-1">
                    <Check className="w-4 h-4" /> {postFeedback}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={postBusy}
                  className="w-full inline-flex items-center justify-center gap-2 bg-brand-yellow hover:brightness-95 text-[#15140F] font-display font-bold text-sm px-6 py-3.5 rounded-2xl transition disabled:opacity-50"
                >
                  {postBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{t('rl_post_submit')}</span>
                </button>
              </form>
            )}
          </section>
        )}

        {/* ---------------- MY DEALS & OFFERS ---------------- */}
        {activeTab === 'my' && (
          <div className="space-y-6">
            {!user ? (
              <div className="bg-white rounded-3xl border border-black/10 p-10 text-center space-y-3">
                <p className="text-sm font-semibold text-brand-black">{t('rl_login_to_bid')}</p>
                <Link
                  to="/login"
                  className="inline-flex px-5 py-2.5 rounded-xl bg-brand-yellow text-[#15140F] font-display font-bold text-sm"
                >
                  {t('nav_login')}
                </Link>
              </div>
            ) : (
              <>
                {myError && (
                  <div className="rounded-2xl bg-danger/10 text-danger px-4 py-3 text-sm font-medium">
                    {myError}
                  </div>
                )}
                {myMessage && (
                  <div className="rounded-2xl bg-success/10 text-success px-4 py-3 text-sm font-semibold">
                    {myMessage}
                  </div>
                )}

                {loadingMy ? (
                  <div className="flex items-center justify-center py-12 text-muted gap-2 text-sm">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Loading your deals...</span>
                  </div>
                ) : (
                  <div className="space-y-8">
                    {/* My Posted Trucks & Incoming Bids */}
                    <section className="space-y-4">
                      <h2 className="font-display font-extrabold text-xl text-brand-black">
                        {t('rl_my_trucks_title')} ({myTrucks.length})
                      </h2>

                      {myTrucks.length === 0 ? (
                        <p className="text-sm text-muted bg-white rounded-2xl border border-black/8 p-5">
                          No return trucks posted yet.
                        </p>
                      ) : (
                        <div className="space-y-4">
                          {myTrucks.map((truck) => (
                            <div
                              key={truck.id}
                              className="bg-white rounded-3xl border border-black/10 p-5 sm:p-6 space-y-4"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <p className="text-xs text-muted">
                                    {truck.vehicle_label} · {truck.truck_number} · {truck.capacity_tons} MT ·{' '}
                                    <span className="capitalize font-semibold text-brand-black">
                                      {truck.status}
                                    </span>
                                  </p>
                                  <h3 className="font-display font-extrabold text-lg text-brand-black mt-1">
                                    {truck.origin_city} → {truck.destination_city}
                                  </h3>
                                  <p className="text-xs text-muted mt-0.5 tabular-nums">
                                    Market {formatInr(truck.standard_market_rate)} · Ask{' '}
                                    {formatInr(truck.current_ask_rate)} · Min (Private){' '}
                                    {formatInr(truck.min_expected_rate)}
                                  </p>
                                </div>

                                {truck.status === 'open' && (
                                  <button
                                    type="button"
                                    onClick={() => handleCloseListing(truck.id)}
                                    className="text-xs font-semibold text-danger hover:underline underline-offset-2"
                                  >
                                    Close Listing
                                  </button>
                                )}
                              </div>

                              {truck.offers?.length > 0 ? (
                                <div className="divide-y divide-black/6 border-t border-black/6 pt-2">
                                  {truck.offers.map((offer) => (
                                    <div
                                      key={offer.id}
                                      className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                                    >
                                      <div className="space-y-1 min-w-0">
                                        <p className="font-display font-bold text-sm text-brand-black">
                                          {offer.company_name} — {formatInr(offer.offered_rate)}{' '}
                                          <span className="text-xs font-normal text-muted capitalize">
                                            ({offer.status}
                                            {offer.counter_rate
                                              ? ` · Counter ${formatInr(offer.counter_rate)}`
                                              : ''}
                                            )
                                          </span>
                                        </p>
                                        <p className="text-xs text-muted">
                                          {offer.goods_description} · {offer.weight_tons} MT
                                          {offer.message ? ` · "${offer.message}"` : ''}
                                        </p>
                                        {offer.status === 'accepted' && offer.shipper_phone && (
                                          <p className="text-xs font-semibold text-success inline-flex items-center gap-1">
                                            <Phone className="w-3.5 h-3.5" />
                                            {t('rl_contact_unlocked')}: {offer.shipper_phone}
                                          </p>
                                        )}
                                      </div>

                                      {['pending', 'countered'].includes(offer.status) &&
                                        truck.status === 'open' && (
                                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                                            <input
                                              type="number"
                                              placeholder="Counter ₹"
                                              value={counterDrafts[offer.id] ?? ''}
                                              onChange={(e) =>
                                                setCounterDrafts((prev) => ({
                                                  ...prev,
                                                  [offer.id]: e.target.value,
                                                }))
                                              }
                                              className="w-28 bg-surface-alt rounded-xl px-3 py-1.5 text-xs tabular-nums outline-none border border-transparent focus:border-brand-yellow"
                                            />
                                            <button
                                              type="button"
                                              disabled={
                                                busyOfferId === offer.id || !counterDrafts[offer.id]
                                              }
                                              onClick={() =>
                                                handleOfferAction(
                                                  offer.id,
                                                  'counter',
                                                  counterDrafts[offer.id]
                                                )
                                              }
                                              className="px-3 py-1.5 rounded-xl border border-black/15 text-xs font-semibold text-brand-black hover:bg-surface-alt disabled:opacity-40"
                                            >
                                              {t('rl_counter')}
                                            </button>
                                            <button
                                              type="button"
                                              disabled={busyOfferId === offer.id}
                                              onClick={() => handleOfferAction(offer.id, 'accept')}
                                              className="px-3.5 py-1.5 rounded-xl bg-brand-yellow text-[#15140F] font-display font-bold text-xs disabled:opacity-50"
                                            >
                                              {t('rl_accept')}
                                            </button>
                                            <button
                                              type="button"
                                              disabled={busyOfferId === offer.id}
                                              onClick={() => handleOfferAction(offer.id, 'reject')}
                                              className="px-3 py-1.5 rounded-xl text-danger text-xs font-semibold hover:bg-danger/10 disabled:opacity-50"
                                            >
                                              {t('rl_reject')}
                                            </button>
                                          </div>
                                        )}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs text-muted border-t border-black/6 pt-3">
                                  Waiting for transport companies to send offers.
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    {/* My Sent Offers */}
                    <section className="space-y-4">
                      <h2 className="font-display font-extrabold text-xl text-brand-black">
                        {t('rl_my_offers_title')} ({myOffers.length})
                      </h2>

                      {myOffers.length === 0 ? (
                        <p className="text-sm text-muted bg-white rounded-2xl border border-black/8 p-5">
                          No offers sent yet. Browse empty return trucks to save on freight.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {myOffers.map((offer) => (
                            <div
                              key={offer.id}
                              className="bg-white rounded-3xl border border-black/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                            >
                              <div className="space-y-1">
                                <p className="text-xs text-muted">
                                  {offer.vehicle_label} · {offer.truck_number} ·{' '}
                                  <span className="capitalize font-semibold text-brand-black">
                                    {offer.status}
                                  </span>
                                </p>
                                <h3 className="font-display font-extrabold text-base text-brand-black">
                                  {offer.origin_city} → {offer.destination_city}
                                </h3>
                                <p className="text-xs text-muted tabular-nums">
                                  Your Offer: <strong>{formatInr(offer.offered_rate)}</strong>
                                  {offer.counter_rate
                                    ? ` · Owner Counter: ${formatInr(offer.counter_rate)}`
                                    : ''}{' '}
                                  · Saving: <span className="text-success font-semibold">{formatInr(offer.savings_inr)}</span>
                                </p>
                                {offer.status === 'accepted' && offer.owner_phone && (
                                  <p className="text-xs font-semibold text-success inline-flex items-center gap-1">
                                    <Phone className="w-3.5 h-3.5" />
                                    {t('rl_contact_unlocked')}: {offer.owner_name} ({offer.owner_phone})
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {offer.status === 'countered' && offer.counter_rate && (
                                  <button
                                    type="button"
                                    disabled={busyOfferId === offer.id}
                                    onClick={() => handleOfferAction(offer.id, 'accept_counter')}
                                    className="px-4 py-2 rounded-xl bg-brand-yellow text-[#15140F] font-display font-bold text-xs whitespace-nowrap"
                                  >
                                    {t('rl_accept_counter')} ({formatInr(offer.counter_rate)})
                                  </button>
                                )}
                                {['pending', 'countered'].includes(offer.status) && (
                                  <button
                                    type="button"
                                    disabled={busyOfferId === offer.id}
                                    onClick={() => handleOfferAction(offer.id, 'withdraw')}
                                    className="px-3 py-2 rounded-xl text-danger text-xs font-semibold hover:bg-danger/10"
                                  >
                                    {t('rl_withdraw')}
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Discount Offer / Bid Modal */}
      {biddingTruck && (
        <div
          className="fixed inset-0 z-[1500] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Send discount return-load offer"
        >
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-black/10 p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] max-h-[90dvh] overflow-y-auto space-y-4 shadow-2xl">
            <div className="w-10 h-1.5 rounded-full bg-black/15 dark:bg-white/20 mx-auto sm:hidden -mt-1 mb-1" aria-hidden="true" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-muted">
                  {biddingTruck.vehicle_label} · {biddingTruck.capacity_tons} MT
                </p>
                <h2 className="font-display font-extrabold text-xl text-brand-black">
                  {biddingTruck.origin_city} → {biddingTruck.destination_city}
                </h2>
                <p className="text-xs text-muted tabular-nums mt-0.5">
                  Market {formatInr(biddingTruck.standard_market_rate)} · Return Ask{' '}
                  {formatInr(biddingTruck.current_ask_rate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBiddingTruck(null)}
                aria-label={t('rl_close_btn')}
                className="w-10 h-10 -mr-1 -mt-1 rounded-xl hover:bg-surface-alt flex items-center justify-center text-muted shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleOfferSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-display font-bold text-brand-black mb-1">
                  {t('rl_offer_company')}
                </label>
                <input
                  type="text"
                  required
                  value={offerForm.companyName}
                  onChange={(e) =>
                    setOfferForm((prev) => ({ ...prev, companyName: e.target.value }))
                  }
                  className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm text-brand-black outline-none border border-transparent focus:border-brand-yellow"
                />
              </div>

              <div>
                <label className="block text-xs font-display font-bold text-brand-black mb-1">
                  {t('rl_offer_goods')}
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. FMCG cartons, steel coils, plywood"
                  value={offerForm.goodsDescription}
                  onChange={(e) =>
                    setOfferForm((prev) => ({ ...prev, goodsDescription: e.target.value }))
                  }
                  className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm text-brand-black outline-none border border-transparent focus:border-brand-yellow"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-display font-bold text-brand-black mb-1">
                    {t('rl_offer_weight')}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max={biddingTruck.capacity_tons}
                    required
                    value={offerForm.weightTons}
                    onChange={(e) =>
                      setOfferForm((prev) => ({ ...prev, weightTons: e.target.value }))
                    }
                    className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm tabular-nums text-brand-black outline-none border border-transparent focus:border-brand-yellow"
                  />
                </div>
                <div>
                  <label className="block text-xs font-display font-bold text-brand-black mb-1">
                    {t('rl_offer_rate')}
                  </label>
                  <input
                    type="number"
                    min="500"
                    required
                    value={offerForm.offeredRate}
                    onChange={(e) =>
                      setOfferForm((prev) => ({ ...prev, offeredRate: e.target.value }))
                    }
                    className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm tabular-nums text-brand-black outline-none border border-transparent focus:border-brand-yellow"
                  />
                </div>
              </div>

              {Number(offerForm.offeredRate) > 0 &&
                Number(offerForm.offeredRate) < biddingTruck.standard_market_rate && (
                  <p className="text-xs font-semibold text-success bg-success/10 rounded-xl px-3.5 py-2 tabular-nums">
                    {t('rl_profit_preview')}:{' '}
                    {formatInr(biddingTruck.standard_market_rate - Number(offerForm.offeredRate))}{' '}
                    (
                    {Math.round(
                      ((biddingTruck.standard_market_rate - Number(offerForm.offeredRate)) /
                        biddingTruck.standard_market_rate) *
                        100
                    )}
                    % saved vs market)
                  </p>
                )}

              <div>
                <label className="block text-xs font-display font-bold text-brand-black mb-1">
                  {t('rl_offer_note')}
                </label>
                <input
                  type="text"
                  placeholder="Optional loading point / advance info"
                  value={offerForm.message}
                  onChange={(e) =>
                    setOfferForm((prev) => ({ ...prev, message: e.target.value }))
                  }
                  className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-sm text-brand-black outline-none border border-transparent focus:border-brand-yellow"
                />
              </div>

              {offerError && <p className="text-xs font-medium text-danger">{offerError}</p>}
              {offerFeedback && (
                <p className="text-xs font-semibold text-success inline-flex items-center gap-1">
                  <Check className="w-4 h-4" /> {offerFeedback}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBiddingTruck(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-muted hover:text-brand-black"
                >
                  {t('rl_close_btn')}
                </button>
                <button
                  type="submit"
                  disabled={offerBusy}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-yellow hover:brightness-95 text-[#15140F] font-display font-bold text-sm disabled:opacity-50"
                >
                  {offerBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{t('rl_offer_submit')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
