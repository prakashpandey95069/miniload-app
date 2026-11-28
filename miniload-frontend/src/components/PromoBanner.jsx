import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Sparkles,
  Tag,
  X,
} from "lucide-react";

const PROMO_DISMISSED_KEY = "miniload_promo_banner_dismissed";

const PROMO_OFFERS = [
  {
    id: "first-ride",
    kicker: "First-Time User Offer",
    highlight: "25% OFF",
    headline: "up to ₹150 off your first mini-truck booking",
    subtext: "Valid on E-Rickshaw Loader, Tata Ace & Pickup 8ft.",
    code: "FIRSTLOAD",
    icon: Tag,
  },
  {
    id: "festive-rates",
    kicker: "Festive Season Rates",
    highlight: "₹100 OFF",
    headline: "zero festive surge on home shifting & shop stock",
    subtext: "Flat savings on verified bookings above ₹399 this week.",
    code: "FESTIVE100",
    icon: Sparkles,
  },
];

export default function PromoBanner({ onBookNow }) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(PROMO_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedCode, setCopiedCode] = useState("");
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (dismissed || paused) return undefined;
    const interval = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % PROMO_OFFERS.length);
    }, 7000);
    return () => clearInterval(interval);
  }, [dismissed, paused]);

  if (dismissed) return null;

  const offer = PROMO_OFFERS[activeIndex];
  const OfferIcon = offer.icon;

  const handleCopyCode = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(offer.code);
      } else {
        const tempInput = document.createElement("input");
        tempInput.value = offer.code;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand("copy");
        document.body.removeChild(tempInput);
      }
      setCopiedCode(offer.code);
      setTimeout(() => {
        setCopiedCode((current) => (current === offer.code ? "" : current));
      }, 2400);
    } catch {
      setCopiedCode(offer.code);
      setTimeout(() => setCopiedCode(""), 2400);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(PROMO_DISMISSED_KEY, "1");
    } catch {
      // ignore storage errors
    }
  };

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + PROMO_OFFERS.length) % PROMO_OFFERS.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % PROMO_OFFERS.length);
  };

  return (
    <section
      aria-label="Promotional offers"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="bg-brand-black text-white border-b border-brand-yellow/20"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-3 sm:py-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Left: Offer Message */}
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-brand-yellow text-brand-black flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
              <OfferIcon className="w-4 h-4" aria-hidden="true" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-[11px] font-display font-bold uppercase tracking-wider text-brand-yellow">
                  {offer.kicker}
                </span>
                <span className="text-white/30 hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <p className="text-sm font-display font-bold text-white leading-snug">
                  <span className="text-brand-yellow tabular-nums">{offer.highlight}</span>{" "}
                  {offer.headline}
                </p>
              </div>
              <p className="text-xs text-white/70 mt-0.5 leading-snug">
                {offer.subtext}
              </p>
            </div>
          </div>

          {/* Right: Copyable Code + CTA + Controls */}
          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2 sm:gap-2.5 shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                aria-label={`Copy promo code ${offer.code}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-dashed border-brand-yellow/60 text-xs font-mono font-bold tracking-wider text-brand-yellow transition whitespace-nowrap"
              >
                <span>{offer.code}</span>
                {copiedCode === offer.code ? (
                  <span className="inline-flex items-center gap-1 text-white font-body font-semibold tracking-normal">
                    <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                    Copied
                  </span>
                ) : (
                  <Copy className="w-3.5 h-3.5 text-white/70" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={onBookNow}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand-yellow hover:brightness-95 text-brand-black font-display font-bold text-xs transition whitespace-nowrap"
              >
                Book Now
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-1 pl-1 border-l border-white/15">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous offer"
                className="w-7 h-7 rounded-lg text-white/70 hover:text-white hover:bg-white/10 inline-flex items-center justify-center transition"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="text-[11px] font-medium text-white/60 tabular-nums px-0.5 select-none">
                {activeIndex + 1}/{PROMO_OFFERS.length}
              </span>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next offer"
                className="w-7 h-7 rounded-lg text-white/70 hover:text-white hover:bg-white/10 inline-flex items-center justify-center transition"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Dismiss promotional banner"
                className="w-7 h-7 rounded-lg text-white/60 hover:text-white hover:bg-white/10 inline-flex items-center justify-center transition ml-0.5"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
