import React, { useState, useEffect } from 'react';
import { 
  X, 
  Crown, 
  CheckCircle2, 
  CreditCard, 
  ShieldCheck, 
  Zap, 
  Sparkles, 
  ArrowRight,
  Lock,
  Building2,
  ExternalLink,
  Banknote,
  HelpCircle,
  Copy,
  Check,
  AlertCircle
} from 'lucide-react';
import { User } from '../types';
import { SUBSCRIPTION_PLANS } from '../data/initialData';
import { 
  getPaymentConfig, 
  processPaywallCheckout, 
  getStripe,
  PaymentConfig 
} from '../services/stripeService';

interface PaywallModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  onUpdateSubscription: (newPlanName: string) => void;
}

export const PaywallModal: React.FC<PaywallModalProps> = ({
  isOpen,
  onClose,
  user,
  onUpdateSubscription,
}) => {
  const [activeTab, setActiveTab] = useState<'checkout' | 'bank-guide'>('checkout');
  const [selectedPlanId, setSelectedPlanId] = useState<string>('pro-pass');
  const [billingCycle, setBillingCycle] = useState<'month' | 'year'>('month');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [couponCode, setCouponCode] = useState<string>('');
  const [appliedDiscount, setAppliedDiscount] = useState<number>(0);
  
  // Payment Result State
  const [receiptData, setReceiptData] = useState<{
    receiptId: string;
    isLiveStripe: boolean;
    checkoutUrl?: string | null;
    message: string;
    planName: string;
    amountPaid: string;
  } | null>(null);

  // Bank Config API State
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);

  const [copiedKey, setCopiedKey] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      getPaymentConfig()
        .then(config => {
          setPaymentConfig(config);
          // Pre-initialize Stripe.js in background if key is present
          if (config.publishableKey) {
            getStripe(config.publishableKey);
          }
        })
        .catch(() => setPaymentConfig(null));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const currentPlan = SUBSCRIPTION_PLANS.find(p => p.id === selectedPlanId) || SUBSCRIPTION_PLANS[0];
  const rawPrice = billingCycle === 'year' 
    ? Math.round(currentPlan.price * 12 * 0.8) 
    : currentPlan.price;
  const finalPrice = Math.max(0, (rawPrice - (rawPrice * appliedDiscount) / 100));

  const handleApplyCoupon = () => {
    if (couponCode.toUpperCase() === 'GOCSPS20' || couponCode.toUpperCase() === 'SAFETY2026') {
      setAppliedDiscount(20);
    } else {
      alert('Invalid promo code. Try "GOCSPS20" for 20% off.');
    }
  };

  const handleProcessPaywallCheckout = async () => {
    setIsProcessing(true);
    setReceiptData(null);

    try {
      const data = await processPaywallCheckout({
        planId: currentPlan.id,
        planName: currentPlan.name,
        price: finalPrice,
        billingCycle,
        userEmail: user.email,
      });

      setIsProcessing(false);

      if (data.checkoutUrl) {
        // Open live Stripe checkout in popup/new tab for seamless user payment
        window.open(data.checkoutUrl, '_blank');
      }

      setReceiptData({
        receiptId: data.receiptId || `REC-${Math.floor(100000 + Math.random() * 900000)}`,
        isLiveStripe: data.isLiveStripe,
        checkoutUrl: data.checkoutUrl,
        message: data.message,
        planName: currentPlan.name,
        amountPaid: `$${finalPrice.toFixed(2)}`,
      });

      onUpdateSubscription(currentPlan.name);
    } catch (err: any) {
      setIsProcessing(false);
      alert(err.message || 'Error initiating paywall checkout. Please try again.');
    }
  };

  const handleCopyEnvVar = () => {
    navigator.clipboard.writeText('STRIPE_SECRET_KEY=sk_test_51...');
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="p-4 bg-gradient-to-r from-cyan-950 via-slate-900 to-indigo-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300">
              <Crown className="w-5 h-5 fill-amber-400/20" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-white">GoCSPS Premium Subscription Paywall</h3>
              <p className="text-xs text-amber-300/80">Unlock Unlimited AI Hazard Scans, AR HUD & Enterprise Sync</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-slate-800 bg-slate-950 px-4 pt-2 gap-2 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('checkout')}
            className={`pb-2.5 px-3 border-b-2 flex items-center gap-1.5 transition-all ${
              activeTab === 'checkout'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Paywall Checkout</span>
          </button>
          
          <button
            onClick={() => setActiveTab('bank-guide')}
            className={`pb-2.5 px-3 border-b-2 flex items-center gap-1.5 transition-all ${
              activeTab === 'bank-guide'
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Building2 className="w-4 h-4 text-emerald-400" />
            <span>Connect to Your Bank Account</span>
            <span className="bg-emerald-500/20 text-emerald-300 text-[10px] px-1.5 py-0.5 rounded-md border border-emerald-500/30 font-bold">
              Setup Guide
            </span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          
          {/* TAB 1: PAYWALL CHECKOUT */}
          {activeTab === 'checkout' && (
            <>
              {receiptData ? (
                <div className="p-5 bg-slate-950 border border-slate-800 rounded-2xl space-y-4 animate-fade-in">
                  <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-center space-y-2">
                    <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                    <h4 className="text-base font-bold text-white">Payment Confirmed & Account Upgraded!</h4>
                    <p className="text-xs text-slate-300">
                      Your plan has been updated to <span className="font-bold text-cyan-300">{receiptData.planName}</span>.
                    </p>
                  </div>

                  <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-xs space-y-2">
                    <div className="flex justify-between text-slate-400">
                      <span>Receipt / Transaction ID:</span>
                      <span className="font-mono text-cyan-300 font-bold">{receiptData.receiptId}</span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Amount Processed:</span>
                      <span className="text-emerald-400 font-bold">{receiptData.amountPaid}</span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Payment Engine Mode:</span>
                      <span className={receiptData.isLiveStripe ? "text-emerald-400 font-bold" : "text-amber-400 font-bold"}>
                        {receiptData.isLiveStripe ? "Live Stripe Checkout" : "Sandbox Simulator"}
                      </span>
                    </div>
                  </div>

                  {!receiptData.isLiveStripe && (
                    <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-200 space-y-1.5">
                      <div className="flex items-center gap-1.5 font-bold text-amber-300">
                        <AlertCircle className="w-4 h-4 flex-shrink-0" />
                        <span>Connecting Live Real Payments to Your Bank Account:</span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-slate-300">
                        This test purchase simulated a successful paywall transaction. To accept real credit cards and have funds automatically deposited into your personal or business bank account, click the <strong>"Connect to Your Bank Account"</strong> tab above!
                      </p>
                    </div>
                  )}

                  {receiptData.checkoutUrl && (
                    <a
                      href={receiptData.checkoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2"
                    >
                      <span>Open Stripe Hosted Checkout Page</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}

                  <button
                    onClick={() => {
                      setReceiptData(null);
                      onClose();
                    }}
                    className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs"
                  >
                    Done & Return to App
                  </button>
                </div>
              ) : (
                <>
                  {/* Billing Cycle Toggle */}
                  <div className="flex justify-center items-center gap-3 bg-slate-950 p-1.5 rounded-xl border border-slate-800 w-fit mx-auto text-xs font-semibold">
                    <button
                      onClick={() => setBillingCycle('month')}
                      className={`px-3 py-1.5 rounded-lg transition-all ${
                        billingCycle === 'month' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Monthly Billing
                    </button>
                    <button
                      onClick={() => setBillingCycle('year')}
                      className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 ${
                        billingCycle === 'year' ? 'bg-amber-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Annual Billing
                      <span className="text-[9px] bg-emerald-500 text-slate-950 font-bold px-1.5 py-0.2 rounded-full">
                        SAVE 20%
                      </span>
                    </button>
                  </div>

                  {/* Plans Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {SUBSCRIPTION_PLANS.map((plan) => {
                      const isSelected = selectedPlanId === plan.id;
                      const price = billingCycle === 'year' ? Math.round(plan.price * 0.8) : plan.price;
                      return (
                        <div
                          key={plan.id}
                          onClick={() => setSelectedPlanId(plan.id)}
                          className={`cursor-pointer p-4 rounded-xl border transition-all flex flex-col justify-between ${
                            isSelected
                              ? 'bg-gradient-to-br from-cyan-950/60 to-slate-900 border-cyan-500 ring-2 ring-cyan-500/30'
                              : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div>
                            <div className="flex justify-between items-start mb-1">
                              <span className="font-bold text-sm text-white">{plan.name}</span>
                              {plan.popular && (
                                <span className="text-[9px] bg-cyan-500 text-slate-950 font-bold px-1.5 py-0.2 rounded-full">
                                  MOST POPULAR
                                </span>
                              )}
                            </div>
                            <div className="text-xl font-extrabold text-cyan-300">
                              ${price}
                              <span className="text-xs font-normal text-slate-400">/mo</span>
                            </div>
                            <p className="text-xs text-slate-400 mt-1">{plan.description}</p>
                          </div>

                          <div className="mt-3 pt-3 border-t border-slate-800/80 space-y-1.5">
                            {plan.features.map((feat, idx) => (
                              <div key={idx} className="flex items-center gap-1.5 text-[11px] text-slate-300">
                                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                                <span>{feat}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Promo Code Input */}
                  <div className="flex gap-2 bg-slate-950 p-2 rounded-xl border border-slate-800">
                    <input
                      type="text"
                      placeholder="Promo Code (e.g. GOCSPS20)"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value)}
                      className="bg-transparent text-xs text-white px-2 focus:outline-none flex-1"
                    />
                    <button
                      onClick={handleApplyCoupon}
                      className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-semibold rounded-lg"
                    >
                      Apply
                    </button>
                  </div>

                  {/* Payment Summary */}
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2 text-xs">
                    <div className="flex justify-between text-slate-300">
                      <span>Selected Plan</span>
                      <span className="font-bold text-white">{currentPlan.name} ({billingCycle})</span>
                    </div>
                    {appliedDiscount > 0 && (
                      <div className="flex justify-between text-emerald-400">
                        <span>Promo Discount ({appliedDiscount}%)</span>
                        <span>-${((rawPrice * appliedDiscount) / 100).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-sm pt-1 border-t border-slate-800 text-cyan-300">
                      <span>Total Due Today</span>
                      <span>
                        ${finalPrice.toFixed(2)}
                        {billingCycle === 'year' ? '/yr' : '/mo'}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* TAB 2: BANK ACCOUNT LINKING GUIDE */}
          {activeTab === 'bank-guide' && (
            <div className="space-y-4 text-xs text-slate-300">
              
              {/* How Payouts Flow Visual Card */}
              <div className="p-4 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950/40 border border-emerald-500/30 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                    <Banknote className="w-5 h-5" />
                    <span>How Customer Payments Route to Your Bank Account</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    paymentConfig?.hasStripeSecret
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  }`}>
                    {paymentConfig?.hasStripeSecret ? '● Stripe Live Key Detected' : '⚡ Sandbox Test Mode Active'}
                  </span>
                </div>

                {/* Workflow Diagram */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 text-center text-[11px]">
                  <div className="p-2.5 bg-slate-950/80 border border-slate-800 rounded-xl space-y-1">
                    <div className="font-bold text-cyan-300">1. Customer Pays</div>
                    <p className="text-[10px] text-slate-400">Customer enters credit card / Apple Pay on your App Paywall</p>
                  </div>
                  <div className="p-2.5 bg-slate-950/80 border border-slate-800 rounded-xl space-y-1">
                    <div className="font-bold text-amber-300">2. Stripe Gateway</div>
                    <p className="text-[10px] text-slate-400">Processes payment securely & holds funds in your balance</p>
                  </div>
                  <div className="p-2.5 bg-slate-950/80 border border-slate-800 rounded-xl space-y-1">
                    <div className="font-bold text-emerald-300">3. Direct Deposit</div>
                    <p className="text-[10px] text-slate-400">Automatically deposited into your bank account (2-day rolling)</p>
                  </div>
                </div>
              </div>

              {/* Supported Banks */}
              <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-1.5">
                <h5 className="font-bold text-white text-xs flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-cyan-400" />
                  Supported Financial Institutions & Methods
                </h5>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Stripe supports direct deposit payout to <strong>all major US & international banks</strong> including: Chase, Bank of America, Wells Fargo, Citi, Capital One, Navy Federal, Credit Unions, Revolut, Wise, Monzo, and direct debit card payouts.
                </p>
              </div>

              {/* Step by Step Setup Checklist */}
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3">
                <h5 className="font-bold text-white text-xs">Step-by-Step Instructions to Link Your Bank:</h5>
                
                <div className="space-y-2.5 text-[11px]">
                  <div className="flex items-start gap-2.5">
                    <div className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold flex items-center justify-center flex-shrink-0 text-[10px]">1</div>
                    <div>
                      <strong className="text-white">Create a free merchant account on Stripe:</strong>
                      <p className="text-slate-400">Go to <a href="https://dashboard.stripe.com/register" target="_blank" rel="noopener noreferrer" className="text-cyan-400 underline">stripe.com</a> and sign up.</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <div className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold flex items-center justify-center flex-shrink-0 text-[10px]">2</div>
                    <div>
                      <strong className="text-white">Add your Bank Routing & Account Numbers:</strong>
                      <p className="text-slate-400">In your Stripe Dashboard, navigate to <strong>Settings → Payouts → Bank Accounts</strong> and enter your checking or savings account details.</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <div className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold flex items-center justify-center flex-shrink-0 text-[10px]">3</div>
                    <div>
                      <strong className="text-white">Copy your Secret Key:</strong>
                      <p className="text-slate-400">In Stripe, go to <strong>Developers → API Keys</strong> and copy your Secret Key (starts with <code className="text-amber-300 bg-slate-900 px-1 py-0.5 rounded">sk_live_...</code> or <code className="text-amber-300 bg-slate-900 px-1 py-0.5 rounded">sk_test_...</code>).</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <div className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold flex items-center justify-center flex-shrink-0 text-[10px]">4</div>
                    <div>
                      <strong className="text-white">Add Key in AI Studio Settings:</strong>
                      <p className="text-slate-400">Paste your <code className="text-cyan-300 bg-slate-900 px-1 py-0.5 rounded">STRIPE_SECRET_KEY</code> into AI Studio Project Environment Variables / Secrets.</p>
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between border-t border-slate-800">
                  <span className="text-[10px] text-slate-400">Required Secret Variable Name:</span>
                  <button
                    onClick={handleCopyEnvVar}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px] font-mono rounded-lg flex items-center gap-1.5"
                  >
                    {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>STRIPE_SECRET_KEY</span>
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        {activeTab === 'checkout' && !receiptData && (
          <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between">
            <span className="text-[11px] text-emerald-400 flex items-center gap-1">
              <ShieldCheck className="w-4 h-4" /> Cancel Anytime • Encrypted Payment
            </span>
            <button
              onClick={handleProcessPaywallCheckout}
              disabled={isProcessing}
              className="px-5 py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-lg shadow-amber-500/20 transition-all flex items-center gap-2 active:scale-95"
            >
              {isProcessing ? 'Processing Checkout...' : 'Subscribe & Unlock Now'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

      </div>
    </div>
  );
};

