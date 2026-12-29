# EdgeTerminal

A trading journal and analytics dashboard for data-driven traders.

> **Try Demo Mode (no login required)** — Explore populated sample data immediately.

## Features
- **Dashboard:** Real-time equity curve and performance metrics.
- **Trade Log:** Structured trade logging with risk-to-reward calculation and rule validation.
- **Rules Tracker:** Track trading rules and compliance.
- **Analytics & Insights:** Deep dive into trading performance and trade-based insights.

## Tech Stack
- **Frontend:** React 19, Tailwind CSS, Vite
- **State/Forms:** React Hook Form, Zod
- **Backend/Auth:** Supabase (PostgreSQL RLS)
- **Visualization:** Recharts, Lightweight Charts

## Security
- **Data Isolation:** Uses PostgreSQL Row Level Security (RLS) to ensure users only access their own trade data.
- **No Secret Exposure:** Frontend relies strictly on `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

## Setup
1. Clone the repository.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Run `npm run dev` to start the local development server.
