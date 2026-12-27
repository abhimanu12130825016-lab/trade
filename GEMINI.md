# Project Rules: EdgeTerminal (Trading Journal Terminal)

## Architecture & Stack
- Frontend: React + TypeScript + Vite (strict TS, no `any`).
- Styling: Tailwind CSS v4 via `@tailwindcss/vite` plugin. Use `@import "tailwindcss";` and `@theme` CSS variables in `src/index.css`.
- Backend / Auth / Storage: Supabase (Auth + PostgreSQL with Row Level Security + Storage for trade screenshots).
- Routing: `HashRouter` from `react-router-dom` so static hosting on GitHub Pages never 404s on refresh.
- Charts: TradingView `lightweight-charts` (v5) for equity curve & drawdown; `recharts` for win/loss, rule adherence, day-of-week, and distribution charts.
- Icons: `lucide-react`. Dates: `date-fns`. Validation: `zod` + `react-hook-form`. State/cache: clean React hooks or Zustand.

## Aesthetic & UX Standards
- Uncluttered dark cyberpunk / institutional terminal theme.
- Palette tokens (define in `@theme`): Obsidian canvas `#07090F`, Panel `#0D111A`, Elevated `#131926`, Hairline border `#1F293B`, Profit emerald `#10B981`, Loss crimson `#F43F5E`, Accent cyan `#06B6D4`, Warning amber `#F59E0B`, Text primary `#E6EDF3`, Muted `#7D8590`.
- Apply `tabular-nums` (monospace numeric font like JetBrains Mono) to every price, PnL, R-multiple, and percentage so columns never jitter.
- Logging a trade must take under 30 seconds on both desktop and mobile.
- Mobile-first responsiveness: zero horizontal overflow below `480px`. Bottom tab bar on mobile, collapsible sidebar on desktop.

## Hard Negative Constraints
- Do NOT create `tailwind.config.js`, `postcss.config.js`, or use legacy `@tailwind base/components/utilities` directives (Tailwind v4 uses `@tailwindcss/vite` and `@theme`).
- Do NOT use `BrowserRouter` (breaks GitHub Pages sub-path refreshes).
- Do NOT expose Supabase `service_role` keys anywhere in frontend code; rely strictly on `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and PostgreSQL RLS (`auth.uid() = user_id`).
- Do NOT fabricate fake stats on an empty real account — show clean empty states with a CTA to log a trade (keep sample data strictly inside the explicit "Demo Mode" toggle).
- Do NOT embed inline SQL math or scattered PnL formulas inside React components. Put all calculations in pure functions under `src/lib/analytics.ts` and `src/lib/insightsEngine.ts`.
- Do NOT call paid external AI APIs for insights — the Conclusion Engine must run 100% deterministically in TypeScript on the user's filtered dataset.

## Verification Loop
- Keep Vitest unit tests in `src/lib/__tests__/` covering PnL, Planned vs Realized R:R, Win/Loss/Breakeven rates, Profit Factor, Expectancy, Max Drawdown, Rule Adherence %, and Edge/Leak conclusions.
- After completing each phase, run: `npm run typecheck && npm test && npm run build`.
- After UI changes, inspect desktop (`1440px`) and mobile (`390px`) layouts via `/browser` and fix any overflow, contrast, or spacing defects before reporting completion.
