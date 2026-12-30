import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { FiGithub, FiTwitter, FiInstagram } from 'react-icons/fi';

const Footer = () => {
  const { isAuthenticated, user } = useSelector(s => s.auth);
  const isAdmin = user?.role === 'admin';
  return (
    <footer className="bg-[#fdfbf7] dark:bg-[#1c1a18] border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10 mt-16 transition-colors">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-8">
          <div className="col-span-2">
            <Link to="/" className="inline-flex items-center gap-2.5 mb-4">
              <div className="w-8 h-8 rounded-lg bg-primary-500 flex items-center justify-center text-white font-semibold text-base">H</div>
              <span className="font-display font-semibold text-lg text-[#1f1b16] dark:text-[#efe9de]">Homexa</span>
            </Link>
            <p className="text-sm text-[#5e554a] dark:text-[#aaa398] leading-relaxed max-w-xs">
              Curated villas, heritage courtyards, and mountain cabins across India, managed by Homexa with instant Razorpay booking.
            </p>
            <div className="flex gap-2.5 mt-5">
              <a href="https://twitter.com" target="_blank" rel="noopener noreferrer" aria-label="Homexa on Twitter" className="w-9 h-9 rounded-lg bg-[#efe9df]/80 dark:bg-[#262421] flex items-center justify-center text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de] transition-colors"><FiTwitter className="w-4 h-4" /></a>
              <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" aria-label="Homexa on Instagram" className="w-9 h-9 rounded-lg bg-[#efe9df]/80 dark:bg-[#262421] flex items-center justify-center text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de] transition-colors"><FiInstagram className="w-4 h-4" /></a>
              <a href="https://github.com" target="_blank" rel="noopener noreferrer" aria-label="Homexa on GitHub" className="w-9 h-9 rounded-lg bg-[#efe9df]/80 dark:bg-[#262421] flex items-center justify-center text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de] transition-colors"><FiGithub className="w-4 h-4" /></a>
            </div>
          </div>

          <div>
            <p className="font-medium text-sm mb-3 text-[#1f1b16] dark:text-[#efe9de]">Explore</p>
            <ul className="space-y-2 text-sm text-[#5e554a] dark:text-[#aaa398]">
              <li><Link to="/properties" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">All stays</Link></li>
              <li><Link to="/map" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Map view</Link></li>
              <li><Link to="/services" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Services &amp; pricing</Link></li>
              <li><Link to="/about" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">About us</Link></li>
            </ul>
          </div>

          <div>
            <p className="font-medium text-sm mb-3 text-[#1f1b16] dark:text-[#efe9de]">
              {isAuthenticated ? 'Account' : 'Destinations'}
            </p>
            {isAuthenticated ? (
              <ul className="space-y-2 text-sm text-[#5e554a] dark:text-[#aaa398]">
                <li><Link to="/my-bookings" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">My bookings</Link></li>
                <li><Link to="/wishlist" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Wishlist</Link></li>
                {isAdmin && (
                  <>
                    <li><Link to="/admin/dashboard" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Admin panel</Link></li>
                    <li><Link to="/host/dashboard" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Manage stays</Link></li>
                  </>
                )}
                <li><Link to="/profile" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Profile &amp; settings</Link></li>
              </ul>
            ) : (
              <ul className="space-y-2 text-sm text-[#5e554a] dark:text-[#aaa398]">
                <li><Link to="/properties?city=Goa" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Villas in Goa</Link></li>
                <li><Link to="/properties?city=Jaipur" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Heritage stays in Jaipur</Link></li>
                <li><Link to="/properties?city=Manali" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Cabins in Manali</Link></li>
                <li><Link to="/properties?city=Kerala" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Backwaters in Kerala</Link></li>
              </ul>
            )}
          </div>

          <div>
            <p className="font-medium text-sm mb-3 text-[#1f1b16] dark:text-[#efe9de]">Support</p>
            <ul className="space-y-2 text-sm text-[#5e554a] dark:text-[#aaa398]">
              <li><Link to="/contact" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Contact us</Link></li>
              <li><Link to="/refund-policy" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Refund &amp; cancellation</Link></li>
              <li><button type="button" onClick={() => window.dispatchEvent(new CustomEvent('open-homexa', { detail: { tab: 'chat' } }))} className="hover:text-[#1f1b16] dark:hover:text-[#efe9de] cursor-pointer">Travel concierge</button></li>
              <li><button type="button" onClick={() => window.dispatchEvent(new CustomEvent('open-homexa', { detail: { tab: 'planner' } }))} className="hover:text-[#1f1b16] dark:hover:text-[#efe9de] cursor-pointer">Trip planner</button></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10 flex flex-col md:flex-row justify-between items-center gap-4 text-sm text-[#7b7266] dark:text-[#8a847a]">
          <p>© 2026 Homexa. Curated stays across India.</p>
          <div className="flex flex-wrap justify-center gap-5">
            <Link to="/privacy-policy" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Terms &amp; Conditions</Link>
            <Link to="/refund-policy" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Refund Policy</Link>
            <Link to="/contact" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Contact</Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
