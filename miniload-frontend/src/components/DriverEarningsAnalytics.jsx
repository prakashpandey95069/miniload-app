import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  Pencil,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  getDriverAnalytics,
  updateDriverShiftGoal,
} from '../services/bookingService';

const formatInr = (val) => `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;

export default function DriverEarningsAnalytics({ refreshTrigger = 0 }) {
  const [days, setDays] = useState(7);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeBarIdx, setActiveBarIdx] = useState(null);

  // Shift goal inline editor
  const [editingGoal, setEditingGoal] = useState(false);
  const [targetInrInput, setTargetInrInput] = useState('1500');
  const [targetTripsInput, setTargetTripsInput] = useState('5');
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalFeedback, setGoalFeedback] = useState('');

  const loadAnalytics = useCallback(async (rangeDays) => {
    try {
      setLoading(true);
      setError('');
      const res = await getDriverAnalytics(rangeDays);
      setData(res);
      setActiveBarIdx(null);
      if (res?.goal) {
        setTargetInrInput(String(res.goal.dailyTargetInr || 1500));
        setTargetTripsInput(String(res.goal.dailyTripsTarget || 5));
      }
    } catch (err) {
      setError(err.message || 'Unable to load earnings analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics(days);
  }, [days, refreshTrigger, loadAnalytics]);

  const handleSaveGoal = async (e) => {
    e.preventDefault();
    setSavingGoal(true);
    setGoalFeedback('');
    try {
      const res = await updateDriverShiftGoal({
        dailyTargetInr: Number(targetInrInput),
        dailyTripsTarget: Number(targetTripsInput),
      });
      if (res?.goal) {
        setData((prev) => {
          if (!prev) return prev;
          const todayEarn = Number(prev.today?.earnings) || 0;
          const nextTarget = Number(res.goal.dailyTargetInr) || 1500;
          return {
            ...prev,
            goal: res.goal,
            today: {
              ...prev.today,
              remainingInr: Math.max(0, nextTarget - todayEarn),
              progressPct: Math.min(100, Math.round((todayEarn / Math.max(1, nextTarget)) * 100)),
            },
          };
        });
      }
      setEditingGoal(false);
      setGoalFeedback('Daily shift goal updated.');
      setTimeout(() => setGoalFeedback(''), 3000);
    } catch (err) {
      setGoalFeedback(err.message || 'Could not update shift goal.');
    } finally {
      setSavingGoal(false);
    }
  };

  const series = useMemo(() => (Array.isArray(data?.series) ? data.series : []), [data]);

  const maxEarnings = useMemo(() => {
    const rawMax = series.reduce((m, item) => Math.max(m, Number(item.earnings) || 0), 0);
    return Math.max(500, Math.ceil(rawMax / 250) * 250);
  }, [series]);

  const inspectedItem =
    activeBarIdx !== null && series[activeBarIdx]
      ? series[activeBarIdx]
      : series.length > 0
        ? series[series.length - 1]
        : null;

  // Progress ring math
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const progressPct = Number(data?.today?.progressPct) || 0;
  const ringOffset = ringCircumference * (1 - Math.min(100, Math.max(0, progressPct)) / 100);

  return (
    <section className="bg-white rounded-3xl border border-black/8 p-5 space-y-5">
      {/* Header & Range Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display font-bold text-base text-brand-black flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-brand-yellow" />
            Earnings &amp; Daily Shift Goal
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Net driver share ({Math.round((data?.commissionRate ?? 0.85) * 100)}% of fare) tracked daily
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Earnings timeframe"
          className="inline-flex items-center p-1 bg-surface-alt rounded-xl border border-black/6 self-start sm:self-auto"
        >
          {[7, 30].map((range) => (
            <button
              key={range}
              type="button"
              role="tab"
              aria-selected={days === range}
              onClick={() => setDays(range)}
              className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold transition whitespace-nowrap ${
                days === range
                  ? 'bg-brand-black text-white'
                  : 'text-muted hover:text-brand-black'
              }`}
            >
              {range} Days
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="bg-danger/10 border border-danger/20 rounded-2xl px-4 py-3 text-xs text-danger flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="py-10 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-muted mx-auto" />
        </div>
      ) : data ? (
        <>
          {/* Daily Shift Goal Row */}
          <div className="bg-surface-alt/70 rounded-2xl border border-black/6 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {/* SVG Ring */}
              <div className="relative w-24 h-24 shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 96 96">
                  <circle
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    className="text-black/8 dark:text-white/12"
                  />
                  <circle
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    fill="none"
                    stroke="#FFC900"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-500"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display font-extrabold text-base text-brand-black tabular-nums leading-none">
                    {progressPct}%
                  </span>
                  <span className="text-[10px] text-muted mt-0.5">Today</span>
                </div>
              </div>

              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-display font-bold text-brand-black">
                  <Target className="w-3.5 h-3.5 text-brand-yellow shrink-0" />
                  <span>Today&apos;s Shift Progress</span>
                </div>
                <p className="font-display font-extrabold text-xl text-brand-black tabular-nums">
                  {formatInr(data.today?.earnings)}
                  <span className="text-xs font-semibold text-muted ml-1.5">
                    / {formatInr(data.goal?.dailyTargetInr)} goal
                  </span>
                </p>
                <p className="text-xs text-muted tabular-nums">
                  {data.today?.trips || 0} of {data.goal?.dailyTripsTarget || 5} trips completed
                  {' · '}
                  {data.today?.remainingInr > 0
                    ? `${formatInr(data.today.remainingInr)} to reach goal`
                    : 'Daily target reached'}
                </p>
              </div>
            </div>

            {!editingGoal && (
              <button
                type="button"
                onClick={() => setEditingGoal(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-black/10 hover:border-brand-black/30 text-xs font-display font-bold text-brand-black transition self-start sm:self-center shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Goal
              </button>
            )}
          </div>

          {/* Inline Goal Editor */}
          {editingGoal && (
            <form
              onSubmit={handleSaveGoal}
              className="bg-surface-alt rounded-2xl border border-black/8 p-4 space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="driver-goal-inr"
                    className="block text-xs font-semibold text-brand-black mb-1"
                  >
                    Daily Earnings Target (₹)
                  </label>
                  <input
                    id="driver-goal-inr"
                    type="number"
                    min={200}
                    max={50000}
                    step={50}
                    value={targetInrInput}
                    onChange={(e) => setTargetInrInput(e.target.value)}
                    className="w-full bg-white rounded-xl px-3 py-2 text-sm font-bold text-brand-black border border-black/10 outline-none focus:border-brand-yellow tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="driver-goal-trips"
                    className="block text-xs font-semibold text-brand-black mb-1"
                  >
                    Daily Trips Target
                  </label>
                  <input
                    id="driver-goal-trips"
                    type="number"
                    min={1}
                    max={50}
                    value={targetTripsInput}
                    onChange={(e) => setTargetTripsInput(e.target.value)}
                    className="w-full bg-white rounded-xl px-3 py-2 text-sm font-bold text-brand-black border border-black/10 outline-none focus:border-brand-yellow tabular-nums"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingGoal(false)}
                  className="px-3 py-2 text-xs font-semibold text-muted hover:text-brand-black"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingGoal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-black text-white text-xs font-display font-bold disabled:opacity-50"
                >
                  {savingGoal ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  Save Target
                </button>
              </div>
            </form>
          )}

          {goalFeedback && (
            <p className="text-xs font-medium text-success">{goalFeedback}</p>
          )}

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-surface-alt/60 rounded-2xl p-3">
              <p className="text-[11px] text-muted">{days}-Day Net</p>
              <p className="font-display font-extrabold text-base sm:text-lg text-brand-black tabular-nums mt-0.5">
                {formatInr(data.summary?.periodEarnings)}
              </p>
            </div>
            <div className="bg-surface-alt/60 rounded-2xl p-3">
              <p className="text-[11px] text-muted">Completed Trips</p>
              <p className="font-display font-extrabold text-base sm:text-lg text-brand-black tabular-nums mt-0.5">
                {data.summary?.periodTrips || 0}
              </p>
            </div>
            <div className="bg-surface-alt/60 rounded-2xl p-3">
              <p className="text-[11px] text-muted">Avg / Trip</p>
              <p className="font-display font-extrabold text-base sm:text-lg text-brand-black tabular-nums mt-0.5">
                {formatInr(data.summary?.avgPerTrip)}
              </p>
            </div>
          </div>

          {/* Interactive Responsive SVG Bar Chart */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-brand-black">
                {inspectedItem ? inspectedItem.label : 'Daily Trend'}
              </span>
              {inspectedItem && (
                <span className="font-display font-bold text-brand-black tabular-nums">
                  {formatInr(inspectedItem.earnings)} · {inspectedItem.trips}{' '}
                  {inspectedItem.trips === 1 ? 'trip' : 'trips'}
                </span>
              )}
            </div>

            <div className="w-full overflow-hidden">
              <svg
                viewBox="0 0 560 175"
                className="w-full h-44 select-none"
                role="img"
                aria-label={`${days}-day driver earnings chart`}
              >
                {/* Horizontal gridlines */}
                {[0, 0.5, 1].map((ratio) => {
                  const y = 142 - ratio * 116;
                  return (
                    <g key={ratio}>
                      <line
                        x1="44"
                        y1={y}
                        x2="552"
                        y2={y}
                        stroke="currentColor"
                        strokeOpacity="0.1"
                        strokeDasharray={ratio === 0 ? undefined : '3 4'}
                      />
                      <text
                        x="38"
                        y={y + 3}
                        textAnchor="end"
                        className="fill-current text-muted text-[9px] tabular-nums"
                        fill="currentColor"
                        opacity="0.65"
                      >
                        {ratio === 0 ? '₹0' : `₹${Math.round(maxEarnings * ratio)}`}
                      </text>
                    </g>
                  );
                })}

                {/* Bars */}
                {series.map((item, idx) => {
                  const chartWidth = 504;
                  const slot = chartWidth / Math.max(1, series.length);
                  const barWidth = Math.max(6, Math.min(34, slot * 0.62));
                  const x = 46 + idx * slot + (slot - barWidth) / 2;
                  const barHeight = Math.max(
                    item.earnings > 0 ? 6 : 2,
                    (Number(item.earnings) / maxEarnings) * 116
                  );
                  const y = 142 - barHeight;
                  const isToday = idx === series.length - 1;
                  const isSelected = activeBarIdx === idx || (activeBarIdx === null && isToday);
                  const showLabel =
                    series.length <= 7 || idx === 0 || idx === series.length - 1 || idx % 5 === 0;

                  return (
                    <g
                      key={item.date}
                      onMouseEnter={() => setActiveBarIdx(idx)}
                      onClick={() => setActiveBarIdx(idx)}
                      className="cursor-pointer"
                    >
                      {/* Invisible full-height hit area for easy touch tapping */}
                      <rect
                        x={46 + idx * slot}
                        y="18"
                        width={slot}
                        height="130"
                        fill="transparent"
                      />
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        rx={Math.min(6, barWidth / 2)}
                        fill={
                          isSelected
                            ? '#FFC900'
                            : item.earnings > 0
                              ? '#15140F'
                              : '#D5D2CA'
                        }
                        fillOpacity={isSelected ? 1 : item.earnings > 0 ? 0.78 : 0.45}
                      />
                      {showLabel && (
                        <text
                          x={x + barWidth / 2}
                          y="162"
                          textAnchor="middle"
                          fontSize="10"
                          fill="currentColor"
                          opacity={isSelected ? 0.95 : 0.6}
                          fontWeight={isSelected ? '700' : '500'}
                        >
                          {series.length <= 7 ? item.shortDay : item.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
