import Razorpay from 'razorpay';

let razorpayInstance = null;
let cachedKeyFingerprint = '';

export const getRazorpay = () => {
  const key_id = String(process.env.RAZORPAY_KEY_ID || '').trim();
  const key_secret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();

  if (!key_id || !key_secret) {
    razorpayInstance = null;
    cachedKeyFingerprint = '';
    console.log('⚠️ Razorpay not configured - using mock payments');
    return null;
  }

  const fingerprint = `${key_id}:${key_secret}`;
  if (razorpayInstance && cachedKeyFingerprint === fingerprint) {
    return razorpayInstance;
  }

  razorpayInstance = new Razorpay({
    key_id,
    key_secret
  });
  cachedKeyFingerprint = fingerprint;

  return razorpayInstance;
};

export default getRazorpay;
