import React from "react";
import { Navigation, ShieldCheck, IndianRupee, Truck } from "lucide-react";

const FEATURES = [
  {
    id: "tracking",
    index: "01",
    title: "Real-Time GPS Tracking",
    description:
      "Follow your goods from pickup to drop-off on a live map with turn-by-turn route ETAs and instant delivery status updates.",
    details: ["Live driver location", "Route ETA", "Instant status updates"],
    icon: Navigation,
    variant: "featured",
    span: "lg:col-span-7",
  },
  {
    id: "drivers",
    index: "02",
    title: "Reliable, Verified Drivers",
    description:
      "Every driver partner completes admin verification before going online, with direct phone contact and post-trip customer ratings.",
    details: ["Admin-approved drivers", "Direct call access"],
    icon: ShieldCheck,
    variant: "light",
    span: "lg:col-span-5",
  },
  {
    id: "pricing",
    index: "03",
    title: "Affordable, Upfront Pricing",
    description:
      "See your exact fare estimate before you confirm. Transparent weight-based rates starting at ₹150 with cash or UPI payment on delivery.",
    details: ["Starts at ₹150 base", "No hidden charges", "Cash or UPI"],
    icon: IndianRupee,
    variant: "tinted",
    span: "lg:col-span-5",
  },
  {
    id: "matching",
    index: "04",
    title: "Right-Sized Fleet Matching",
    description:
      "Get matched automatically to the best vehicle for your load—from E-Rickshaw Loaders to Tata Ace and 8ft Pickups—with dedicated fragile handling.",
    details: ["300 kg to 1,200 kg capacity", "Fragile-safe options"],
    icon: Truck,
    variant: "light",
    span: "lg:col-span-7",
  },
];

export default function FeaturesSection() {
  return (
    <section
      aria-labelledby="features-heading"
      className="px-4 sm:px-6 pt-6 pb-20 border-t border-black/6"
    >
      <div className="max-w-6xl mx-auto">
        <div className="max-w-2xl mb-10">
          <p className="font-display font-semibold text-sm text-muted">
            Why MiniLoad
          </p>
          <h2
            id="features-heading"
            className="mt-2 font-display font-extrabold text-2xl sm:text-3xl lg:text-4xl text-brand-black tracking-tight text-balance"
          >
            Built for dependable local deliveries, from small cartons to full loads.
          </h2>
          <p className="mt-3 text-muted text-sm sm:text-base leading-relaxed">
            Clear pricing, verified local drivers, and live visibility on every trip.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            const isFeatured = feature.variant === "featured";
            const isTinted = feature.variant === "tinted";

            const cardClasses = isFeatured
              ? "bg-brand-black text-white border-brand-black"
              : isTinted
              ? "bg-surface-alt text-brand-black border-black/8"
              : "bg-white text-brand-black border-black/8";

            const iconWrapClasses = isFeatured
              ? "bg-brand-yellow text-brand-black"
              : "bg-brand-black text-brand-yellow";

            const descClasses = isFeatured ? "text-white/75" : "text-muted";
            const metaClasses = isFeatured ? "text-white/60" : "text-muted";
            const dividerClasses = isFeatured
              ? "border-white/12"
              : "border-black/8";
            const indexClasses = isFeatured
              ? "text-brand-yellow/90"
              : "text-muted";

            return (
              <article
                key={feature.id}
                className={`${feature.span} ${cardClasses} rounded-3xl border p-6 sm:p-8 flex flex-col justify-between transition-colors duration-200`}
              >
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${iconWrapClasses}`}
                      aria-hidden="true"
                    >
                      <Icon className="w-5 h-5" strokeWidth={2.2} />
                    </div>
                    <span
                      className={`font-display font-bold text-sm tabular-nums ${indexClasses}`}
                    >
                      {feature.index}
                    </span>
                  </div>

                  <h3 className="mt-6 font-display font-bold text-xl sm:text-2xl tracking-tight text-balance">
                    {feature.title}
                  </h3>

                  <p
                    className={`mt-2.5 text-sm sm:text-[15px] leading-relaxed max-w-xl ${descClasses}`}
                  >
                    {feature.description}
                  </p>
                </div>

                <div
                  className={`mt-6 pt-4 border-t ${dividerClasses} flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium tabular-nums ${metaClasses}`}
                >
                  {feature.details.map((item, idx) => (
                    <React.Fragment key={item}>
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <span>{item}</span>
                    </React.Fragment>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
