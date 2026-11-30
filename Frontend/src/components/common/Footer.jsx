import { Link } from 'react-router-dom';
import { FiHeart, FiGithub, FiTwitter, FiInstagram } from 'react-icons/fi';

const Footer = () => {
  return (
    <footer className="bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800 mt-16 transition-colors">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-8">
          <div className="col-span-2">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-lg bg-primary-500 flex items-center justify-center text-white font-bold">H</div>
              <span className="font-display font-bold text-xl text-gray-900 dark:text-white">Home<span className="text-primary-500">xa</span></span>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed max-w-xs">
              Find your perfect stay anywhere in the world. Curated homes, villas, cabins and unique stays with AI-powered discovery.
            </p>
            <div className="flex gap-3 mt-5">
              <a href="https://twitter.com" target="_blank" rel="noopener noreferrer" aria-label="Homexa on Twitter" className="w-9 h-9 rounded-full bg-gray-50 dark:bg-gray-800 flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"><FiTwitter className="w-4 h-4" /></a>
              <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" aria-label="Homexa on Instagram" className="w-9 h-9 rounded-full bg-gray-50 dark:bg-gray-800 flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"><FiInstagram className="w-4 h-4" /></a>
              <a href="https://github.com" target="_blank" rel="noopener noreferrer" aria-label="Homexa on GitHub" className="w-9 h-9 rounded-full bg-gray-50 dark:bg-gray-800 flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"><FiGithub className="w-4 h-4" /></a>
            </div>
          </div>
          <div>
            <p className="font-semibold text-sm mb-4 text-gray-900 dark:text-white">Explore</p>
            <ul className="space-y-2.5 text-sm text-gray-600 dark:text-gray-400">
              <li><Link to="/properties" className="hover:text-gray-900 dark:hover:text-white">All Stays</Link></li>
              <li><Link to="/properties?propertyType=villa" className="hover:text-gray-900 dark:hover:text-white">Villas</Link></li>
              <li><Link to="/properties?propertyType=cabin" className="hover:text-gray-900 dark:hover:text-white">Cabins</Link></li>
              <li><Link to="/map" className="hover:text-gray-900 dark:hover:text-white">Map View</Link></li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-sm mb-4 text-gray-900 dark:text-white">Hosting</p>
            <ul className="space-y-2.5 text-sm text-gray-600 dark:text-gray-400">
              <li><Link to="/host" className="hover:text-gray-900 dark:hover:text-white">Host Dashboard</Link></li>
              <li><Link to="/host/new" className="hover:text-gray-900 dark:hover:text-white">List Property</Link></li>
              <li><Link to="/properties?propertyType=luxury" className="hover:text-gray-900 dark:hover:text-white">Luxury Stays</Link></li>
              <li><Link to="/properties?propertyType=beachfront" className="hover:text-gray-900 dark:hover:text-white">Beachfront Homes</Link></li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-sm mb-4 text-gray-900 dark:text-white">Support</p>
            <ul className="space-y-2.5 text-sm text-gray-600 dark:text-gray-400">
              <li><button type="button" onClick={() => window.dispatchEvent(new CustomEvent('open-homexa', { detail: { tab: 'chat' } }))} className="hover:text-gray-900 dark:hover:text-white cursor-pointer">Help &amp; Concierge</button></li>
              <li><button type="button" onClick={() => window.dispatchEvent(new CustomEvent('open-homexa', { detail: { tab: 'planner' } }))} className="hover:text-gray-900 dark:hover:text-white cursor-pointer">Trip Planner</button></li>
              <li><Link to="/bookings" className="hover:text-gray-900 dark:hover:text-white">My Trips</Link></li>
              <li><button type="button" onClick={() => window.dispatchEvent(new CustomEvent('open-homexa'))} className="hover:text-gray-900 dark:hover:text-white flex items-center gap-1.5 cursor-pointer">Ask Homexa <span className="text-[10px] bg-primary-500 text-white px-1.5 py-0.5 rounded-full font-semibold">AI</span></button></li>
            </ul>
          </div>
        </div>
        <div className="mt-12 pt-8 border-t border-gray-100 dark:border-gray-800 flex flex-col md:flex-row justify-between items-center gap-4 text-sm text-gray-500 dark:text-gray-400">
          <p className="flex items-center gap-1">© 2026 Homexa. Crafted with <FiHeart className="w-4 h-4 text-primary-500 fill-primary-500" /> for travelers.</p>
          <div className="flex gap-6">
            <Link to="/properties" className="hover:text-gray-900 dark:hover:text-white">Explore</Link>
            <Link to="/map" className="hover:text-gray-900 dark:hover:text-white">Destinations</Link>
            <a href="/sitemap.xml" className="hover:text-gray-900 dark:hover:text-white">Sitemap</a>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
