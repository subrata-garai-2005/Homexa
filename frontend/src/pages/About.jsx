import { Link } from 'react-router-dom';
import { LOCAL_MEDIA, handleImageFallback } from '../utils/media';
import SeoHead from '../components/seo/SeoHead';
import TiltCard3D from '../components/ui/TiltCard3D';
import { getSiteOrigin } from '../utils/seo';
import { FiArrowRight, FiCheck, FiCompass, FiShield, FiHome } from 'react-icons/fi';

const principles = [
  {
    icon: FiShield,
    title: 'Verified before listing',
    desc: 'Every villa, haveli, and mountain cabin is checked for accurate photos, working amenities, and clear house rules.'
  },
  {
    icon: FiHome,
    title: 'Direct host relationships',
    desc: 'Hosts manage calendars, guest limits, and nightly rates directly without opaque intermediary markups.'
  },
  {
    icon: FiCompass,
    title: 'Built around real routes',
    desc: 'Each destination pairs curated stays with practical neighbourhood notes, drive times, and seasonal travel windows.'
  }
];

const About = () => {
  const origin = getSiteOrigin();
  return (
    <div className="min-h-screen transition-colors">
      <SeoHead
        title="About Homexa - Curated Stays Across India"
        description="Learn how Homexa verifies independent villas, heritage havelis, and mountain cabins across India with direct host relationships and transparent pricing."
        canonicalPath="/about"
        image={LOCAL_MEDIA.aboutJaipur}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'AboutPage',
          name: 'About Homexa',
          url: `${origin}/about`,
          mainEntity: { '@id': `${origin}/#organization` },
        }}
      />
      {/* Intro split */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-16 sm:pb-20">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6">
            <p className="text-xs font-medium text-primary-600 dark:text-primary-400 mb-3">About Homexa</p>
            <h1 className="font-display text-3xl sm:text-5xl font-medium tracking-[-0.02em] leading-[1.08] text-[#1f1b16] dark:text-[#efe9de]">
              Thoughtful stays built around place and craft
            </h1>
            <p className="mt-5 text-base text-[#5e554a] dark:text-[#aaa398] leading-relaxed max-w-xl">
              Homexa connects travelers with independent villas, heritage courtyards, and mountain retreats across India. We focus on homes with real architectural character, dependable Wi-Fi, and straightforward INR pricing.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/properties" className="btn-primary inline-flex items-center gap-2 text-sm">
                Browse stays <FiArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/contact" className="btn-secondary text-sm">
                Contact our team
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <TiltCard3D maxTilt={4.5} glareOpacity={0.14} roundedClass="rounded-2xl">
              <div className="group rounded-2xl overflow-hidden border border-[#1f1b16]/10 dark:border-[#efe9de]/10 bg-[#efe9df] dark:bg-[#1c1a18] aspect-[16/10]">
                <img
                  src={LOCAL_MEDIA.aboutJaipur}
                  onError={handleImageFallback(LOCAL_MEDIA.defaultStay)}
                  alt="Sunlit sandstone heritage hotel courtyard with arches and greenery in Jaipur"
                  className="w-full h-full object-cover hero-drone-float img-zoom"
                />
              </div>
            </TiltCard3D>
          </div>
        </div>
      </section>

      {/* Mission & Vision */}
      <section className="bg-[#efe9df]/55 dark:bg-[#1c1a18] border-y border-[#1f1b16]/10 dark:border-[#efe9de]/10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <div className="grid md:grid-cols-2 gap-6">
            <div className="card p-8">
              <p className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-2">Our mission</p>
              <h2 className="font-display text-2xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
                Make independent regional hospitality effortless to book
              </h2>
              <p className="mt-3 text-sm text-[#5e554a] dark:text-[#aaa398] leading-relaxed">
                Travelers should know exactly what a home looks like, what it costs per night in INR, and which dates are genuinely open before paying. Hosts deserve reliable tools for calendar control, verification, and settlement.
              </p>
            </div>

            <div className="card p-8">
              <p className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-2">Our vision</p>
              <h2 className="font-display text-2xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
                A trusted standard for stays from Goa to the Himalayas
              </h2>
              <p className="mt-3 text-sm text-[#5e554a] dark:text-[#aaa398] leading-relaxed">
                Instead of listing everything, we curate homes across coastal beaches, heritage cities, hill stations, and backwaters—pairing local architecture with dependable booking infrastructure.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Standards */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="max-w-xl mb-10">
          <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
            How every listing is evaluated
          </h2>
          <p className="mt-2 text-sm text-[#5e554a] dark:text-[#aaa398]">
            Three practical checks shared across all guest and host accounts.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {principles.map((item) => (
            <div key={item.title} className="card p-6">
              <div className="w-9 h-9 rounded-lg bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] flex items-center justify-center mb-4">
                <item.icon className="w-4 h-4" />
              </div>
              <h3 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">{item.title}</h3>
              <p className="mt-2 text-sm text-[#5e554a] dark:text-[#aaa398] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 card p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <h3 className="font-display text-xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
              Regional coverage across India
            </h3>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#5e554a] dark:text-[#aaa398]">
              {['Goa & Konkan Coast', 'Jaipur & Udaipur Heritage', 'Manali & Shimla Cabins', 'Kerala Backwaters'].map((region) => (
                <span key={region} className="inline-flex items-center gap-1.5">
                  <FiCheck className="w-4 h-4 text-primary-500" /> {region}
                </span>
              ))}
            </div>
          </div>
          <Link to="/services" className="btn-secondary shrink-0 text-sm">
            Explore services &amp; pricing
          </Link>
        </div>
      </section>
    </div>
  );
};

export default About;
