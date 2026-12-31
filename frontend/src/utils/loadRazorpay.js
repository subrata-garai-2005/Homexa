let razorpayPromise = null;

export const loadRazorpayCheckout = () => {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayPromise) return razorpayPromise;

  razorpayPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      razorpayPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return razorpayPromise;
};

export const formatRazorpayFailureMessage = (error) => {
  const description = error?.description || '';
  const reason = error?.reason || '';
  const combined = `${description} ${reason}`.trim();
  if (/international/i.test(combined)) {
    return 'International cards are not enabled on this checkout yet. Please pay with UPI, QR code, net banking, or an Indian debit/credit card.';
  }
  const detail = description || reason || 'Payment failed';
  return `Payment attempt failed: ${detail}. You can try again or choose another payment method.`;
};
