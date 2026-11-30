import { Link } from 'react-router-dom';
import { FiArrowLeft, FiCompass } from 'react-icons/fi';
import SEO from '../components/ui/SEO';

const NotFound = () => (
  <section className="min-h-[75vh] flex items-center justify-center px-4 py-16 bg-white dark:bg-[#0B0F19]">
    <SEO
      title="Page Not Found"
      description="The page you are looking for does not exist or has moved."
      noindex
    />
    <div className="text-center max-w-md animate-scale-in">
      <div className="mx-auto mb-6 w-14 h-14 rounded-2xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 flex items-center justify-center">
        <FiCompass className="w-7 h-7 text-primary-500" />
      </div>
      <p className="font-display text-7xl sm:text-8xl leading-none font-bold tracking-tight text-stone-900 dark:text-white tabular-nums">
        404
      </p>
      <h1 className="mt-4 text-2xl font-semibold text-stone-900 dark:text-white">
        Looks like you&apos;re off the map
      </h1>
      <p className="mt-2.5 text-sm sm:text-base text-stone-600 dark:text-stone-400">
        The page you&apos;re looking for doesn&apos;t exist or has moved.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link to="/" className="btn-primary inline-flex items-center gap-2 !rounded-full">
          <FiArrowLeft className="w-4 h-4" /> Back to home
        </Link>
        <Link to="/properties" className="btn-secondary inline-flex items-center gap-2 !rounded-full">
          Explore stays
        </Link>
      </div>
    </div>
  </section>
);

export default NotFound;
