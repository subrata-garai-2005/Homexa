import { Link } from 'react-router-dom';
import { SITE_CONTACT } from '../../data/siteInfo';
import SeoHead from '../../components/seo/SeoHead';

const tiers = [
  {
    window: '7 or more days before check-in',
    refund: '90% refund',
    notes: 'Guest cancellation of a paid reservation receives 90% of the total paid booking amount.'
  },
  {
    window: '2 to 6 days before check-in',
    refund: '50% refund',
    notes: 'Guest cancellation between 48 hours and 6 days prior to check-in receives 50% of the total paid amount.'
  },
  {
    window: 'Less than 48 hours before check-in',
    refund: 'No refund (0%)',
    notes: 'Guest cancellations within 48 hours of check-in, or after check-in has begun, are non-refundable.'
  },
  {
    window: 'Host cancellation or date conflict',
    refund: '100% refund',
    notes: 'If a host or administrator cancels a paid booking, or if concurrent checkout causes a date conflict, 100% is refunded automatically.'
  }
];

const RefundPolicy = () => {
  return (
    <div className="min-h-screen transition-colors">
      <SeoHead
        title="Refund & Cancellation Policy"
        description="Clear cancellation windows and Razorpay refund timelines for Homexa stay reservations."
        canonicalPath="/refund-policy"
      />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
        <div>
          <p className="text-xs font-medium text-primary-600 dark:text-primary-400 mb-2">Legal</p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
            Refund and Cancellation Policy
          </h1>
          <p className="mt-2 text-sm text-[#5e554a] dark:text-[#aaa398]">
            Effective date: December 12, 2026 • Clear cancellation windows and Razorpay refund timelines.
          </p>
        </div>

        {/* Refund Tiers Table */}
        <div className="card p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="font-display text-lg font-medium text-[#1f1b16] dark:text-[#efe9de]">
              Cancellation refund schedule
            </h2>
            <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1">
              Refund amounts are calculated automatically from your scheduled check-in date when you cancel from My Trips.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10 text-xs text-[#7b7266] dark:text-[#8a847a]">
                  <th className="py-3 pr-4 font-medium">Cancellation window</th>
                  <th className="py-3 pr-4 font-medium">Refund amount</th>
                  <th className="py-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f1b16]/10 dark:divide-[#efe9de]/10">
                {tiers.map((t) => (
                  <tr key={t.window}>
                    <td className="py-3.5 pr-4 font-medium text-[#1f1b16] dark:text-[#efe9de] whitespace-nowrap">{t.window}</td>
                    <td className="py-3.5 pr-4 font-medium text-primary-600 dark:text-primary-400 tabular-nums whitespace-nowrap">{t.refund}</td>
                    <td className="py-3.5 text-[#5e554a] dark:text-[#aaa398]">{t.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <section className="space-y-2.5 pt-2">
            <h2 className="font-display text-lg font-medium text-[#1f1b16] dark:text-[#efe9de]">
              Processing timelines &amp; how to cancel
            </h2>
            <p className="text-sm text-[#5e554a] dark:text-[#aaa398] leading-relaxed">
              1. Open <Link to="/bookings" className="text-[#1f1b16] dark:text-[#efe9de] underline hover:text-primary-600">My Trips</Link>, select the reservation you want to cancel, and confirm cancellation before check-in begins.
            </p>
            <p className="text-sm text-[#5e554a] dark:text-[#aaa398] leading-relaxed">
              2. Approved refunds are marked as pending immediately and settled back to your original UPI, card, or bank account via Razorpay within 5–7 business days depending on your issuing bank.
            </p>
            <p className="text-sm text-[#5e554a] dark:text-[#aaa398] leading-relaxed">
              3. Pending unpaid reservations can be cancelled at any time without charge and automatically release after 30 minutes if payment is not completed.
            </p>
          </section>

          <section className="pt-6 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10 space-y-2 text-sm text-[#5e554a] dark:text-[#aaa398]">
            <h2 className="font-display text-base font-medium text-[#1f1b16] dark:text-[#efe9de]">
              Refund support desk
            </h2>
            <p>Email: <a href={`mailto:${SITE_CONTACT.email}`} className="text-[#1f1b16] dark:text-[#efe9de] underline hover:text-primary-600">{SITE_CONTACT.email}</a></p>
            <p>Phone: <a href={`tel:${SITE_CONTACT.phone}`} className="text-[#1f1b16] dark:text-[#efe9de] tabular-nums hover:text-primary-600">{SITE_CONTACT.phone}</a></p>
            <p>Office address: {SITE_CONTACT.address}</p>
            <p>Support hours: {SITE_CONTACT.supportHours}</p>
          </section>
        </div>

        <div className="flex flex-wrap gap-4 text-sm text-[#5e554a] dark:text-[#aaa398]">
          <Link to="/privacy-policy" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de] underline">Privacy Policy</Link>
          <Link to="/terms" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de] underline">Terms and Conditions</Link>
          <Link to="/contact" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de] underline">Contact Us</Link>
        </div>
      </div>
    </div>
  );
};

export default RefundPolicy;
