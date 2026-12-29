import { lazy, Suspense, useEffect, useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { m } from 'motion/react';
import { fetchProperties, setFilters, clearFilters } from '../../store/slices/propertySlice';
import PropertyCard from '../../components/property/PropertyCard';
import SearchFilters from '../../components/property/SearchFilters';
import SeoHead from '../../components/seo/SeoHead';
import { getSiteOrigin } from '../../utils/seo';
import { EASE_EDITORIAL, SPRING_PILL, VIEWPORT_ONCE } from '../../utils/motion';
import { FiGrid, FiMap, FiLoader, FiHome } from 'react-icons/fi';

const PropertyMap = lazy(() => import('../../components/map/PropertyMap'));

const Properties = () => {
  const dispatch = useDispatch();
  const { properties, loading, pagination, filters, isPreview, hasSamplePreviews } = useSelector(s => s.properties);
  const [searchParams, setSearchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState('grid'); // grid | map

  const searchKey = searchParams.toString();
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  // Sync URL query params into Redux filters whenever the URL changes (clears removed URL params)
  useEffect(() => {
    const params = new URLSearchParams(searchKey);
    const amenitiesRaw = params.get('amenities') || '';
    dispatch(setFilters({
      city: params.get('city') || '',
      propertyType: params.get('propertyType') || 'all',
      search: params.get('search') || '',
      maxPrice: params.get('maxPrice') || '',
      minPrice: params.get('minPrice') || '',
      bedrooms: params.get('bedrooms') || '',
      amenities: amenitiesRaw ? amenitiesRaw.split(',').map(s => s.trim()).filter(Boolean) : [],
      sort: params.get('sort') || 'newest'
    }));
  }, [searchKey, dispatch]);

  // Debounce property fetching to prevent per-keystroke API request bursts
  useEffect(() => {
    const timer = setTimeout(() => {
      dispatch(fetchProperties({ ...filters, page, limit: 12 }));
    }, 350);
    return () => clearTimeout(timer);
  }, [dispatch, page, filters]);

  const buildPageHref = (targetPage) => {
    const next = new URLSearchParams(searchKey);
    if (targetPage <= 1) next.delete('page');
    else next.set('page', String(targetPage));
    const qs = next.toString();
    return qs ? `/properties?${qs}` : '/properties';
  };

  const handleClearAll = () => {
    dispatch(clearFilters());
    if (searchKey) setSearchParams({});
  };

  const handleSearch = (nextFilters) => {
    const f = nextFilters || filters;
    const next = new URLSearchParams();
    if (f.search && String(f.search).trim()) next.set('search', String(f.search).trim());
    if (f.city && String(f.city).trim()) next.set('city', String(f.city).trim());
    if (f.propertyType && f.propertyType !== 'all') next.set('propertyType', f.propertyType);
    if (f.minPrice) next.set('minPrice', String(f.minPrice));
    if (f.maxPrice) next.set('maxPrice', String(f.maxPrice));
    if (f.bedrooms) next.set('bedrooms', String(f.bedrooms));
    if (Array.isArray(f.amenities) && f.amenities.length > 0) next.set('amenities', f.amenities.join(','));
    if (f.sort && f.sort !== 'newest') next.set('sort', f.sort);
    setSearchParams(next);
  };

  const handlePageClick = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const seoMeta = useMemo(() => {
    const city = (filters.city || '').trim();
    const propertyType = (filters.propertyType || 'all').trim();
    const search = (filters.search || '').trim();

    const canonicalParams = new URLSearchParams();
    if (city) canonicalParams.set('city', city);
    if (propertyType && propertyType !== 'all') canonicalParams.set('propertyType', propertyType);
    if (page > 1) canonicalParams.set('page', String(page));
    const qs = canonicalParams.toString();
    const canonicalPath = `/properties${qs ? `?${qs}` : ''}`;

    const hasSpecificFilter = Boolean(city) || (propertyType && propertyType !== 'all') || page > 1;
    let computedTitle = 'Explore Verified Stays, Villas & Cabins';
    if (hasSpecificFilter) {
      const parts = [];
      if (propertyType && propertyType !== 'all') {
        parts.push(`${propertyType.charAt(0).toUpperCase()}${propertyType.slice(1)} stays`);
      } else {
        parts.push('Verified stays');
      }
      if (city) parts.push(`in ${city}`);
      if (page > 1) parts.push(`(Page ${page})`);
      computedTitle = parts.join(' ');
    }

    const origin = getSiteOrigin();
    return {
      title: computedTitle,
      description: city
        ? `Browse verified ${propertyType !== 'all' ? propertyType : 'villas, apartments, and cabins'} in ${city} with instant INR booking on Homexa.`
        : 'Browse verified vacation rentals, luxury pool villas, boutique apartments, and mountain cabins across India with instant INR checkout.',
      canonicalPath,
      noindex: Boolean(search),
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: computedTitle,
        url: `${origin}${canonicalPath}`,
      },
    };
  }, [filters.city, filters.propertyType, filters.search, page]);

  const getPaginationPages = () => {
    if (!pagination?.pages) return [];
    const totalPages = pagination.pages;
    const current = page;
    let start = Math.max(1, current - 2);
    let end = Math.min(totalPages, start + 4);
    if (end - start < 4) {
      start = Math.max(1, end - 4);
    }
    const pagesArr = [];
    for (let i = start; i <= end; i++) pagesArr.push(i);
    return pagesArr;
  };

  const hasActiveFilters = Boolean(
    filters.city ||
    filters.search ||
    (filters.propertyType && filters.propertyType !== 'all') ||
    filters.minPrice ||
    filters.maxPrice ||
    filters.bedrooms ||
    (filters.amenities && filters.amenities.length > 0)
  );

  return (
    <div className="min-h-screen transition-colors duration-150">
      <SeoHead
        title={seoMeta.title}
        description={seoMeta.description}
        canonicalPath={seoMeta.canonicalPath}
        noindex={seoMeta.noindex}
        jsonLd={seoMeta.jsonLd}
      />
      <div className="bg-[#fdfbf7]/95 dark:bg-[#1c1a18]/95 backdrop-blur-md border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10 sticky top-16 z-30 transition-colors">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5">
          <SearchFilters onSearch={handleSearch} />
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="font-display text-2xl font-medium text-[#1f1b16] dark:text-[#efe9de] tabular-nums">
              {pagination?.total ? `${pagination.total} ${pagination.total === 1 ? 'stay' : 'stays'}` : 'Stays'} {filters.city ? `in ${filters.city}` : ''}
            </h1>
            <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1 capitalize">
              {filters.propertyType !== 'all' ? `${filters.propertyType} • ` : ''}{filters.city || 'All destinations'}
            </p>
          </div>
          <div className="flex items-center gap-1 bg-[#efe9df]/70 dark:bg-[#1c1a18] rounded-[10px] p-1 border border-[#1f1b16]/10 dark:border-[#efe9de]/10 transition-colors">
            <button
              type="button"
              aria-label="Grid view"
              onClick={() => setViewMode('grid')}
              className={`relative p-2 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'text-[#1f1b16] dark:text-[#efe9de]'
                  : 'text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
              }`}
            >
              {viewMode === 'grid' && (
                <m.span
                  layoutId="properties-view-pill"
                  transition={SPRING_PILL}
                  className="absolute inset-0 rounded-lg bg-[#fdfbf7] dark:bg-[#262421] shadow-soft"
                />
              )}
              <FiGrid className="relative z-10 w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Map view"
              onClick={() => setViewMode('map')}
              className={`relative p-2 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'map'
                  ? 'text-[#1f1b16] dark:text-[#efe9de]'
                  : 'text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
              }`}
            >
              {viewMode === 'map' && (
                <m.span
                  layoutId="properties-view-pill"
                  transition={SPRING_PILL}
                  className="absolute inset-0 rounded-lg bg-[#fdfbf7] dark:bg-[#262421] shadow-soft"
                />
              )}
              <FiMap className="relative z-10 w-4 h-4" />
            </button>
          </div>
        </div>

        {(isPreview || hasSamplePreviews) && !loading && properties.length > 0 && (
          <div className="mb-6 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
            {isPreview
              ? 'Showing curated sample preview stays for this view. Live host listings appear first for instant booking as soon as they are published.'
              : 'Live host listings appear first, alongside curated sample preview stays while more homes are verified.'}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <FiLoader className="w-8 h-8 animate-spin text-primary-500 mb-3" />
            <p className="text-gray-600 dark:text-gray-400">Finding perfect stays...</p>
          </div>
        ) : viewMode === 'grid' ? (
          <>
            {properties.length === 0 ? (
              <div className="card text-center py-16 px-6">
                <div className="w-12 h-12 rounded-xl bg-[#efe9df] dark:bg-[#262421] text-[#7b7266] dark:text-[#8a847a] flex items-center justify-center mx-auto mb-4">
                  <FiHome className="w-6 h-6" />
                </div>
                <h2 className="font-medium text-lg text-[#1f1b16] dark:text-[#efe9de]">
                  {hasActiveFilters ? 'No stays found' : 'No live stays listed yet'}
                </h2>
                <p className="text-[#5e554a] dark:text-[#aaa398] text-sm mt-1 mb-5">
                  {hasActiveFilters
                    ? 'Try adjusting your filters or search'
                    : 'Add your first live property listing to start accepting bookings.'}
                </p>
                {hasActiveFilters ? (
                  <button
                    onClick={handleClearAll}
                    className="btn-primary text-sm cursor-pointer"
                  >
                    Clear all filters
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <Link to="/host/new" className="btn-primary text-sm">
                      List a property
                    </Link>
                    <button
                      onClick={() => dispatch(fetchProperties({ ...filters, page, limit: 12 }))}
                      className="btn-secondary text-sm cursor-pointer"
                    >
                      Refresh
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {properties.map((p, idx) => (
                  <m.div
                    key={p._id}
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={VIEWPORT_ONCE}
                    transition={{ duration: 0.36, delay: (idx % 4) * 0.04, ease: EASE_EDITORIAL }}
                  >
                    <PropertyCard property={p} />
                  </m.div>
                ))}
              </div>
            )}

            {pagination && pagination.pages > 1 && (
              <nav aria-label="Pagination" className="flex justify-center items-center gap-2 mt-12">
                {page > 1 ? (
                  <Link
                    to={buildPageHref(page - 1)}
                    onClick={handlePageClick}
                    className="btn-secondary !py-2 !px-4 text-sm"
                  >
                    Previous
                  </Link>
                ) : (
                  <span aria-disabled="true" className="btn-secondary !py-2 !px-4 text-sm opacity-50 cursor-not-allowed">
                    Previous
                  </span>
                )}
                <div className="flex gap-1">
                  {getPaginationPages().map((pageNum) => (
                    <Link
                      key={pageNum}
                      to={buildPageHref(pageNum)}
                      onClick={handlePageClick}
                      aria-current={page === pageNum ? 'page' : undefined}
                      className={`w-9 h-9 rounded-lg text-sm font-medium tabular-nums inline-flex items-center justify-center transition-colors ${
                        page === pageNum
                          ? 'bg-[#1f1b16] dark:bg-[#efe9de] text-[#efe9de] dark:text-[#1f1b16]'
                          : 'bg-[#fdfbf7] dark:bg-[#1c1a18] text-[#5e554a] dark:text-[#aaa398] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 hover:bg-[#efe9df] dark:hover:bg-[#262421]'
                      }`}
                    >
                      {pageNum}
                    </Link>
                  ))}
                </div>
                {page < pagination.pages ? (
                  <Link
                    to={buildPageHref(page + 1)}
                    onClick={handlePageClick}
                    className="btn-secondary !py-2 !px-4 text-sm"
                  >
                    Next
                  </Link>
                ) : (
                  <span aria-disabled="true" className="btn-secondary !py-2 !px-4 text-sm opacity-50 cursor-not-allowed">
                    Next
                  </span>
                )}
              </nav>
            )}
          </>
        ) : (
          <div className="grid lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3 order-2 lg:order-1">
              <div className="grid sm:grid-cols-2 gap-6 max-h-[800px] overflow-y-auto pr-2">
                {properties.map(p => <PropertyCard key={p._id} property={p} />)}
              </div>
            </div>
            <div className="lg:col-span-2 order-1 lg:order-2 lg:sticky lg:top-[180px] h-fit">
              <Suspense fallback={<div className="h-[700px] rounded-2xl shimmer" />}>
                <PropertyMap properties={properties} height="700px" />
              </Suspense>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Properties;
