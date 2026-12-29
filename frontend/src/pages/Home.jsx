import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { m } from 'motion/react';
import { fetchProperties } from '../store/slices/propertySlice';
import PropertyCard from '../components/property/PropertyCard';
import SearchFilters from '../components/property/SearchFilters';
import HeroCinematicScene from '../components/ui/HeroCinematicScene';
import TiltCard3D from '../components/ui/TiltCard3D';
import { LOCAL_MEDIA, handleImageFallback } from '../utils/media';
import { FiArrowRight, FiShield, FiCompass, FiMapPin, FiTrendingUp } from 'react-icons/fi';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '../utils/motion';
import SeoHead from '../components/seo/SeoHead';
import { buildOrganizationWebsiteJsonLd } from '../utils/seo';

const Reveal = ({ children, delay = 0, className = '' }) => (
  <m.div
    initial={{ opacity: 0, y: 16 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={VIEWPORT_ONCE}
    transition={{ duration: 0.45, delay: delay / 1000, ease: EASE_EDITORIAL }}
    className={className}
  >
    {children}
  </m.div>
);

const featuredCities = [
  { name: 'Goa', img: LOCAL_MEDIA.heroGoa, subtitle: 'Coastal villas & pool homes', span: 'lg:col-span-2 lg:row-span-2' },
  { name: 'Jaipur', img: LOCAL_MEDIA.aboutJaipur, subtitle: 'Sandstone heritage courtyards', span: '' },
  { name: 'Manali', img: LOCAL_MEDIA.servicesManali, subtitle: 'Cedar cabins & mountain views', span: '' },
  { name: 'Kerala', img: LOCAL_MEDIA.keralaBackwater, subtitle: 'Backwater timber retreats', span: 'lg:col-span-2' },
];

const features = [
  {
    icon: FiShield,
    title: 'Verified properties',
    desc: 'Every home is reviewed for accurate photos, clear house rules, and transparent pricing before going live.',
  },
  {
    icon: FiCompass,
    title: 'Local trip planning',
    desc: 'Build a day-by-day route around Goa, Jaipur, Manali, or Kerala directly alongside your stay search.',
  },
  {
    icon: FiMapPin,
    title: 'Direct UPI and card checkout',
    desc: 'Book stays in INR with Razorpay checkout, live calendar blocking, and instant booking receipts.',
  },
];

const Home = () => {
  const dispatch = useDispatch();
  const { properties, loading, isPreview, hasSamplePreviews } = useSelector(s => s.properties);
  const { user } = useSelector(s => s.auth);
  const isHostOrAdmin = Boolean(user && (user.role === 'admin' || user.role === 'host' || user.isHost));

  useEffect(() => {
    dispatch(fetchProperties({ limit: 8 }));
  }, [dispatch]);

  const handleSearch = (filters) => {
    dispatch(fetchProperties({ ...filters, limit: 12 }));
  };

  return (
    <div className="min-h-screen">
      <SeoHead
        canonicalPath="/"
        image={LOCAL_MEDIA.ogCover}
        jsonLd={buildOrganizationWebsiteJsonLd()}
      />
      {/* Hero — Cinematic 3D living scene over Goa beachfront sunset villa */}
      <HeroCinematicScene
        imageSrc={LOCAL_MEDIA.heroGoa}
        imageAlt="Beachfront stone villa terrace and infinity pool overlooking coconut palms in Goa at sunset"
      >
          <div className="max-w-xl">
            <m.h1
              initial={{ opacity: 1, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
              className="font-display text-4xl sm:text-5xl lg:text-[56px] font-medium leading-[1.06] tracking-[-0.02em] text-[#efe9de]"
            >
              Handpicked homes across India
            </m.h1>

            <m.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.08, ease: EASE_EDITORIAL }}
              className="mt-5 text-base sm:text-lg text-[#d6cfc3] leading-relaxed max-w-lg"
            >
              Coastal villas in Goa, heritage courtyards in Jaipur, and cedar cabins in Manali. Book verified stays with transparent INR pricing.
            </m.p>

            <m.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.16, ease: EASE_EDITORIAL }}
              className="mt-8 flex flex-wrap gap-3"
            >
              <Link
                to="/properties"
                id="hero-explore-btn"
                className="bg-[#efe9de] text-[#1f1b16] hover:bg-white px-6 py-3 rounded-[10px] font-medium transition-[background-color,transform] active:scale-[0.98] inline-flex items-center justify-center gap-2 text-sm sm:text-base shadow-lg shadow-black/25"
              >
                Explore stays <FiArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                id="hero-homexa-btn"
                onClick={() => window.dispatchEvent(new CustomEvent('open-homexa', { detail: { tab: 'planner' } }))}
                className="bg-[#1c1a18]/80 hover:bg-[#262421] backdrop-blur-sm text-[#efe9de] border border-[#efe9de]/20 px-6 py-3 rounded-[10px] font-medium transition-[background-color,transform] active:scale-[0.98] inline-flex items-center justify-center gap-2 text-sm sm:text-base cursor-pointer"
              >
                Plan a trip
              </button>
            </m.div>
          </div>
      </HeroCinematicScene>

      {/* Search bar rising from bottom edge of hero */}
      <m.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.22, ease: EASE_EDITORIAL }}
        className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 -mt-12 relative z-10"
      >
        <SearchFilters onSearch={handleSearch} />
      </m.div>

      {/* Featured properties */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <Reveal className="flex justify-between items-end mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-[#1f1b16] dark:text-[#efe9de]">
              Featured stays
            </h2>
            <p className="text-[#5e554a] dark:text-[#aaa398] mt-1.5 text-sm sm:text-base">
              Verified villas, apartments, and mountain retreats ready for booking
            </p>
          </div>
          <Link to="/properties" className="hidden md:inline-flex items-center gap-1.5 text-sm font-medium text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de] transition-colors">
            View all <FiArrowRight className="w-4 h-4" />
          </Link>
        </Reveal>

        {(isPreview || hasSamplePreviews) && !loading && properties.length > 0 && (
          <div className="mb-6 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
            {isPreview
              ? 'Showing curated sample preview stays. Live host listings appear here automatically for instant booking once published.'
              : 'Live host listings appear first, alongside curated sample preview stays while more homes are verified.'}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
              <div key={i} className="space-y-3">
                <div className="aspect-[20/19] rounded-xl shimmer" />
                <div className="h-4 rounded shimmer" />
                <div className="h-3 rounded w-2/3 shimmer" />
              </div>
            ))}
          </div>
        ) : properties.length === 0 ? (
          <div className="card p-10 text-center">
            <h3 className="font-medium text-lg text-[#1f1b16] dark:text-[#efe9de]">No live stays listed yet</h3>
            <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1 mb-5">
              Publish your first property listing to start accepting verified bookings.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link to="/host/new" className="btn-primary text-sm">List a property</Link>
              <Link to="/properties" className="btn-secondary text-sm">Open stays page</Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-8">
            {properties.slice(0, 8).map((property, i) => (
              <Reveal key={property._id} delay={(i % 4) * 40}>
                <PropertyCard property={property} />
              </Reveal>
            ))}
          </div>
        )}
      </section>

      {/* Destinations */}
      <section className="bg-[#efe9df]/55 dark:bg-[#1c1a18] border-y border-[#1f1b16]/10 dark:border-[#efe9de]/10 transition-colors">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <Reveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-[#1f1b16] dark:text-[#efe9de]">
                Destinations across India
              </h2>
              <p className="text-[#5e554a] dark:text-[#aaa398] mt-1.5 text-sm sm:text-base">
                Browse stays by region, climate, and architectural style
              </p>
            </div>
            <Link to="/map" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de]">
              Open interactive map <FiArrowRight className="w-4 h-4" />
            </Link>
          </Reveal>

          <div className="grid grid-cols-2 lg:grid-cols-4 lg:grid-rows-2 gap-4 lg:h-[440px]">
            {featuredCities.map((city, i) => (
              <Reveal key={city.name} delay={i * 40} className={`${city.span} h-48 lg:h-auto`}>
                <TiltCard3D maxTilt={5} glareOpacity={0.16} className="h-full">
                  <Link
                    to={`/properties?city=${city.name}`}
                    className="group relative block h-full rounded-xl overflow-hidden border border-[#1f1b16]/10 dark:border-[#efe9de]/10"
                  >
                    <img
                      src={city.img}
                      onError={handleImageFallback(LOCAL_MEDIA.defaultStay)}
                      alt={`${city.name} stays`}
                      width={1344}
                      height={756}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover img-zoom"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#141311]/80 via-[#141311]/15 to-transparent transition-opacity duration-300 group-hover:from-[#141311]/90" />
                    <div
                      style={{ transform: 'translateZ(20px)' }}
                      className="absolute bottom-4 left-4 right-4 flex items-end justify-between text-[#efe9de]"
                    >
                      <div>
                        <h3 className="font-medium text-lg leading-tight">{city.name}</h3>
                        <p className="text-xs sm:text-sm text-[#d6cfc3] mt-0.5">{city.subtitle}</p>
                      </div>
                      <span className="w-8 h-8 rounded-lg bg-[#141311]/60 border border-[#efe9de]/20 flex items-center justify-center opacity-80 group-hover:opacity-100 group-hover:translate-x-0.5 transition-[opacity,transform] duration-300">
                        <FiArrowRight className="w-4 h-4 text-[#efe9de]" />
                      </span>
                    </div>
                  </Link>
                </TiltCard3D>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Value props */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="grid md:grid-cols-3 gap-6">
          {features.map((f, i) => (
            <Reveal key={f.title} delay={i * 50}>
              <div className="h-full rounded-xl bg-[#fdfbf7] dark:bg-[#1c1a18] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 p-6">
                <div className="w-9 h-9 rounded-lg bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] flex items-center justify-center mb-4">
                  <f.icon className="w-4 h-4" />
                </div>
                <h3 className="font-medium text-base mb-1.5 text-[#1f1b16] dark:text-[#efe9de]">{f.title}</h3>
                <p className="text-[#5e554a] dark:text-[#aaa398] text-sm leading-relaxed">{f.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Host CTA */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <Reveal>
          <TiltCard3D maxTilt={2.2} glareOpacity={0.09} roundedClass="rounded-2xl">
            <div className="rounded-2xl bg-[#161513] text-[#efe9de] p-8 lg:p-12 border border-[#efe9de]/10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
              <div className="max-w-xl">
                <h2 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-[#efe9de]">
                  List your home on Homexa
                </h2>
                <p className="text-[#aaa398] mt-2 text-sm sm:text-base leading-relaxed">
                  Manage availability, pricing, and confirmed bookings from one host dashboard with zero upfront listing fees.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 shrink-0">
                <Link
                  to="/services"
                  className="bg-[#262421] hover:bg-[#312e2a] text-[#efe9de] border border-[#efe9de]/15 px-5 py-3 rounded-[10px] font-medium transition-colors text-sm"
                >
                  View pricing
                </Link>
                <Link
                  to={isHostOrAdmin ? '/host/new' : '/signup'}
                  id="cta-start-hosting"
                  className="bg-[#efe9de] text-[#1f1b16] hover:bg-white px-5 py-3 rounded-[10px] font-medium transition-colors inline-flex items-center gap-2 text-sm"
                >
                  <FiTrendingUp className="w-4 h-4" /> Start hosting
                </Link>
              </div>
            </div>
          </TiltCard3D>
        </Reveal>
      </section>
    </div>
  );
};

export default Home;
