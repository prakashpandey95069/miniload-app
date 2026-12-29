import React from "react";

const FEATURES = [
  {
    id: "tracking",
    index: "01",
    title: "Live GPS tracking",
    description:
      "Follow your vehicle from pickup to drop-off with real-time route ETAs and instant delivery alerts.",
  },
  {
    id: "drivers",
    index: "02",
    title: "Verified drivers",
    description:
      "Every driver completes document verification before going online, with OTP-secured handovers.",
  },
  {
    id: "pricing",
    index: "03",
    title: "Upfront pricing",
    description:
      "See your exact fare before confirming—starting at ₹150 with cash, UPI, or online payment.",
  },
  {
    id: "matching",
    index: "04",
    title: "Right-sized fleet",
    description:
      "Choose an E-Rickshaw Loader, Tata Ace, or 8ft Pickup (300–1,200 kg) built for local loads.",
  },
];

export default function FeaturesSection() {
  return (
    <section
      aria-labelledby="features-heading"
      className="px-5 sm:px-8 py-16 sm:py-24 bg-surface"
    >
      <div className="max-w-6xl mx-auto">
        <div className="max-w-xl mb-12">
          <p className="text-sm font-medium text-muted">Why MiniLoad</p>
          <h2
            id="features-heading"
            className="mt-2 font-display font-extrabold text-2xl sm:text-3xl lg:text-4xl text-brand-black tracking-tight text-balance"
          >
            Dependable local delivery, minus the guesswork.
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-10">
          {FEATURES.map((feature) => (
            <article
              key={feature.id}
              className="border-t border-black/12 pt-5 flex flex-col"
            >
              <span className="text-xs font-medium text-muted tabular-nums">
                {feature.index}
              </span>
              <h3 className="mt-3 font-display font-bold text-lg text-brand-black tracking-tight">
                {feature.title}
              </h3>
              <p className="mt-2 text-sm text-muted leading-relaxed">
                {feature.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
