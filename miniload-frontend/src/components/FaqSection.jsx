import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQ_CATEGORIES = [
  { id: "all", label: "All" },
  { id: "booking", label: "Booking" },
  { id: "pricing", label: "Pricing" },
  { id: "safety", label: "Safety" },
];

const FAQ_ITEMS = [
  {
    id: "choose-vehicle",
    category: "booking",
    question: "How do I choose the right vehicle for my goods?",
    answer:
      "Use Quick Book to pick directly between an E-Rickshaw Loader (up to 300 kg), Tata Ace (up to 750 kg), or Pickup 8ft Truck (up to 1,200 kg). Unsure? Switch to Detailed Load, enter weight and fragility, and we will match the best vehicle.",
  },
  {
    id: "driver-assignment",
    category: "booking",
    question: "How quickly is a driver assigned after I confirm?",
    answer:
      "Your request goes instantly to nearby verified drivers. Once accepted, you see the driver's name, masked contact, and live GPS location on your tracking screen.",
  },
  {
    id: "fare-calculation",
    category: "pricing",
    question: "How is my delivery fare calculated?",
    answer:
      "Fares are shown upfront before you confirm—starting at ₹150 for E-Rickshaw Loaders, ₹250 for Tata Ace, and ₹400 for 8ft Pickups. Extra stops are ₹40 each and fragile handling adds a flat ₹50 care fee.",
  },
  {
    id: "payment-methods",
    category: "pricing",
    question: "What payment methods can I use?",
    answer:
      "Pay when your goods arrive via Cash, instant UPI QR scan, or online payment. Your receipt updates automatically in Booking History.",
  },
  {
    id: "driver-verification",
    category: "safety",
    question: "Are MiniLoad drivers verified before taking trips?",
    answer:
      "Yes. Drivers must pass license and vehicle document verification before going online, and every handover is protected by pickup and delivery OTPs.",
  },
  {
    id: "tracking-fragile",
    category: "safety",
    question: "Can I share live tracking with someone receiving the load?",
    answer:
      "Yes. From your active tracking screen you can generate a read-only share link so the receiver can follow the vehicle live without logging in.",
  },
];

export default function FaqSection() {
  const [activeCategory, setActiveCategory] = useState("all");
  const [openId, setOpenId] = useState(FAQ_ITEMS[0].id);

  const visibleItems =
    activeCategory === "all"
      ? FAQ_ITEMS
      : FAQ_ITEMS.filter((item) => item.category === activeCategory);

  const handleCategoryChange = (categoryId) => {
    setActiveCategory(categoryId);
    const nextList =
      categoryId === "all"
        ? FAQ_ITEMS
        : FAQ_ITEMS.filter((item) => item.category === categoryId);

    if (nextList.length > 0 && !nextList.some((item) => item.id === openId)) {
      setOpenId(nextList[0].id);
    }
  };

  const handleToggle = (id) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <section
      aria-labelledby="faq-heading"
      className="px-5 sm:px-8 py-16 sm:py-24 border-t border-black/6 bg-white"
    >
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
        <div className="lg:col-span-4 lg:sticky lg:top-24">
          <p className="text-sm font-medium text-muted">FAQ</p>
          <h2
            id="faq-heading"
            className="mt-2 font-display font-extrabold text-2xl sm:text-3xl text-brand-black tracking-tight text-balance"
          >
            Straight answers before you book.
          </h2>
          <p className="mt-3 text-muted text-sm leading-relaxed">
            Everything you need to know about vehicles, fares, and safe local transport.
          </p>

          <div
            role="tablist"
            aria-label="Filter questions by topic"
            className="mt-6 flex flex-wrap items-center gap-4 border-b border-black/8"
          >
            {FAQ_CATEGORIES.map((category) => {
              const isSelected = activeCategory === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleCategoryChange(category.id)}
                  className={`pb-2.5 -mb-px text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow ${
                    isSelected
                      ? "border-brand-black text-brand-black"
                      : "border-transparent text-muted hover:text-brand-black"
                  }`}
                >
                  {category.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 divide-y divide-black/10 border-t border-b border-black/10">
          {visibleItems.map((item) => {
            const isOpen = openId === item.id;
            const buttonId = `faq-trigger-${item.id}`;
            const panelId = `faq-panel-${item.id}`;

            return (
              <div key={item.id}>
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => handleToggle(item.id)}
                    className="w-full text-left py-5 flex items-center justify-between gap-4 hover:opacity-80 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow"
                  >
                    <span className="font-display font-bold text-base sm:text-[17px] text-brand-black leading-snug">
                      {item.question}
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className={`w-4 h-4 text-muted shrink-0 transition-transform duration-200 ${
                        isOpen ? "rotate-180 text-brand-black" : ""
                      }`}
                    />
                  </button>
                </h3>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  hidden={!isOpen}
                  className="pb-5 pr-8"
                >
                  <p className="text-sm text-muted leading-relaxed max-w-2xl tabular-nums">
                    {item.answer}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
