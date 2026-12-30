# MONO — Personal Finance & Financial Intelligence

**Tagline:** *Your money. Your clarity.*

MONO is a premium, Apple-inspired personal finance dashboard built with **HTML5**, **CSS3**, and **Vanilla JavaScript (ES Modules)**. It features a dark charcoal theme, warm white & muted grey typography, liquid-glass surfaces (`backdrop-filter`), responsive layouts for mobile/tablet/desktop, integer-paise financial math, LocalStorage persistence, and Chart.js cashflow visualizations.

---

## Developments Completed

### Stage 01 — Frontend Foundation & Design System
- **Visual Direction & Design Tokens (`css/tokens.css`, `css/base.css`, `css/components.css`):**
  - Dark charcoal primary theme with warm white typography and SF Pro Display-inspired system font stack.
  - Liquid-glass translucent cards, hairline borders, subtle highlights, and soft shadows.
  - Appearance preset overrides (`Charcoal`, `Graphite`, `Obsidian`).
- **Floating Bottom Navigation (`css/nav.css`, `js/ui.js`):**
  - Fixed glass pill bar with exactly five destinations: **Home**, **Activity**, **Add** (prominent center button), **Insights**, and **Profile**.
  - Animated active indicator pill, icon transitions, and smooth page transitions.
- **Inline Lucide Icons (`js/icons.js`):**
  - 46 crisp 24×24 SVG Lucide icon definitions hydrated via `data-lucide` for zero broken assets and reliable offline rendering.
- **All Core Screens:**
  - **Authentication (`auth.html`, `css/auth.css`, `js/auth.js`):** Login, Signup, Forgot Password, Email/Phone tabs, password visibility toggle, inline validation, and Google Sign-In UI preview (demo only).
  - **Dashboard (`index.html`, `css/dashboard.css`, `js/dashboard.js`):** Balance hero, income/expense summary, net savings, cashflow overview, category breakdown, Safe-to-Spend, Financial Pulse ring, Financial Goals preview, and recent transactions.
  - **Activity (`activity.html`, `css/activity.css`, `js/activity.js`):** Searchable, filterable transaction history and Transaction Detail sheet.
  - **Insights (`insights.html`, `css/insights.css`, `js/insights.js`):** Financial Pulse spotlight, Spending DNA, interactive Money Calendar, category analysis, cashflow comparison, and monthly observations.
  - **Profile & Settings (`profile.html`, `css/profile.css`, `js/profile.js`):** Profile details, appearance switcher, currency selector, financial goals, account preference toggles, and logout confirmation sheet.

### Stage 02 — Persistence, Integer-Paise Engine, CRUD & Chart.js
- **Integer-Paise Money Engine (`js/money.js`):**
  - All monetary values are stored and calculated as **integer paise** to eliminate floating-point precision drift (e.g., `₹0.10 + ₹0.20 === ₹0.30`).
  - Formats in **Indian Rupees (`INR / ₹`)** by default using `en-IN` grouping, while respecting user currency changes (`USD`, `EUR`, `GBP`).
  - Rejects zero, negative, non-numeric, non-finite, and >2-decimal inputs.
- **Structured LocalStorage Persistence (`js/storage.js`):**
  - Single versioned JSON schema (`mono_stage02_store_v1`) persisting:
    - Transactions
    - Custom & default categories
    - Opening balance (in integer paise)
    - Financial goals
    - User preferences & appearance settings
  - Gracefully recovers from missing or corrupted JSON without crashing.
  - Preserves empty transaction lists (does not re-seed after a user deletes all entries).
  - Broadcasts `mono:data-changed` events and listens to cross-tab `storage` events so every view stays synchronized.
- **Transaction Management (`js/transactions.js`, `js/ui.js`):**
  - Full **Add**, **Edit**, and **Delete (with in-app confirmation sheet)** workflows.
  - Stores `id`, `title`, `amountPaise`, `type`, `categoryId`, `date`, `time`, `note`, `createdAt`, and `updatedAt`.
  - Duplicate-submission protection (prevents accidental rapid double-saves).
  - Shared Quick Add bottom sheet automatically adapts for both **Add Transaction** and **Edit Transaction**.
- **Financial Calculations Engine (`js/calculations.js`):**
  - Opening balance, total income, total expenses, **derived current balance** (`opening + totalIncome − totalExpense`), savings amount, savings percentage, monthly income/expenses/savings, Safe-to-Spend daily estimate, estimated runway, Financial Pulse score, 7-day cashflow, 6-month cashflow, and Money Calendar day aggregation.
  - Current balance is strictly derived and cannot be edited directly in the UI.
