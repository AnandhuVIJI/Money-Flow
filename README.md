# MoneyFlow — Personal Finance & Expense Tracker

**Track Every Rupee. Control Your Spending. Grow Your Savings.**

MoneyFlow is a responsive personal finance management web application tailored for **Indian Rupees (₹ INR)**, **DD/MM/YYYY** date formatting, and **Asia/Kolkata (IST)** timezone.

---

## Core Modules

- **Interactive Dashboard**: Total Balance, Monthly Income, Monthly Expenses, Total Savings, Remaining Monthly Budget, Daily Spending Control, Income vs Expense chart, Daily Spending vs Target, Category Breakdown, Weekly Trends, Upcoming Bills, and data-backed Smart Financial Insights.
- **Expense, Income & Transfer Tracking**: Add/edit/delete expenses across 18 default categories + custom categories, record income sources (Salary, Freelance, Business, Bonus, Other), upload receipts, and perform account-to-account transfers without double-counting income or expenses.
- **Smart Daily Allowance & Monthly Budgets**: Automatically computes `Remaining Monthly Expense Budget ÷ Remaining Days`, supports manual daily overrides, optional rollover setting, and category-wise monthly caps.
- **Savings Goals**: Track Emergency Fund, New Smartphone, Travel, Vehicle, and custom goals with progress indicators, historical savings growth, and non-expense savings contributions.
- **Accounts & Payment Methods**: Manage Cash, UPI, Google Pay, PhonePe, Paytm, Debit Card, Credit Card, and Bank Accounts with automatic balance reconciliation. (Never collects UPI PINs, bank passwords, card CVVs, or OTPs.)
- **Bills & Subscriptions**: Track recurring bills, due-date reminders, normalized monthly recurring cost, and one-click "Mark Paid & Advance Cycle".
- **Analytics & Exports**: Daily, Weekly, Monthly, and Yearly reports with **CSV** and **PDF** statement exports.
- **Financial Calendar**: Interactive monthly calendar showing daily income, expenses, bill due dates, and savings milestones.
- **Settings**: Profile defaults, Light/Dark/System themes, category & payment method management, notification preferences, and full JSON Backup & Restore.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts, Zustand, Zod
- **PDF & CSV Exports**: `jspdf`, `jspdf-autotable`
- **Backend & Database**: Supabase (PostgreSQL, Row Level Security, Auth, Private Receipt Storage)

---

## Environment Variables

Copy `.env.example` to `.env` and fill in your Supabase project credentials:

```bash
cp .env.example .env
```

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

> **Security Note**: Only use the public `anon` key in `VITE_SUPABASE_ANON_KEY`. Never expose `service_role` keys or database passwords in frontend code.

---

## Connecting Supabase & Running Migrations

1. Create a free project at [supabase.com](https://supabase.com).
2. Run the SQL migrations in order inside **Supabase Dashboard → SQL Editor** (or via the Supabase CLI):
   - [`supabase/migrations/202612160001_initial_schema.sql`](supabase/migrations/202612160001_initial_schema.sql) — Creates core relational tables (`profiles`, `accounts`, `payment_methods`, `categories`, `transactions`, `budgets`, `savings_goals`, `savings_contributions`, `recurring_payments`, `notifications`).
   - [`supabase/migrations/202612160002_triggers_and_storage.sql`](supabase/migrations/202612160002_triggers_and_storage.sql) — Installs atomic balance sync triggers, user seeding (`handle_new_user`), balance reconciliation RPC, and private `receipts` Storage bucket.
   - [`supabase/migrations/202612160003_daily_allowance_alerts.sql`](supabase/migrations/202612160003_daily_allowance_alerts.sql) — Adds `spending_settings`, `spending_alerts`, `daily_spending_summaries`, and `account_reservations`.
   - [`supabase/migrations/202612160004_strict_rls_and_ownership.sql`](supabase/migrations/202612160004_strict_rls_and_ownership.sql) — Enforces per-operation RLS (`SELECT`/`INSERT`/`UPDATE`/`DELETE`), `FORCE ROW LEVEL SECURITY`, `user_id` immutability triggers, cross-table ownership validation triggers, and hardened storage policies.
3. In **Authentication → Providers**, enable **Email/Password** and **Google OAuth** (add your redirect URL under **Authentication → URL Configuration**).
4. Optionally run [`supabase/tests/rls_security_verification.sql`](supabase/tests/rls_security_verification.sql) in the SQL Editor to verify live PostgreSQL RLS isolation across two test users (`BEGIN ... ROLLBACK`).
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` and restart the dev server.

> If `.env` is not configured yet, MoneyFlow offers an **Explore Demo Workspace** button on the sign-in screen so you can test every feature immediately with INR sample data.

---

## Local Development & Testing

```bash
npm install
npm run dev       # Start Vite dev server
npm run test      # Run Vitest unit & repository tests
npm run build     # TypeScript check + production build
```

---

## Installing MoneyFlow on Your iPhone (PWA)

MoneyFlow is configured as a standalone **Progressive Web App (PWA)** with iOS Home Screen icons, `viewport-fit=cover` safe-area support, and an offline app-shell Service Worker (`public/sw.js`):

1. Deploy MoneyFlow over HTTPS (e.g., Vercel or Netlify) or open your production URL in **Safari** on iPhone.
2. Tap the **Share** icon in Safari's bottom bar.
3. Scroll down and tap **Add to Home Screen** → **Add**.
4. Launch **MoneyFlow** from your iPhone Home Screen in full-screen standalone mode.

> In-app instructions are also always available under **Sidebar / More → Install on iPhone / App** and **Settings → Install MoneyFlow App**.

---

## Deployment

### Vercel / Netlify / Cloudflare Pages

1. Push the repository to GitHub/GitLab.
2. Import the project in Vercel or Netlify:
   - **Build command**: `npm run build`
   - **Output directory**: `dist`
3. Add environment variables in the hosting dashboard:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Add your production domain to **Supabase → Authentication → URL Configuration → Redirect URLs** so password recovery and email confirmation links redirect back cleanly.
