import { Link } from 'react-router-dom';
import { FiArrowLeft, FiCompass, FiMail } from 'react-icons/fi';
import { LOCAL_MEDIA, handleImageFallback } from '../utils/media';
import SeoHead from '../components/seo/SeoHead';

const NotFound = () => (
  <section className="min-h-[78vh] flex items-center justify-center px-4 py-16">
    <SeoHead
      title="Page Not Found"
      description="The requested page could not be found on Homexa."
      canonicalPath="/"
      noindex
    />
    <div className="max-w-3xl w-full card grid md:grid-cols-2 overflow-hidden animate-scale-in">
      <div className="group relative h-56 md:h-auto bg-[#161513] overflow-hidden">
        <img
          src={LOCAL_MEDIA.notFoundCabin}
          onError={handleImageFallback(LOCAL_MEDIA.defaultStay)}
          alt="Quiet timber cabin surrounded by pine trees at twilight"
          className="w-full h-full object-cover hero-drone-float img-zoom"
        />
      </div>
      <div className="p-8 sm:p-10 flex flex-col justify-center">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-3">
          <FiCompass className="w-4 h-4 text-primary-500" />
          <span>Error 404</span>
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#1f1b16] dark:text-[#efe9de]">
          Page not found
        </h1>
        <p className="mt-3 text-sm text-[#5e554a] dark:text-[#aaa398] leading-relaxed">
          The page you requested has moved or does not exist. Return home or browse verified stays across India.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link to="/" className="btn-primary inline-flex items-center gap-2 text-sm">
            <FiArrowLeft className="w-4 h-4" /> Back to home
          </Link>
          <Link to="/properties" className="btn-secondary inline-flex items-center gap-2 text-sm">
            Explore stays
          </Link>
          <Link to="/contact" className="btn-ghost inline-flex items-center gap-1.5 text-sm">
            <FiMail className="w-4 h-4" /> Contact
          </Link>
        </div>
      </div>
    </div>
  </section>
);

export default NotFound;
