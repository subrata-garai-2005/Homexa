import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchProperties } from '../../store/slices/propertySlice';
import PropertyMap from '../../components/map/PropertyMap';
import PropertyCard from '../../components/property/PropertyCard';
import SeoHead from '../../components/seo/SeoHead';
import { buildMapJsonLd } from '../../utils/seo';
import { FiMap } from 'react-icons/fi';

const MapView = () => {
  const dispatch = useDispatch();
  const { properties } = useSelector(s => s.properties);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    dispatch(fetchProperties({ limit: 100 }));
  }, [dispatch]);

  return (
    <div className="min-h-screen transition-colors">
      <SeoHead
        title="Interactive Stay Map Across India"
        description="Explore Homexa vacation rentals, villas, and heritage homes on an interactive map with live nightly INR pricing across India."
        canonicalPath="/map"
        jsonLd={buildMapJsonLd()}
      />
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="font-display text-3xl font-medium flex items-center gap-2.5 text-[#1f1b16] dark:text-[#efe9de]">
              <FiMap className="w-6 h-6 text-[#5e554a] dark:text-[#aaa398]" /> Explore on map
            </h1>
            <p className="text-[#5e554a] dark:text-[#aaa398] mt-1 text-sm tabular-nums">
              {properties.length} stays across India • Select a pin to preview
            </p>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <PropertyMap properties={properties} height="76vh" onMarkerClick={setSelected} />
          </div>
          <div className="space-y-4 max-h-[76vh] overflow-y-auto pr-2">
            <h2 className="font-medium text-sm sticky top-0 bg-[#f7f4ee] dark:bg-[#161513] text-[#1f1b16] dark:text-[#efe9de] py-2 z-10 border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10">
              All properties ({properties.length})
            </h2>
            {properties.map(p => (
              <div key={p._id} className={`transition-colors ${selected?._id === p._id ? 'ring-2 ring-primary-500 rounded-xl' : ''}`}>
                <PropertyCard property={p} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MapView;
