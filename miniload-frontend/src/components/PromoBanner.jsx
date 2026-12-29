import React, { useState } from "react";
import { Check, Copy, X } from "lucide-react";

const PROMO_DISMISSED_KEY = "miniload_promo_banner_dismissed";
const ACTIVE_OFFER = {
  code: "FIRSTLOAD",
  text: "25% off your first booking (up to ₹150)",
};

export default function PromoBanner({ onBookNow }) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(PROMO_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [copied, setCopied] = useState(false);

  if (dismissed) return null;

  const handleCopyCode = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(ACTIVE_OFFER.code);
      } else {
        const tempInput = document.createElement("input");
        tempInput.value = ACTIVE_OFFER.code;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand("copy");
        document.body.removeChild(tempInput);
      }
    } catch {
      // still show brief confirmation feedback
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(PROMO_DISMISSED_KEY, "1");
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div
      role="region"
      aria-label="Promotional offer"
      className="bg-brand-black text-white"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-2 flex items-center justify-between gap-3">
        <div className="flex items-center justify-center sm:justify-start gap-2 sm:gap-3 min-w-0 flex-1 text-xs sm:text-[13px]">
          <button
            type="button"
            onClick={onBookNow}
            className="text-white/90 hover:text-white transition truncate text-left"
          >
            {ACTIVE_OFFER.text}
          </button>
          <span className="text-white/30 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <button
            type="button"
            onClick={handleCopyCode}
            aria-label={`Copy promo code ${ACTIVE_OFFER.code}`}
            className="inline-flex items-center gap-1 font-mono text-[11px] sm:text-xs font-semibold text-brand-yellow hover:underline underline-offset-2 whitespace-nowrap shrink-0"
          >
            <span>{ACTIVE_OFFER.code}</span>
            {copied ? (
              <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
            ) : (
              <Copy className="w-3 h-3 text-brand-yellow/80" aria-hidden="true" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss offer"
          className="w-7 h-7 -mr-1 rounded-lg text-white/60 hover:text-white hover:bg-white/10 inline-flex items-center justify-center transition shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
