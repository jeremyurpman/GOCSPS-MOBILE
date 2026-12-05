import { loadStripe, Stripe } from '@stripe/stripe-js';

let stripePromise: Promise<Stripe | null> | null = null;

export interface PaymentConfig {
  hasStripeSecret: boolean;
  publishableKey?: string;
  payoutProvider: string;
  supportedBanks: string;
  instructions: string[];
}

export interface CheckoutPayload {
  planId: string;
  planName: string;
  price: number;
  billingCycle: 'month' | 'year';
  userEmail?: string;
}

export interface CheckoutResponse {
  isLiveStripe: boolean;
  checkoutUrl?: string | null;
  sessionId?: string;
  receiptId?: string;
  message: string;
  planName: string;
  amountPaid: string;
  billingCycle?: string;
}

/**
 * Lazy initialization helper for Stripe.js
 * Safely loads the official Stripe client library without blocking module execution
 */
export async function getStripe(publishableKey?: string): Promise<Stripe | null> {
  const envKey = (import.meta as any).env?.VITE_STRIPE_PUBLISHABLE_KEY;
  const keyToUse =
    publishableKey ||
    envKey ||
    'pk_test_51MockKeyForStripeInitialization1234567890';

  if (!stripePromise) {
    stripePromise = loadStripe(keyToUse).catch((err) => {
      console.warn('Stripe.js load warning:', err);
      return null;
    });
  }
  return stripePromise;
}

/**
 * Fetch backend payment configuration & status
 */
export async function getPaymentConfig(): Promise<PaymentConfig> {
  try {
    const res = await fetch('/api/payment-config');
    if (!res.ok) throw new Error('Failed to load payment config');
    return await res.json();
  } catch (error) {
    console.warn('Error fetching payment config:', error);
    return {
      hasStripeSecret: false,
      payoutProvider: 'Stripe Payouts (Direct Bank ACH / Debit Card)',
      supportedBanks: 'All US & Global Banks (Chase, Bank of America, Wells Fargo, etc.)',
      instructions: [],
    };
  }
}

/**
 * Create Checkout Session via Backend API and process secure transaction
 */
export async function processPaywallCheckout(payload: CheckoutPayload): Promise<CheckoutResponse> {
  const response = await fetch('/api/create-checkout-session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Failed to process checkout session');
  }

  const data: CheckoutResponse = await response.json();

  // Handle redirect using Stripe.js if available or direct URL
  if (data.isLiveStripe && data.sessionId) {
    const stripe = await getStripe();
    if (stripe && typeof (stripe as any).redirectToCheckout === 'function') {
      // Attempt Stripe.js SDK redirect for maximum security
      try {
        const { error } = await (stripe as any).redirectToCheckout({
          sessionId: data.sessionId,
        });
        if (error) {
          console.warn('Stripe.js redirect fallback:', error.message);
        }
      } catch (err) {
        console.warn('Redirecting via checkout URL fallback...');
      }
    }
  }

  return data;
}
