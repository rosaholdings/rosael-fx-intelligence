# ROSAEL FX INTELLIGENCE — v1.0.0-free

Complete free progressive web app for forex research.

## What is included and working

- **Login** — local display name + PIN (stored only in this browser)
- **Dashboard** — last cycle, system status, currency strength snapshot, quick pairs
- **30 instruments** — majors, crosses, XAUUSD, DXY
- **Pair workspace** — overview, technical indicators, POI engine, specialist agents, history
- **Intelligence agents** — seven rule-based specialist functions
- **Macro dashboard** — World Bank annual GDP / inflation / unemployment (public API)
- **Currency strength meter** — heuristic ranking from free FX rates
- **Technical analysis** — SMA, RSI, ATR, mini candlestick chart (client-side)
- **POI engine** — market structure (HH/HL/LH/LL), BOS, CHoCH, displacement, equal-high/low liquidity concepts (deterministic rules on available OHLC)
- **Analysis history** — localStorage + JSON export
- **Settings** — auto-refresh (while tab open), synthetic fallback, browser notifications
- **PWA** — installable, offline shell via service worker

## Free data sources used

- **fxapi.app** (near-live, ~5 min updates, no key, CORS)
- Frankfurter.dev (ECB daily reference)
- fawazahmed0 currency-api on jsDelivr (daily fallback)
- World Bank API for annual macro indicators
- Synthetic OHLC when live history is unavailable (clearly labelled)

## Explicit limitations (read carefully)

| Requested feature | Status in this free build |
|-------------------|---------------------------|
| Live MT5 quotes / candle collection | Replaced by free public FX APIs (fxapi.app primary). No MT5 required. |
| True tick / order-book data | Not available free without broker. Rates refresh ~5 min from fxapi. |
| Continuous always-on backend | Not included. This is a static PWA |
| Android push notifications | Browser Notification API only. True FCM push needs a server you host |
| Production APK auto-install | Not generated. Use “Add to Home Screen” or wrap with Capacitor yourself |
| Institutional order-flow / true ICT POI | Rule-based approximation on free/synthetic candles only |
| Paid news / COT / Bloomberg feeds | Not present |

Any AI that claimed “everything can be done 100% free with live MT5 + push + APK + continuous backend” without you providing infrastructure was incorrect.

## Deploy (GitHub Pages)

1. Upload **all files** from this folder to the root of the `main` branch of your repository.
2. Enable GitHub Pages (Settings → Pages → Deploy from main).
3. Open the site URL. On Android Chrome use “Add to Home Screen” for an app-like icon.

## Optional upgrades you control

- Run MetaTrader 5 on a VPS and expose a small REST/WebSocket bridge.
- Host a free-tier worker (Cloudflare Workers / Railway free) for scheduled jobs and Web Push.
- Wrap this folder with Capacitor to produce a real APK signed by you.

Version: 1.0.0-free
