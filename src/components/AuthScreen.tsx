import React, { useState } from 'react';
import { 
  ShieldCheck, 
  Lock, 
  CreditCard, 
  CheckCircle2, 
  ArrowRight, 
  User, 
  Mail, 
  Building, 
  Briefcase, 
  KeyRound, 
  Sparkles,
  Zap,
  Glasses,
  ExternalLink
} from 'lucide-react';
import { User as UserType } from '../types';
import { SUBSCRIPTION_PLANS } from '../data/initialData';
import { Logo } from './Logo';
import { processPaywallCheckout } from '../services/stripeService';
import { signInWithGoogle, loadUserProfileFromFirestore, syncUserProfileToFirestore } from '../services/firebaseClient';
import { ForgotPasswordModal } from './ForgotPasswordModal';

interface AuthScreenProps {
  onLoginSuccess: (user: UserType) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onLoginSuccess }) => {
  const [isSignup, setIsSignup] = useState<boolean>(true);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('pro-pass');
  const [billingCycle, setBillingCycle] = useState<'month' | 'year'>('month');

  // Form Fields - Blank state with placeholder examples
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [fullName, setFullName] = useState<string>('');
  const [company, setCompany] = useState<string>('');
  const [role, setRole] = useState<string>('');

  // Payment Fields for Signup - Blank state with placeholder examples
  const [cardNumber, setCardNumber] = useState<string>('');
  const [cardExpiry, setCardExpiry] = useState<string>('');
  const [cardCvc, setCardCvc] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState<boolean>(false);

  const selectedPlan = SUBSCRIPTION_PLANS.find(p => p.id === selectedPlanId) || SUBSCRIPTION_PLANS[0];
  const computedPrice = billingCycle === 'year' ? Math.round(selectedPlan.price * 0.8) : selectedPlan.price;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const submitEmail = email.trim();
    const submitPassword = password.trim();
    const submitName = fullName.trim();
    const submitCompany = company.trim() || 'GoCSPS Enterprise';
    const submitRole = role.trim() || 'Safety Inspector';

    if (!submitEmail) {
      setErrorMsg('Email address is required.');
      return;
    }
    if (!submitPassword) {
      setErrorMsg('Account password is required.');
      return;
    }

    if (isSignup) {
      if (!submitName) {
        setErrorMsg('Full Name is required to create an account.');
        return;
      }
    }

    setLoading(true);

    try {
      // Register/Log In user directly
      const endpoint = isSignup ? '/api/auth/signup' : '/api/auth/login';
      const bodyPayload = isSignup
        ? {
            email: submitEmail,
            password: submitPassword,
            name: submitName,
            company: submitCompany,
            role: submitRole,
            plan: selectedPlan.name,
          }
        : { email: submitEmail, password: submitPassword };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Authentication failed. Please check your details and try again.');
      }

      onLoginSuccess(data.user);
    } catch (err: any) {
      setErrorMsg(err.message || 'Server error during payment & authentication.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      const fbUser = await signInWithGoogle();
      const userEmail = fbUser.email || 'user@gocsps.com';
      const userName = fbUser.displayName || 'GoCSPS User';
      
      let profile = await loadUserProfileFromFirestore(fbUser.uid);
      if (!profile) {
        const isJeremy = userEmail.toLowerCase() === 'jeremy.urpman@gocsps.com';
        profile = {
          email: userEmail,
          name: userName,
          role: 'Safety Inspector',
          company: 'GoCSPS Enterprise',
          subscribed: true,
          plan: 'Pro Safety Pass',
          subscriptionExpires: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
          avatarUrl: fbUser.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=250&q=80',
          lastSynced: new Date().toISOString(),
          uid: fbUser.uid,
          credits: isJeremy ? 999999 : 50,
        };
        await syncUserProfileToFirestore(fbUser.uid, profile);
      } else {
        profile.uid = fbUser.uid;
        if (profile.email?.toLowerCase() === 'jeremy.urpman@gocsps.com') {
          profile.credits = 999999;
        } else if (profile.credits === undefined) {
          profile.credits = 50;
        }
      }
      onLoginSuccess(profile);
    } catch (err: any) {
      setErrorMsg(err.message || 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = () => {
    const demoEmail = 'jeremy.urpman@gocsps.com';
    let demoUser: UserType = {
      email: demoEmail,
      name: 'Jeremy Urpman',
      role: 'Lead Safety Inspector',
      company: 'Apex Industrial Safety',
      subscribed: true,
      plan: 'Pro Safety Pass',
      subscriptionExpires: '2027-08-15T00:00:00.000Z',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=250&q=80',
      lastSynced: new Date().toISOString(),
      credits: 999999,
    };

    const savedProfileStr = localStorage.getItem(`gocsps_profile_${demoEmail}`);
    if (savedProfileStr) {
      try {
        const parsed = JSON.parse(savedProfileStr);
        demoUser = { ...demoUser, ...parsed, credits: 999999 };
      } catch (e) {
        console.warn('Error parsing saved demo profile:', e);
      }
    }

    onLoginSuccess(demoUser);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center p-4 sm:p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-900/30 via-slate-950 to-slate-950">
      {/* Brand Header */}
      <div className="text-center max-w-md mx-auto mb-6">
        <Logo className="w-16 h-16 mx-auto mb-3" />
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-white via-slate-100 to-cyan-300 bg-clip-text text-transparent">
          GoCSPS Mobile
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1">
          AR Glasses Safety Inspector & Personal Data Synchronization
        </p>
      </div>

      {/* Auth Card Container */}
      <div className="w-full max-w-xl bg-slate-900/90 backdrop-blur-xl rounded-2xl border border-slate-800 shadow-2xl p-5 sm:p-7">
        {/* Toggle Mode Tabs */}
        <div className="flex bg-slate-800/80 p-1 rounded-xl mb-6 border border-slate-700/60">
          <button
            type="button"
            onClick={() => { setIsSignup(true); setErrorMsg(''); }}
            className={`flex-1 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
              isSignup ? 'bg-cyan-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Sign Up & Subscribe
          </button>
          <button
            type="button"
            onClick={() => { setIsSignup(false); setErrorMsg(''); }}
            className={`flex-1 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
              !isSignup ? 'bg-cyan-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <User className="w-4 h-4" />
            Log In
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
            <Lock className="w-4 h-4 flex-shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Google Firebase Sign-In Button */}
        <div className="mb-5">
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl font-semibold text-xs sm:text-sm bg-white hover:bg-slate-100 text-slate-900 shadow-md transition-all flex items-center justify-center gap-3 cursor-pointer border border-slate-300"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
            </svg>
            <span>Continue with Google (Firebase Cloud Sync)</span>
          </button>
          <div className="relative flex py-3 items-center">
            <div className="flex-grow border-t border-slate-800"></div>
            <span className="flex-shrink mx-4 text-slate-500 text-[10px] uppercase tracking-wider">or email password</span>
            <div className="flex-grow border-t border-slate-800"></div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Account Credentials */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              {isSignup ? '1. Account Credentials' : 'Account Login'}
            </h2>

            {isSignup && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Full Name <span className="text-amber-400">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
                    <input
                      type="text"
                      required={isSignup}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Alex Rivera"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">Job Role / Title</label>
                  <div className="relative">
                    <Briefcase className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
                    <input
                      type="text"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      placeholder="e.g. Lead Safety Inspector"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Email Address <span className="text-amber-400">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex.rivera@gocsps.com"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Password <span className="text-amber-400">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {!isSignup && (
              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-slate-400">Forgot your password?</span>
                <button
                  type="button"
                  onClick={() => setIsForgotPasswordOpen(true)}
                  className="text-cyan-400 hover:text-cyan-300 font-semibold underline cursor-pointer"
                >
                  Send Reset Link to Email
                </button>
              </div>
            )}

            {isSignup && (
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">Company / Facility</label>
                <div className="relative">
                  <Building className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="e.g. Apex Industrial Safety"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl font-bold text-xs sm:text-sm bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white shadow-lg shadow-cyan-500/25 transition-all flex items-center justify-center gap-2 mt-2 cursor-pointer"
          >
            {loading ? (
              <span className="animate-pulse">Processing...</span>
            ) : isSignup ? (
              <>
                <span>Create Account</span>
                <ArrowRight className="w-4 h-4" />
              </>
            ) : (
              <>
                <span>Log In to GoCSPS Platform</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Quick Demo Bypass */}
        <div className="mt-5 pt-4 border-t border-slate-800 text-center">
          <p className="text-[11px] text-slate-400 mb-2">Want to jump straight in as a active user?</p>
          <button
            type="button"
            onClick={handleDemoLogin}
            className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 text-xs font-semibold transition-all flex items-center justify-center gap-2"
          >
            <Glasses className="w-4 h-4 text-cyan-400" />
            Instant Demo Sign-In (Alex Rivera - Pro Pass)
          </button>
        </div>
      </div>

      <ForgotPasswordModal
        isOpen={isForgotPasswordOpen}
        onClose={() => setIsForgotPasswordOpen(false)}
        initialEmail={email}
      />
    </div>
  );
};

