import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck, Truck, MapPin } from "lucide-react";
import FeaturesSection from "../components/FeaturesSection";
import FaqSection from "../components/FaqSection";

const FLEET = [
  {
    name: "E-Rickshaw Loader",
    capacity: "Up to 300 kg",
    fare: "From ₹150",
    useCase: "Cartons, groceries, and short shop-to-shop runs.",
    image: "/images/vehicle-erickshaw.jpg",
  },
  {
    name: "Tata Ace (Chota Hathi)",
    capacity: "Up to 750 kg",
    fare: "From ₹250",
    useCase: "Furniture, appliances, and home or office shifting.",
    image: "/images/vehicle-tata-ace.jpg",
  },
  {
    name: "Pickup 8ft Truck",
    capacity: "Up to 1,200 kg",
    fare: "From ₹400",
    useCase: "Wholesale stock, heavy machinery, and bulky cargo.",
    image: "/images/vehicle-pickup-8ft.jpg",
  },
];

export default function About() {
  return (
    <main className="min-h-screen bg-surface font-body">
      {/* Intro */}
      <section className="bg-white border-b border-black/6 px-5 sm:px-8 py-14 sm:py-20">
        <div className="max-w-5xl mx-auto">
          <p className="text-sm font-medium text-muted">About MiniLoad</p>
          <h1 className="mt-3 font-display font-extrabold text-3xl sm:text-5xl text-brand-black tracking-tight leading-[1.08] max-w-3xl text-balance">
            Simple, honest local transport for businesses and homes.
          </h1>
          <p className="mt-5 text-base sm:text-lg text-muted leading-relaxed max-w-2xl">
            MiniLoad connects customers directly with verified mini-truck and loader drivers
            nearby—replacing endless phone calls and price haggling with upfront fares, OTP
            safety, and live route tracking.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              to="/booking"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-brand-yellow hover:brightness-95 text-[#15140F] font-display font-bold text-sm sm:text-base transition"
            >
              <span>Book a vehicle</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl border border-black/12 text-brand-black font-display font-semibold text-sm hover:bg-surface-alt transition"
            >
              Drive with MiniLoad
            </Link>
          </div>
        </div>
      </section>

      {/* Why MiniLoad */}
      <FeaturesSection />

      {/* Fleet Lineup */}
      <section className="bg-white px-5 sm:px-8 py-16 sm:py-20 border-b border-black/6">
        <div className="max-w-5xl mx-auto">
          <div className="max-w-xl">
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-brand-black tracking-tight">
              Our fleet
            </h2>
            <p className="mt-2 text-sm sm:text-base text-muted">
              Right-sized vehicles for everything from single cartons to full commercial stock.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            {FLEET.map((v) => (
              <article
                key={v.name}
                className="rounded-3xl border border-black/8 overflow-hidden bg-surface flex flex-col"
              >
                <div className="aspect-[16/10] bg-surface-alt flex items-center justify-center overflow-hidden">
                  <img
                    src={v.image}
                    alt={v.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-display font-bold text-lg text-brand-black">
                      {v.name}
                    </h3>
                    <p className="mt-1 text-xs font-medium text-muted tabular-nums">
                      {v.capacity} · {v.fare}
                    </p>
                    <p className="mt-3 text-sm text-muted leading-relaxed">
                      {v.useCase}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Quick Trust Strip */}
      <section className="px-5 sm:px-8 py-14 sm:py-16">
        <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm text-muted">
          <div className="flex items-start gap-3">
            <Truck className="w-5 h-5 text-brand-black shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              <strong className="text-brand-black font-semibold block">Multi-stop trips</strong>
              Add up to 3 intermediate pickup or drop points in a single booking.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-brand-black shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              <strong className="text-brand-black font-semibold block">Safety first</strong>
              Masked phone numbers until pickup OTP and built-in emergency SOS alerts.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-brand-black shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              <strong className="text-brand-black font-semibold block">Shareable live tracking</strong>
              Send a read-only trip link to the receiver without needing an account.
            </p>
          </div>
        </div>
      </section>

      {/* Policies & Terms */}
      <section className="bg-white px-5 sm:px-8 py-14 sm:py-16 border-t border-black/6">
        <div className="max-w-5xl mx-auto">
          <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-brand-black tracking-tight">
            Cancellation, refunds &amp; claim policy
          </h2>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-muted leading-relaxed">
            <div className="rounded-2xl border border-black/8 bg-surface p-5 space-y-1.5">
              <h3 className="font-display font-bold text-brand-black">Late cancellation fee</h3>
              <p>
                Free cancellation before driver assignment. Cancelling after a driver accepts
                adds a ₹50 late-cancellation fee to your next trip (or deducts it from an online
                prepayment refund) to compensate the partner.
              </p>
            </div>
            <div className="rounded-2xl border border-black/8 bg-surface p-5 space-y-1.5">
              <h3 className="font-display font-bold text-brand-black">Online payments &amp; refunds</h3>
              <p>
                Online Razorpay payments are verified server-side via webhook. Cancelled prepaid
                bookings trigger an automatic refund (minus any applicable late-cancel fee).
              </p>
            </div>
            <div className="rounded-2xl border border-black/8 bg-surface p-5 space-y-1.5">
              <h3 className="font-display font-bold text-brand-black">Fragile cargo &amp; damage claims</h3>
              <p>
                Select fragile handling for delicate goods (matched to covered Tata Ace or 8ft
                Pickup trucks). Report any transit damage or billing issue within 48 hours via
                your booking history&apos;s support ticket button.
              </p>
            </div>
            <div className="rounded-2xl border border-black/8 bg-surface p-5 space-y-1.5">
              <h3 className="font-display font-bold text-brand-black">GST invoices &amp; driver payouts</h3>
              <p>
                Completed trips include a downloadable Tax Invoice (SAC 996511, 5% GST breakdown).
                Drivers keep 85% of trip fares (15% platform fee) with 1% TDS applied per
                submitted PAN details.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <FaqSection />
    </main>
  );
}