- **Custom Category Management (`js/categories.js`, `profile.html`, `js/profile.js`):**
  - Create and edit custom **income** and **expense** categories with icon and color pickers.
  - Enforces **maximum 2 words**, 2–24 characters, and case-insensitive uniqueness per type.
  - Blocks deletion of categories that still have transactions and prompts the user to **reassign those transactions** to another category of the same type before deleting.
- **Cashflow Visualizations (`js/charts.js`):**
  - **Chart.js** integration on both Dashboard (`7 Days` / `Monthly` toggle) and Insights (6-month inflow vs outflow comparison).
  - Live chart updates whenever transactions change.
  - Graceful fallback to CSS bars if Chart.js CDN is unavailable offline.
- **Advanced Filtering & Sorting (`activity.html`, `js/activity.js`):**
  - Search by description, category, note, or date.
  - Filter by type (`All` / `Income` / `Expense`), category (including custom categories), and date range (`All`, `This month`, `Last 7 days`, `Last 14 days`, `Last 30 days`).
  - Sort by **Newest** or **Oldest**.
  - Filtering never alters underlying stored transactions or global financial totals.
- **Opening Balance & Goals Management (`profile.html`, `js/profile.js`):**
  - Dedicated Opening Balance editor displaying the live derived Current Balance beneath it.
  - Create and delete Financial Goals persisted in LocalStorage.
  - One-click **Reset demo data** button to restore clean starter entries anytime.

### Stage 03 — Five Signature Financial Intelligence Features
All five features run on deterministic **integer-paise JavaScript calculations** using real persisted transaction data (`js/intelligence.js`, `js/goals.js`) with zero hardcoded sample outputs and zero external AI APIs:

1. **Safe-to-Spend (`index.html`, `js/dashboard.js`, `js/intelligence.js`):**
   - Exact formula: `Safe-to-Spend = Current Balance − Upcoming Commitments − Planned Savings`.
   - Dedicated **Safe-to-Spend Setup** sheet lets users manually add/delete upcoming financial commitments and adjust their planned savings allocation.
   - Displays a transparent breakdown (balance, commitments, planned savings, daily estimate) and clearly states it is an estimate, not guaranteed financial advice.
2. **Financial Pulse (`index.html`, `insights.html`, `js/intelligence.js`):**
   - Transparent 100-point weighted scoring system across four explained factors: **Savings Rate (35 pts)**, **Spending vs Budget (25 pts)**, **Financial Consistency (20 pts)**, and **Overspending Control (20 pts)**.
   - Includes a customizable **Monthly Budget Target** sheet on Insights.
   - Shows an explicit **insufficient-data onboarding state** (`—`) instead of fabricating a score when fewer than 3 transactions exist.
3. **Spending DNA (`insights.html`, `js/insights.js`, `js/intelligence.js`):**
   - Analyzes actual expense history for: highest spending category, category-wise percentages, weekly (7-day) vs monthly totals, **Weekend (Sat–Sun) vs Weekday (Mon–Fri)** spending split, and month-over-month % change vs the previous calendar month.
   - Generates grounded observations directly from recorded transactions.
4. **Money Calendar (`insights.html`, `js/insights.js`, `js/intelligence.js`):**
   - Monthly heatmap calendar with **Previous / Next Month** navigation.
   - Distinguishes income and expense activity dots, highlights high-spending days, displays daily totals, and lists every recorded transaction for the selected date.
5. **Financial Goals (`index.html`, `profile.html`, `js/goals.js`, `js/profile.js`):**
   - Create savings goals with name, starting amount, target amount, and target date.
   - **Edit** and **Delete** goals.
   - **Record Contributions** (amount, date, optional note) that increment saved progress in integer paise.
   - Tracks percentage completion, **remaining amount**, contribution count, and visual progress bars across both Dashboard and Profile.

---

## Project Structure

