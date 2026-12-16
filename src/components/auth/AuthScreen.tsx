import { useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  IndianRupee,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react'
import { Badge, Button, Card, Input, Label } from '@/components/ui/primitives'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { useFinanceStore } from '@/store/useFinanceStore'

type AuthView = 'login' | 'register' | 'forgot'

export function AuthScreen() {
  const [view, setView] = useState<AuthView>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null)

  const enterDemoMode = useFinanceStore((s) => s.enterDemoMode)
  const initializeSession = useFinanceStore((s) => s.initializeSession)

  const handleGoogleSignIn = async () => {
    setFeedback(null)
    if (!supabase || !isSupabaseConfigured) {
      setFeedback({
        type: 'error',
        text: 'Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to enable Google OAuth.',
      })
      return
    }
    setBusy(true)
    try {
      const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
      const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
      if (url && key) {
        const res = await fetch(`${url}/auth/v1/settings`, {
          headers: { apikey: key },
        }).catch(() => null)
        if (res && res.ok) {
          const settings = (await res.json()) as { external?: { google?: boolean } }
          if (settings.external && settings.external.google === false) {
            setFeedback({
              type: 'error',
              text: 'Google Sign-In is not enabled in your Supabase project yet. Enable Google under Supabase → Authentication → Providers → Google (with your Google OAuth Client ID & Secret), or sign up with Email & Password below.',
            })
            setBusy(false)
            return
          }
        }
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: { access_type: 'offline', prompt: 'select_account' },
        },
      })
      if (error) throw error
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Google Sign-In failed',
      })
      setBusy(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)

    if (!supabase || !isSupabaseConfigured) {
      setFeedback({
        type: 'error',
        text: 'Supabase credentials are not configured in .env yet. Click "Explore Demo Workspace" below or configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
      })
      return
    }

    setBusy(true)
    try {
      if (view === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        await initializeSession()
      } else if (view === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName.trim() } },
        })
        if (error) throw error
        if (data.session) {
          await initializeSession()
        } else {
          setFeedback({
            type: 'success',
            text: 'Account created! Check your email inbox to confirm your address before signing in.',
          })
          setView('login')
        }
      } else if (view === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        })
        if (error) throw error
        setFeedback({
          type: 'success',
          text: 'Password reset link sent to your email.',
        })
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Authentication failed',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row bg-[#F5F6F8] dark:bg-[#0A111A]">
      {/* Left Fintech Hero Panel */}
      <div className="relative flex flex-col justify-between bg-[#142C42] p-8 text-white lg:w-5/12 lg:p-12">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#16A34A] text-white shadow-sm">
              <IndianRupee className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-xl font-bold tracking-tight">MoneyFlow</span>
              <p className="text-[11px] text-slate-300">Personal Finance OS (INR)</p>
            </div>
          </div>

          <h1 className="font-display mt-10 text-3xl leading-tight font-bold sm:text-4xl">
            Track Every Rupee. Control Your Spending. Grow Your Savings.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
            Monitor cash, UPI, bank accounts, and cards in one ledger. Get smart daily spending
            allowances, category budgets, recurring bill alerts, and real-time savings tracking.
          </p>

          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {[
              'Smart Daily Allowance = Remaining Budget ÷ Remaining Days',
              'Transfers separated from Income & Expenses to prevent double counting',
              'Supabase PostgreSQL with Row-Level Security & atomic balances',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5 text-xs text-slate-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-4 text-xs text-slate-300">
          <div className="flex items-center gap-2 font-semibold text-white">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Privacy & Security First
          </div>
          <p className="mt-1">
            MoneyFlow never asks for or stores UPI PINs, bank passwords, card CVVs, or OTPs.
          </p>
        </div>
      </div>

      {/* Right Auth Card */}
      <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <Card className="w-full max-w-md p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {view === 'login' && 'Welcome back'}
                {view === 'register' && 'Create your MoneyFlow account'}
                {view === 'forgot' && 'Reset your password'}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isSupabaseConfigured
                  ? 'Secured by Supabase Auth & PostgreSQL RLS'
                  : 'Supabase env not detected — Demo mode ready'}
              </p>
            </div>
            <Badge variant={isSupabaseConfigured ? 'success' : 'warning'}>
              {isSupabaseConfigured ? 'Cloud Ready' : 'Local Demo'}
            </Badge>
          </div>

          <div className="mt-6">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full"
              disabled={busy}
              onClick={() => void handleGoogleSignIn()}
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Continue with Google
            </Button>
          </div>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Or with Email
            </span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {view === 'register' && (
              <div className="space-y-1.5">
                <Label htmlFor="full-name">Full Name</Label>
                <div className="relative">
                  <User className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="full-name"
                    type="text"
                    required
                    placeholder="e.g. Aarav Sharma"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email">Email Address</Label>
              <div className="relative">
                <Mail className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                <Input
                  id="email"
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            {view !== 'forgot' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  {view === 'login' && (
                    <button
                      type="button"
                      onClick={() => setView('forgot')}
                      className="text-xs font-medium text-[#142C42] hover:underline dark:text-emerald-400"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="password"
                    type="password"
                    required
                    minLength={6}
                    placeholder="Minimum 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
            )}

            {feedback && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs ${
                  feedback.type === 'error'
                    ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <Button type="submit" className="w-full" size="lg" disabled={busy}>
              {busy
                ? 'Please wait...'
                : view === 'login'
                  ? 'Sign In'
                  : view === 'register'
                    ? 'Create Account'
                    : 'Send Reset Link'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-slate-500">
            {view === 'login' ? (
              <>
                <span>New to MoneyFlow?</span>
                <button
                  type="button"
                  onClick={() => {
                    setFeedback(null)
                    setView('register')
                  }}
                  className="font-semibold text-[#142C42] hover:underline dark:text-emerald-400"
                >
                  Create an account
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setFeedback(null)
                  setView('login')
                }}
                className="font-semibold text-[#142C42] hover:underline dark:text-emerald-400"
              >
                Back to Sign In
              </button>
            )}
          </div>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Instant Preview
            </span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>

          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full"
            onClick={() => void enterDemoMode()}
          >
            <Sparkles className="h-4 w-4 text-emerald-600" />
            Explore Demo Workspace (INR Sample Data)
          </Button>
        </Card>
      </div>
    </div>
  )
}
