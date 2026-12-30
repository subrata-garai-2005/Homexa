import { useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { FiSearch, FiSliders, FiX, FiMapPin, FiHome, FiGrid, FiLayers, FiSun, FiCompass, FiAnchor, FiAward, FiFeather } from 'react-icons/fi';
import { useDispatch, useSelector } from 'react-redux';
import { setFilters, clearFilters } from '../../store/slices/propertySlice';
import { EASE_EDITORIAL, SPRING_PILL } from '../../utils/motion';

const propertyTypes = [
  { value: 'all', label: 'All', icon: FiHome },
  { value: 'apartment', label: 'Apartments', icon: FiGrid },
  { value: 'house', label: 'Houses', icon: FiLayers },
  { value: 'villa', label: 'Villas', icon: FiSun },
  { value: 'cabin', label: 'Cabins', icon: FiCompass },
  { value: 'beachfront', label: 'Beachfront', icon: FiAnchor },
  { value: 'luxury', label: 'Luxury', icon: FiAward },
  { value: 'unique', label: 'Unique', icon: FiFeather },
];

const amenitiesList = ['wifi', 'kitchen', 'pool', 'ac', 'parking', 'gym', 'pets', 'workspace'];

const SearchFilters = ({ onSearch }) => {
  const dispatch = useDispatch();
  const filters = useSelector(s => s.properties.filters);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [localSearch, setLocalSearch] = useState(filters.search || '');
  const [prevSearch, setPrevSearch] = useState(filters.search || '');

  // Keep local search input in sync when filters change from outside (URL or Clear All)
  const normalizedSearch = filters.search || '';
  if (normalizedSearch !== prevSearch) {
    setPrevSearch(normalizedSearch);
    setLocalSearch(normalizedSearch);
  }

  const handleSearch = () => {
    const updated = { ...filters, search: localSearch };
    dispatch(setFilters({ search: localSearch }));
    onSearch?.(updated);
  };

  const handleTypeChange = (type) => {
    const newFilters = { propertyType: type };
    dispatch(setFilters(newFilters));
    onSearch?.({ ...filters, ...newFilters });
  };

  const handleAmenityToggle = (amenity) => {
    const current = filters.amenities || [];
    const updated = current.includes(amenity) ? current.filter(a => a !== amenity) : [...current, amenity];
    dispatch(setFilters({ amenities: updated }));
  };

  const applyAdvanced = () => {
    onSearch?.(filters);
    setShowAdvanced(false);
  };

  return (
    <div className="space-y-4">
      {/* Main search bar */}
      <div className="bg-[#fdfbf7] dark:bg-[#1c1a18] rounded-2xl shadow-large border border-[#1f1b16]/10 dark:border-[#efe9de]/10 max-w-4xl mx-auto p-2 transition-colors focus-within:border-primary-500/60 focus-within:ring-2 focus-within:ring-primary-500/15">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          {/* Destination / Keyword Input */}
          <div className="flex-1 flex items-center gap-2.5 px-3.5 py-2 sm:py-1">
            <FiSearch className="w-4 h-4 text-[#7b7266] dark:text-[#8a847a] shrink-0" aria-hidden="true" />
            <input
              type="text"
              name="search"
              aria-label="Search destination or keyword"
              placeholder="Search destination or villa"
              value={localSearch}
              onChange={e => setLocalSearch(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSearch()}
              className="w-full bg-transparent focus:outline-none text-sm placeholder-[#7b7266] dark:placeholder-[#8a847a] text-[#1f1b16] dark:text-[#efe9de]"
            />
          </div>

          <div className="hidden sm:block w-px h-7 bg-[#1f1b16]/10 dark:bg-[#efe9de]/10" />

          {/* City & Filters Controls */}
          <div className="flex items-center gap-2 px-1 pb-1 sm:pb-0">
            <div className="relative flex-1 sm:flex-initial">
              <FiMapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7b7266] dark:text-[#8a847a]" aria-hidden="true" />
              <input
                type="text"
                name="city"
                aria-label="City"
                placeholder="City"
                value={filters.city || ''}
                onChange={e => dispatch(setFilters({ city: e.target.value }))}
                onKeyDown={e => e.key === 'Enter' && handleSearch()}
                className="w-full sm:w-32 pl-9 pr-3 py-2 bg-[#f7f4ee] dark:bg-[#262421] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 border border-[#1f1b16]/10 dark:border-[#efe9de]/10 text-[#1f1b16] dark:text-[#efe9de] placeholder-[#7b7266] dark:placeholder-[#8a847a]"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              title="More filters"
              aria-label="More filters"
              aria-expanded={showAdvanced}
              className={`p-2.5 rounded-lg border transition-colors shrink-0 cursor-pointer ${
                showAdvanced
                  ? 'border-primary-500 bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400'
                  : 'border-[#1f1b16]/10 dark:border-[#efe9de]/10 hover:bg-[#efe9df] dark:hover:bg-[#262421] text-[#5e554a] dark:text-[#aaa398]'
              }`}
            >
              <FiSliders className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleSearch}
              aria-label="Search stays"
              className="bg-primary-500 hover:bg-primary-600 text-white px-4 py-2 rounded-lg transition-[background-color,transform] duration-150 flex items-center justify-center gap-2 text-sm font-medium shrink-0 active:scale-[0.98] cursor-pointer"
            >
              <FiSearch className="w-4 h-4" aria-hidden="true" />
              <span>Search</span>
            </button>
          </div>
        </div>
      </div>

      {/* Property type tabs */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 max-w-[1440px] mx-auto px-1">
        {propertyTypes.map(type => {
          const isActive = filters.propertyType === type.value;
          return (
            <button
              key={type.value}
              type="button"
              onClick={() => handleTypeChange(type.value)}
              className={`relative flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors border cursor-pointer ${
                isActive
                  ? 'text-[#efe9de] border-[#1f1b16] dark:text-[#1f1b16] dark:border-[#efe9de]'
                  : 'bg-[#fdfbf7] dark:bg-[#1c1a18] text-[#5e554a] dark:text-[#aaa398] border-[#1f1b16]/10 dark:border-[#efe9de]/10 hover:border-[#1f1b16]/25 dark:hover:border-[#efe9de]/25'
              }`}
            >
              {isActive && (
                <m.span
                  layoutId="property-type-pill"
                  transition={SPRING_PILL}
                  className="absolute inset-0 rounded-[7px] bg-[#1f1b16] dark:bg-[#efe9de] -z-0"
                />
              )}
              <type.icon className="relative z-10 w-3.5 h-3.5 shrink-0 text-current" aria-hidden="true" />
              <span className="relative z-10">{type.label}</span>
            </button>
          );
        })}
      </div>

      {/* Advanced filters */}
      <AnimatePresence>
        {showAdvanced && (
          <m.div
            initial={{ opacity: 0, y: -8, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
            className="bg-[#fdfbf7] dark:bg-[#1c1a18] rounded-2xl shadow-medium border border-[#1f1b16]/10 dark:border-[#efe9de]/10 p-6 max-w-4xl mx-auto text-[#1f1b16] dark:text-[#efe9de] transition-colors"
          >
          <div className="flex justify-between items-center mb-6">
            <h3 className="font-medium text-[#1f1b16] dark:text-[#efe9de]">Filters</h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  dispatch(clearFilters());
                  setLocalSearch('');
                  onSearch?.({
                    search: '',
                    city: '',
                    propertyType: 'all',
                    minPrice: '',
                    maxPrice: '',
                    bedrooms: '',
                    amenities: [],
                    sort: 'newest'
                  });
                }}
                className="text-sm text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de] underline cursor-pointer"
              >
                Clear all
              </button>
              <button
                type="button"
                aria-label="Close filters"
                onClick={() => setShowAdvanced(false)}
                className="p-2 hover:bg-[#efe9df] dark:hover:bg-[#262421] rounded-lg cursor-pointer"
              >
                <FiX />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="text-sm font-medium mb-2 block text-[#5e554a] dark:text-[#aaa398]">Price range (per night)</label>
              <div className="flex gap-2">
                <input type="number" placeholder="Min ₹" value={filters.minPrice || ''} onChange={e => dispatch(setFilters({ minPrice: e.target.value }))} className="input-field !py-2.5 text-sm" />
                <input type="number" placeholder="Max ₹" value={filters.maxPrice || ''} onChange={e => dispatch(setFilters({ maxPrice: e.target.value }))} className="input-field !py-2.5 text-sm" />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block text-[#5e554a] dark:text-[#aaa398]">Bedrooms</label>
              <select value={filters.bedrooms || ''} onChange={e => dispatch(setFilters({ bedrooms: e.target.value }))} className="input-field !py-2.5 text-sm">
                <option value="">Any</option>
                <option value="1">1+</option>
                <option value="2">2+</option>
                <option value="3">3+</option>
                <option value="4">4+</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block text-[#5e554a] dark:text-[#aaa398]">Sort by</label>
              <select value={filters.sort || 'newest'} onChange={e => dispatch(setFilters({ sort: e.target.value }))} className="input-field !py-2.5 text-sm">
                <option value="newest">Newest</option>
                <option value="price_low">Price: Low to High</option>
                <option value="price_high">Price: High to Low</option>
                <option value="rating">Highest Rated</option>
              </select>
            </div>
          </div>

          <div className="mt-6">
            <label className="text-sm font-medium mb-3 block text-[#5e554a] dark:text-[#aaa398]">Amenities</label>
            <div className="flex flex-wrap gap-2">
              {amenitiesList.map(amenity => (
                <button
                  key={amenity}
                  onClick={() => handleAmenityToggle(amenity)}
                  className={`px-3.5 py-2 rounded-lg text-sm border capitalize transition-colors cursor-pointer ${
                    filters.amenities?.includes(amenity) 
                      ? 'bg-[#1f1b16] dark:bg-[#efe9de] text-[#efe9de] dark:text-[#1f1b16] border-[#1f1b16] dark:border-[#efe9de]' 
                      : 'bg-[#f7f4ee] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] border-[#1f1b16]/10 dark:border-[#efe9de]/10 hover:border-[#1f1b16]/25 dark:hover:border-[#efe9de]/25'
                  }`}
                >
                  {amenity}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 flex justify-end gap-3">
            <button onClick={() => setShowAdvanced(false)} className="btn-secondary cursor-pointer">Cancel</button>
            <button onClick={applyAdvanced} className="btn-primary cursor-pointer">Show results</button>
          </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SearchFilters;