```text
MONO/
├── index.html              # Dashboard (Home)
├── activity.html           # Activity (search, filter, sort, detail, edit, delete)
├── insights.html           # Insights (Pulse, DNA, Money Calendar, Chart.js)
├── profile.html            # Profile, Opening Balance, Categories, Goals, Settings
├── auth.html               # Authentication UI preview (Stage 01)
├── README.md               # This file
├── css/
│   ├── tokens.css          # Theme tokens & appearance presets
│   ├── base.css            # Reset, layout shell, typography
│   ├── components.css      # Glass cards, sheets, forms, pickers, Chart.js wrap
│   ├── nav.css             # Floating bottom navigation bar
│   ├── auth.css            # Auth screen styles
│   ├── dashboard.css       # Dashboard layout & metrics
│   ├── activity.css        # Activity filters & detail sheet
│   ├── insights.css        # Insights, DNA & Money Calendar
│   └── profile.css         # Profile, Opening Balance & Category management
└── js/
    ├── money.js            # Integer paise parsing & INR formatting
    ├── storage.js          # Versioned LocalStorage persistence & recovery
    ├── categories.js       # Category CRUD, 2-word rule & safe reassignment
    ├── transactions.js     # Transaction CRUD, validation, duplicate guard, filter/sort
    ├── calculations.js     # Pure integer-paise financial calculation engine
    ├── intelligence.js     # Stage 03: Safe-to-Spend, Pulse, Spending DNA & Money Calendar
    ├── goals.js            # Stage 03: Financial Goals CRUD & contributions
    ├── charts.js           # Chart.js integration with offline CSS-bar fallback
    ├── state.js            # Preferences & formatting bridge
    ├── icons.js            # 46 inline Lucide SVG icons
    ├── data.js             # Profile metadata (starter transactions live in storage.js)
    ├── ui.js               # Shared nav, toast, and Add/Edit Transaction sheet
    ├── dashboard.js        # Dashboard controller
    ├── activity.js         # Activity controller
    ├── insights.js         # Insights controller
    ├── profile.js          # Profile, Categories, Opening Balance & Goals controller
    └── auth.js             # Auth UI demo controller
```

---

## How to Run Locally

Because MONO uses native **ES Modules** (`<script type="module">`), open it through a local HTTP server instead of `file://`:

```bash
# Option 1: Node / npx
npx serve .

# Option 2: Python 3
python -m http.server 8080
```

Then visit `http://localhost:3000` (or `http://localhost:8080`).

---

## Verification Performed (Stage 02)

- **HTML Asset Audit:** `0` missing local stylesheet or script references across all 5 HTML pages.
- **ES Module Audit:** `0` missing relative imports; `node --check` passed on all 15 JavaScript modules.
- **Automated Logic Tests (Node.js):**
  - Money parsing rejects `0`, negative numbers, non-numeric strings, and >2 decimals.
  - Exact `en-IN` rupee formatting (`₹1,25,000.50`).
  - Corrupted LocalStorage JSON recovers cleanly without throwing.
  - Exact integer-paise math verified (`₹500.10 + ₹0.20 − ₹100.30 = ₹400.00` savings with zero floating-point error).
  - Duplicate-submit protection prevents rapid duplicate transactions.
  - Edit & delete immediately recalculate derived balance and totals.
  - Non-destructive filtering & newest/oldest sorting never mutate underlying totals.
  - Category 2-word rule enforced; deleting a category with transactions is blocked until reassigned; reassignment updates all linked transactions accurately.
  - 7-day and 6-month cashflow aggregations match recorded totals.

---

## Verification Performed (Stage 03)

- **Automated Intelligence Logic Suite (Node.js):** Passed (`ALL STAGE 03 INTELLIGENCE TESTS PASSED`), verifying:
  - Relative ES module imports across all JS files.
  - Safe-to-Spend formula (`₹50,000 − ₹12,000 − ₹8,000 = ₹30,000`, `₹5,000/day` over 6 days), adding/removing commitments, and planned savings updates.
  - Financial Pulse returning `hasSufficientData: false` (`score: null`) on empty history and computing all 4 weighted factors once sufficient transactions exist.
  - Spending DNA identifying highest category, exact weekend vs weekday split, and `+20%` month-over-month delta (`₹30,000` vs `₹25,000`).
  - Money Calendar month navigation (December & November 2026) and exact per-date transaction lists.
  - Financial Goals create, contribution tracking (`₹10,000 + ₹15,000 = ₹25,000`, `25%`, `₹75,000` remaining), edit (`50%` after target update), and delete.

---

## Known Limitations (Stage 02 & 03 Scope)

- **No backend or cloud sync yet:** All data is stored locally in the browser's `localStorage`. Clearing browser site data erases saved entries.
- **Authentication is UI-only:** `auth.html` demonstrates validation and flows without real Firebase authentication.
- **Chart.js CDN:** Requires internet access on first load for interactive Chart.js canvases; automatically falls back to built-in CSS bars when offline.
- **No goal edit dialog or CSV export yet:** Goals currently support creation and deletion (editing goals and import/export can be added in a later stage).
- **Single-currency conversion:** Switching currency in Profile changes the display symbol and locale grouping; it does not fetch live exchange rates.

