import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchProperties, setFilters, clearFilters } from '../../store/slices/propertySlice';
import PropertyCard from '../../components/property/PropertyCard';
import SearchFilters from '../../components/property/SearchFilters';
import PropertyMap from '../../components/map/PropertyMap';
import { FiGrid, FiMap, FiLoader, FiHome } from 'react-icons/fi';

const Properties = () => {
  const dispatch = useDispatch();
  const { properties, loading, pagination, filters } = useSelector(s => s.properties);
  const [searchParams, setSearchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState('grid'); // grid | map
  const [page, setPage] = useState(1);

  const searchKey = searchParams.toString();

  // Sync URL query params into Redux filters only when the URL query itself changes
  useEffect(() => {
    const params = new URLSearchParams(searchKey);
    const updates = {};
    if (params.has('city')) updates.city = params.get('city') || '';
    if (params.has('propertyType')) updates.propertyType = params.get('propertyType') || 'all';
    if (params.has('search')) updates.search = params.get('search') || '';
    if (params.has('maxPrice')) updates.maxPrice = params.get('maxPrice') || '';
    if (params.has('minPrice')) updates.minPrice = params.get('minPrice') || '';
    if (Object.keys(updates).length > 0) {
      dispatch(setFilters(updates));
    }
  }, [searchKey, dispatch]);

  // Debounce property fetching to prevent per-keystroke API request bursts
  useEffect(() => {
    const timer = setTimeout(() => {
      dispatch(fetchProperties({ ...filters, page, limit: 12 }));
    }, 350);
    return () => clearTimeout(timer);
  }, [dispatch, page, filters]);

  const handleClearAll = () => {
    setPage(1);
    dispatch(clearFilters());
    if (searchKey) setSearchParams({});
  };

  const handleSearch = () => {
    setPage(1);
  };

  const handlePageChange = (newPage) => {
    setPage(newPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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

  return (
    <div className="min-h-screen transition-colors duration-150">
      <div className="bg-[#fdfbf7]/95 dark:bg-[#1c1a18]/95 backdrop-blur-md border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10 sticky top-16 z-30 transition-colors">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5">
          <SearchFilters onSearch={handleSearch} />
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="font-display text-2xl font-medium text-[#1f1b16] dark:text-[#efe9de] tabular-nums">
              {pagination?.total ? `${pagination.total} stays` : 'Stays'} {filters.city ? `in ${filters.city}` : ''}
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
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[#fdfbf7] dark:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] shadow-soft'
                  : 'text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
              }`}
            >
              <FiGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Map view"
              onClick={() => setViewMode('map')}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'map'
                  ? 'bg-[#fdfbf7] dark:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] shadow-soft'
                  : 'text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
              }`}
            >
              <FiMap className="w-4 h-4" />
            </button>
          </div>
        </div>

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
                <h3 className="font-medium text-lg text-[#1f1b16] dark:text-[#efe9de]">No stays found</h3>
                <p className="text-[#5e554a] dark:text-[#aaa398] text-sm mt-1 mb-5">Try adjusting your filters or search</p>
                <button
                  onClick={handleClearAll}
                  className="btn-primary text-sm cursor-pointer"
                >
                  Clear all filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {properties.map(p => <PropertyCard key={p._id} property={p} />)}
              </div>
            )}

            {pagination && pagination.pages > 1 && (
              <div className="flex justify-center items-center gap-2 mt-12">
                <button
                  disabled={page === 1}
                  onClick={() => handlePageChange(page - 1)}
                  className="btn-secondary !py-2 !px-4 text-sm disabled:opacity-50 cursor-pointer"
                >
                  Previous
                </button>
                <div className="flex gap-1">
                  {getPaginationPages().map((pageNum) => (
                    <button
                      key={pageNum}
                      onClick={() => handlePageChange(pageNum)}
                      className={`w-9 h-9 rounded-lg text-sm font-medium tabular-nums cursor-pointer transition-colors ${
                        page === pageNum
                          ? 'bg-[#1f1b16] dark:bg-[#efe9de] text-[#efe9de] dark:text-[#1f1b16]'
                          : 'bg-[#fdfbf7] dark:bg-[#1c1a18] text-[#5e554a] dark:text-[#aaa398] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 hover:bg-[#efe9df] dark:hover:bg-[#262421]'
                      }`}
                    >
                      {pageNum}
                    </button>
                  ))}
                </div>
                <button
                  disabled={page === pagination.pages}
                  onClick={() => handlePageChange(page + 1)}
                  className="btn-secondary !py-2 !px-4 text-sm disabled:opacity-50 cursor-pointer"
                >
                  Next
                </button>
              </div>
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
              <PropertyMap properties={properties} height="700px" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Properties;
