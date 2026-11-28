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
    categoryLabel: "Booking",
    question: "How do I choose the right vehicle for my goods?",
    answer:
      "Use Quick Book to pick directly between an E-Rickshaw Loader (up to 300 kg), Tata Ace (up to 750 kg), or Pickup 8ft Truck (up to 1,200 kg). If you are unsure, switch to Detailed Load, enter your approximate weight and whether items are fragile, and MiniLoad will automatically recommend suitable vehicles.",
  },
  {
    id: "driver-assignment",
    category: "booking",
    categoryLabel: "Booking",
    question: "How quickly is a driver assigned after I confirm?",
    answer:
      "As soon as you confirm a booking, your trip request is dispatched to the nearest verified drivers around your pickup location. Once a driver accepts, their name, phone number, and live GPS location appear immediately on your tracking screen.",
  },
  {
    id: "fare-calculation",
    category: "pricing",
    categoryLabel: "Pricing",
    question: "How is my delivery fare calculated?",
    answer:
      "Fares are shown upfront before you confirm based on vehicle class and load weight—starting at ₹150 for E-Rickshaw Loaders, ₹250 for Tata Ace, and ₹400 for 8ft Pickups. Adding fragile handling includes a flat ₹50 care surcharge with no surprise fees at drop-off.",
  },
  {
    id: "payment-methods",
    category: "pricing",
    categoryLabel: "Pricing",
    question: "What payment methods can I use?",
    answer:
      "You pay once your goods arrive at the drop-off location. Drivers accept Cash, instant UPI QR scan, and online payments, and your payment receipt updates live in your booking history.",
  },
  {
    id: "driver-verification",
    category: "safety",
    categoryLabel: "Safety",
    question: "Are MiniLoad drivers verified before taking trips?",
    answer:
      "Yes. Every driver account stays pending until our admin team reviews and approves it. Only verified drivers can receive nearby booking requests, share live location updates, or accept deliveries, and you can rate your driver after every completed trip.",
  },
  {
    id: "tracking-fragile",
    category: "safety",
    categoryLabel: "Safety",
    question: "How can I track my shipment and protect fragile items?",
    answer:
      "Every active delivery includes a live tracking page with real-time driver GPS coordinates, road route ETA, and pickup-to-delivery status updates. When you mark goods as fragile, MiniLoad automatically filters for stable vehicles like the Tata Ace or 8ft Pickup.",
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
      className="px-4 sm:px-6 pt-12 pb-20 border-t border-black/6 bg-white"
    >
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left column: Editorial header & category filters */}
        <div className="lg:col-span-4 lg:sticky lg:top-24">
          <p className="font-display font-semibold text-sm text-muted">
            Frequently Asked Questions
          </p>
          <h2
            id="faq-heading"
            className="mt-2 font-display font-extrabold text-2xl sm:text-3xl lg:text-4xl text-brand-black tracking-tight text-balance"
          >
            Straight answers before you book.
          </h2>
          <p className="mt-3 text-muted text-sm sm:text-base leading-relaxed">
            Everything you need to know about matching vehicles, upfront fares,
            and safe local transport.
          </p>

          <div
            role="tablist"
            aria-label="Filter questions by topic"
            className="mt-6 inline-flex flex-wrap items-center gap-1 p-1 bg-surface-alt rounded-xl"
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
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors duration-200 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow ${
                    isSelected
                      ? "bg-white text-brand-black shadow-xs"
                      : "text-muted hover:text-brand-black"
                  }`}
                >
                  {category.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right column: Accordion list */}
        <div className="lg:col-span-8 bg-surface rounded-3xl border border-black/8 divide-y divide-black/8 overflow-hidden">
          {visibleItems.map((item, idx) => {
            const isOpen = openId === item.id;
            const buttonId = `faq-trigger-${item.id}`;
            const panelId = `faq-panel-${item.id}`;
            const itemNumber = String(idx + 1).padStart(2, "0");

            return (
              <div key={item.id} className="bg-transparent">
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => handleToggle(item.id)}
                    className="w-full text-left px-6 py-5 sm:px-7 sm:py-6 flex items-start justify-between gap-4 hover:bg-black/[0.02] transition-colors duration-200 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-yellow"
                  >
                    <div className="min-w-0 pr-2">
                      <span className="block text-xs font-medium text-muted tabular-nums mb-1.5">
                        {itemNumber} · {item.categoryLabel}
                      </span>
                      <span className="block font-display font-bold text-base sm:text-lg text-brand-black leading-snug">
                        {item.question}
                      </span>
                    </div>

                    <span
                      aria-hidden="true"
                      className={`mt-1 w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors duration-200 ${
                        isOpen
                          ? "bg-brand-black text-brand-yellow"
                          : "bg-surface-alt text-brand-black"
                      }`}
                    >
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </span>
                  </button>
                </h3>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  hidden={!isOpen}
                  className="px-6 pb-6 sm:px-7 sm:pb-7 pt-0"
                >
                  <p className="text-sm sm:text-[15px] text-muted leading-relaxed max-w-2xl tabular-nums">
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
