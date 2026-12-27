import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LOCAL_MEDIA, handleImageFallback } from '../utils/media';
import SeoHead from '../components/seo/SeoHead';
import TiltCard3D from '../components/ui/TiltCard3D';
import { buildServicesJsonLd } from '../utils/seo';
import { FiCheck, FiArrowRight, FiHome, FiMap, FiShield } from 'react-icons/fi';

const collections = [
  {
    name: 'Coastal Villas',
    region: 'Goa & Alibaug',
    rate: 'From ₹4,500 / night',
    image: LOCAL_MEDIA.heroGoa,
    desc: 'Private pool villas and beachfront terraces built for families and remote workgroups.'
  },
  {
    name: 'Heritage Courtyards',
    region: 'Jaipur & Udaipur',
    rate: 'From ₹3,200 / night',
    image: LOCAL_MEDIA.aboutJaipur,
    desc: 'Restored sandstone havelis and courtyard suites with quiet inner gardens.'
  },
  {
    name: 'Mountain Cabins',
    region: 'Manali & Shimla',
    rate: 'From ₹2,400 / night',
    image: LOCAL_MEDIA.servicesManali,
    desc: 'Timber chalets with fireplaces, pine-valley views, and dedicated workspace desks.'
  },
  {
    name: 'Backwater Retreats',
    region: 'Alleppey & Munnar',
    rate: 'From ₹3,000 / night',
    image: LOCAL_MEDIA.keralaBackwater,
    desc: 'Timber waterfront cottages surrounded by coconut palms and quiet canals.'
  }
];

const plans = [
  {
    name: 'Guest Explorer',
    monthly: '₹0',
    annual: '₹0',
    unit: 'per booking',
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
    unit: 'host service fee per confirmed stay',
    desc: 'Built for independent homeowners managing one to three properties.',
    features: [
      'Zero upfront listing or setup cost',
      'Up to 10 high-resolution property photos',
      'Automated Razorpay booking settlement',
      'Host dashboard with calendar & guest records'
    ],
    cta: 'Start hosting',
    to: '/host/new',
    featured: true
  },
  {
    name: 'Portfolio Managed',
    monthly: '₹4,999',
    annual: '₹3,999',
    unit: 'per month for multi-home hosts',
    desc: 'Dedicated onboarding, dynamic rate review, and priority support for hospitality operators.',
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
              <Link to="/host/new" className="btn-secondary text-sm">
                List a property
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
                  className="w-full h-full object-cover hero-drone-float img-zoom"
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
                <div className="group card h-full flex flex-col">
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
                      <h3 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de] mt-1">{item.name}</h3>
                      <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-2 leading-relaxed">{item.desc}</p>
                    </div>
                    <p className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de] mt-4 pt-3 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10 tabular-nums">
                      {item.rate}
                    </p>
                  </div>
                </div>
              </TiltCard3D>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing plans */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
              Platform pricing
            </h2>
            <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1.5">
              Free for guests to browse and plan. Predictable fees for hosts.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 bg-[#efe9df] dark:bg-[#1c1a18] p-1 rounded-[10px] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 w-fit">
            <button
              type="button"
              onClick={() => setAnnualBilling(false)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                !annualBilling
                  ? 'bg-[#fdfbf7] dark:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] shadow-soft'
                  : 'text-[#5e554a] dark:text-[#aaa398]'
              }`}
            >
              Standard
            </button>
            <button
              type="button"
              onClick={() => setAnnualBilling(true)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                annualBilling
                  ? 'bg-[#fdfbf7] dark:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] shadow-soft'
                  : 'text-[#5e554a] dark:text-[#aaa398]'
              }`}
            >
              Annual host rate
            </button>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`card p-7 flex flex-col justify-between ${
                plan.featured ? 'border-primary-500/60 ring-1 ring-primary-500/20' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-medium text-lg text-[#1f1b16] dark:text-[#efe9de]">{plan.name}</h3>
                  {plan.featured && (
                    <span className="text-xs px-2 py-0.5 rounded bg-primary-50 dark:bg-primary-950/50 text-primary-600 dark:text-primary-400 font-medium">
                      Popular
                    </span>
                  )}
                </div>
                <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-2">{plan.desc}</p>

                <div className="mt-6 pb-6 border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                  <p className="font-display text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de] tabular-nums">
                    {annualBilling ? plan.annual : plan.monthly}
                  </p>
                  <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-1">{plan.unit}</p>
                </div>

                <ul className="mt-6 space-y-3">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 text-sm text-[#5e554a] dark:text-[#aaa398]">
                      <FiCheck className="w-4 h-4 text-primary-500 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                to={plan.to}
                className={`mt-8 w-full text-center text-sm ${plan.featured ? 'btn-primary' : 'btn-secondary'}`}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>

        {/* Platform services strip */}
        <div className="mt-12 grid sm:grid-cols-3 gap-6">
          {[
            { icon: FiHome, title: 'Property onboarding', desc: 'Guided listing form with coordinate mapping and photo uploads.' },
            { icon: FiMap, title: 'Interactive map search', desc: 'Filter available homes visually across cities with live price pins.' },
            { icon: FiShield, title: 'Protected payments', desc: 'Razorpay UPI, QR, and card verification with automated receipts.' }
          ].map(item => (
            <div key={item.title} className="card p-5 flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-lg bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] flex items-center justify-center shrink-0">
                <item.icon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-medium text-sm text-[#1f1b16] dark:text-[#efe9de]">{item.title}</h3>
                <p className="text-xs text-[#5e554a] dark:text-[#aaa398] mt-1 leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export default Services;
