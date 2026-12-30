import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LOCAL_MEDIA, handleImageFallback } from '../utils/media';
import SeoHead from '../components/seo/SeoHead';
import TiltCard3D from '../components/ui/TiltCard3D';
import { buildServicesJsonLd } from '../utils/seo';
import { FiCheck, FiArrowRight } from 'react-icons/fi';

const collections = [
  {
    name: 'Coastal Villas',
    region: 'Goa & Alibaug',
    rate: 'From ₹4,500 / night',
    image: LOCAL_MEDIA.heroGoa,
    to: '/properties?city=Goa',
    desc: 'Private pool villas and beachfront terraces built for families and remote workgroups.'
  },
  {
    name: 'Heritage Courtyards',
    region: 'Jaipur & Udaipur',
    rate: 'From ₹3,200 / night',
    image: LOCAL_MEDIA.aboutJaipur,
    to: '/properties?city=Jaipur',
    desc: 'Restored sandstone havelis and courtyard suites with quiet inner gardens.'
  },
  {
    name: 'Mountain Cabins',
    region: 'Manali & Shimla',
    rate: 'From ₹2,400 / night',
    image: LOCAL_MEDIA.servicesManali,
    to: '/properties?city=Manali',
    desc: 'Timber chalets with fireplaces, pine-valley views, and dedicated workspace desks.'
  },
  {
    name: 'Backwater Retreats',
    region: 'Alleppey & Munnar',
    rate: 'From ₹3,000 / night',
    image: LOCAL_MEDIA.keralaBackwater,
    to: '/properties?city=Kerala',
    desc: 'Timber waterfront cottages surrounded by coconut palms and quiet canals.'
  }
];

const plans = [
  {
    name: 'Guest Explorer',
    monthly: '₹0',
    annual: '₹0',
    unit: '/ booking',
    billingNote: 'Free forever for travelers',
    annualNote: 'Free forever for travelers',
    featureHeading: 'Included features',
    desc: 'Everything travelers need to browse, compare, and book verified stays.',
    features: [
      'Instant availability & calendar lock',
      'UPI, QR, and card checkout via Razorpay',
      'Trip planner & wishlist sync',
      'Tiered cancellation refunds (90% at 7+ days, 50% at 2–6 days)'
    ],
    cta: 'Browse stays',
    to: '/properties',
    featured: false
  },
  {
    name: 'Host Standard',
    monthly: '5%',
    annual: '4%',
    unit: '/ confirmed stay',
    billingNote: 'Host service fee per booking',
    annualNote: 'Annual host commitment rate',
    featureHeading: 'Included for hosts',
    desc: 'Built for independent homeowners managing one to three properties.',
    features: [
      'Zero upfront listing or setup cost',
      'Up to 10 high-resolution property photos',
      'Automated Razorpay booking settlement',
      'Host dashboard with calendar & guest records'
    ],
    cta: 'Contact us',
    to: '/contact',
    featured: true
  },
  {
    name: 'Portfolio Managed',
    monthly: '₹4,999',
    annual: '₹3,999',
    unit: '/ month',
    billingNote: 'For multi-home hospitality operators',
    annualNote: 'Billed annually (₹47,988 / year)',
    featureHeading: 'Included for portfolios',
    desc: 'Dedicated onboarding, dynamic rate review, and priority support for operators.',
    features: [
      'Unlimited property listings under one team',
      'Priority support & dispute mediation',
      'Monthly occupancy and payout CSV exports',
      'Custom check-in & house-rule templates'
    ],
    cta: 'Contact sales',
    to: '/contact',
    featured: false
  }
];

const Services = () => {
  const [annualBilling, setAnnualBilling] = useState(false);

  return (
    <div className="min-h-screen transition-colors">
      <SeoHead
        title="Services, Stay Collections & Hosting Pricing"
        description="Discover curated stay collections across India and transparent hosting plans with zero upfront listing fees and automated Razorpay settlement."
        canonicalPath="/services"
        image={LOCAL_MEDIA.servicesManali}
        jsonLd={buildServicesJsonLd()}
      />
      {/* Header + Featured editorial photograph */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-16">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6">
            <p className="text-xs font-medium text-primary-600 dark:text-primary-400 mb-3">Services &amp; pricing</p>
            <h1 className="font-display text-3xl sm:text-5xl font-medium tracking-[-0.02em] leading-[1.08] text-[#1f1b16] dark:text-[#efe9de]">
              Stay collections and transparent hosting plans
            </h1>
            <p className="mt-4 text-base text-[#5e554a] dark:text-[#aaa398] leading-relaxed max-w-xl">
              Book curated homes across four regional categories, or list your property with straightforward fees and zero hidden charges.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/properties" className="btn-primary inline-flex items-center gap-2 text-sm">
                Explore catalog <FiArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/contact" className="btn-secondary text-sm">
                Partner with us
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <TiltCard3D maxTilt={4.5} glareOpacity={0.14} roundedClass="rounded-2xl">
              <div className="group rounded-2xl overflow-hidden border border-[#1f1b16]/10 dark:border-[#efe9de]/10 bg-[#efe9df] dark:bg-[#1c1a18] aspect-[16/10]">
                <img
                  src={LOCAL_MEDIA.servicesManali}
                  onError={handleImageFallback(LOCAL_MEDIA.defaultStay)}
                  alt="Cedar chalet living room with stone fireplace overlooking pine mountains in Manali"
                  className="w-full h-full object-cover img-zoom"
                />
              </div>
            </TiltCard3D>
          </div>
        </div>
      </section>

      {/* Stay collections */}
      <section className="bg-[#efe9df]/55 dark:bg-[#1c1a18] border-y border-[#1f1b16]/10 dark:border-[#efe9de]/10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <div className="mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
              Curated stay categories
            </h2>
            <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1.5">
              Every category pairs verified homes with regional pricing and instant booking.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {collections.map((item) => (
              <TiltCard3D key={item.name} maxTilt={4} glareOpacity={0.12} roundedClass="rounded-2xl" className="h-full">
                <Link
                  to={item.to}
                  aria-label={`Browse ${item.name} in ${item.region}`}
                  className="group card h-full flex flex-col hover:border-[#1f1b16]/25 dark:hover:border-[#efe9de]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/60"
                >
                  <div className="aspect-[16/10] bg-[#efe9df] dark:bg-[#262421] overflow-hidden">
                    <img
                      src={item.image}
                      onError={handleImageFallback(LOCAL_MEDIA.defaultStay)}
                      alt={`${item.name} in ${item.region}`}
                      className="w-full h-full object-cover img-zoom"
                      loading="lazy"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">{item.region}</p>
                      <h3 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de] mt-1 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">{item.name}</h3>
                      <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-2 leading-relaxed">{item.desc}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-sm font-medium text-[#1f1b16] dark:text-[#efe9de] mt-4 pt-3 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10 tabular-nums">
                      <span>{item.rate}</span>
                      <FiArrowRight className="w-4 h-4 text-[#7b7266] dark:text-[#8a847a] group-hover:text-[#1f1b16] dark:group-hover:text-[#efe9de] group-hover:translate-x-0.5 transition-[color,transform]" aria-hidden="true" />
                    </div>
                  </div>
                </Link>
              </TiltCard3D>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing plans */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-10">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#1f1b16] dark:text-[#efe9de]">
              Platform pricing
            </h2>
            <p className="text-sm sm:text-base text-[#5e554a] dark:text-[#aaa398] mt-1.5">
              Free for guests to browse and plan. Predictable fees for hosts.
            </p>
          </div>

          <div
            role="group"
            aria-label="Billing cycle"
            className="inline-flex items-center gap-1 bg-[#efe9df] dark:bg-[#1c1a18] p-1 rounded-[12px] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 w-fit"
          >
            <button
              type="button"
              aria-pressed={!annualBilling}
              onClick={() => setAnnualBilling(false)}
              className={`px-3.5 py-2 rounded-[8px] text-xs font-medium transition-colors cursor-pointer ${
                !annualBilling
                  ? 'bg-[#fdfbf7] dark:bg-[#2a2622] text-[#1f1b16] dark:text-[#efe9de] shadow-soft'
                  : 'text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
              }`}
            >
              Standard
            </button>
            <button
              type="button"
              aria-pressed={annualBilling}
              onClick={() => setAnnualBilling(true)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[8px] text-xs font-medium transition-colors cursor-pointer ${
                annualBilling
                  ? 'bg-[#fdfbf7] dark:bg-[#2a2622] text-[#1f1b16] dark:text-[#efe9de] shadow-soft'
                  : 'text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
              }`}
            >
              <span>Annual host rate</span>
              <span className="px-1.5 py-0.5 rounded bg-primary-500/12 dark:bg-primary-500/20 text-primary-700 dark:text-primary-300 text-[11px] font-medium leading-none tabular-nums">
                -20%
              </span>
            </button>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-6 items-stretch">
          {plans.map((plan) => {
            const hasDiscount = annualBilling && plan.annual !== plan.monthly;
            const activePrice = annualBilling ? plan.annual : plan.monthly;

            return (
              <div
                key={plan.name}
                className={`relative rounded-2xl p-6 sm:p-8 flex flex-col border transition-colors ${
                  plan.featured
                    ? 'bg-[#fdfbf7] dark:bg-[#221f1c] border-primary-500/50 dark:border-primary-500/45 border-t-2 border-t-primary-500'
                    : 'bg-[#fdfbf7] dark:bg-[#1c1a18] border-[#1f1b16]/10 dark:border-[#efe9de]/10 hover:border-[#1f1b16]/20 dark:hover:border-[#efe9de]/20'
                }`}
              >
                {/* Plan title + status badge */}
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display font-medium text-lg text-[#1f1b16] dark:text-[#efe9de]">
                    {plan.name}
                  </h3>
                  {plan.featured && (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-primary-500/12 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300 border border-primary-500/25 text-[11px] font-medium leading-none shrink-0">
                      Most popular
                    </span>
                  )}
                </div>

                {/* Description aligned across cards */}
                <p className="text-sm text-[#5e554a] dark:text-[#aaa398] leading-relaxed mt-2 md:min-h-[44px]">
                  {plan.desc}
                </p>

                {/* Price + inline billing cadence */}
                <div className="mt-6">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="font-display text-4xl font-medium tracking-[-0.03em] text-[#1f1b16] dark:text-[#efe9de] tabular-nums leading-none">
                      {activePrice}
                    </span>
                    <span className="text-sm text-[#7b7266] dark:text-[#8a847a]">
                      {plan.unit}
                    </span>
                    {hasDiscount && (
                      <span className="text-xs text-[#7b7266] dark:text-[#8a847a] line-through tabular-nums">
                        {plan.monthly}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-2 tabular-nums">
                    {annualBilling ? plan.annualNote : plan.billingNote}
                  </p>
                </div>

                {/* Primary CTA directly below price (standard SaaS subscription pattern) */}
                <Link
                  to={plan.to}
                  className={`mt-6 w-full h-11 px-5 rounded-[10px] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98] ${
                    plan.featured
                      ? 'bg-primary-500 hover:bg-primary-600 text-white'
                      : 'bg-[#efe9df]/80 hover:bg-[#e7dfd3] dark:bg-[#2a2622] dark:hover:bg-[#34302b] text-[#1f1b16] dark:text-[#efe9de] border border-[#1f1b16]/10 dark:border-[#efe9de]/10'
                  }`}
                >
                  <span>{plan.cta}</span>
                  <FiArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>

                {/* Feature checklist */}
                <div className="mt-6 pt-6 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10 flex-1">
                  <p className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-4">
                    {plan.featureHeading}
                  </p>
                  <ul className="space-y-3">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-sm text-[#5e554a] dark:text-[#c7bfb2] leading-snug">
                        <span
                          className={`w-4 h-4 mt-0.5 rounded flex items-center justify-center shrink-0 ${
                            plan.featured
                              ? 'bg-primary-500/15 text-primary-600 dark:text-primary-400'
                              : 'bg-[#efe9df] dark:bg-[#2a2622] text-[#5e554a] dark:text-[#aaa398]'
                          }`}
                        >
                          <FiCheck className="w-3 h-3" aria-hidden="true" />
                        </span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-6 text-xs text-[#7b7266] dark:text-[#8a847a]">
          All booking payments are processed in INR via Razorpay. No upfront listing fees for hosts.
        </p>
      </section>
    </div>
  );
};

export default Services;
