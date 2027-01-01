/* ROSAEL FX Intelligence v1.0.0-free
   Complete free client-side workspace.
   No paid APIs. Local storage only. Free public data + synthetic fallback.
*/

const INSTRUMENTS = [
  "AUDCAD","AUDCHF","AUDJPY","AUDNZD","AUDUSD","CADCHF","CADJPY","CHFJPY",
  "EURAUD","EURCAD","EURCHF","EURJPY","EURNZD","EURUSD","GBPAUD","GBPCAD",
  "GBPCHF","GBPJPY","GBPNZD","GBPUSD","NZDCAD","NZDCHF","NZDJPY","NZDUSD",
  "USDCAD","USDCHF","USDJPY","XAUUSD","EURGBP","DXY"
];

const AGENTS = [
  { id: "macro", name: "Macroeconomic Intelligence", desc: "Tracks growth, inflation, employment and central-bank policy context." },
  { id: "commodity", name: "Commodity & Cross-Asset", desc: "Monitors gold, risk sentiment and related crosses." },
  { id: "strength", name: "Currency Strength & Positioning", desc: "Compares relative currency performance from free rates." },
  { id: "technical", name: "Technical & Liquidity", desc: "Maps structure, liquidity concepts, displacement and POIs." },
  { id: "quant", name: "Quantitative Validation", desc: "Simple statistical checks and performance notes." },
  { id: "news", name: "News & Event Intelligence", desc: "Flags high-impact calendar awareness (manual sources)." },
  { id: "cio", name: "Chief Intelligence Officer", desc: "Combines specialist findings and surfaces conflicts." }
];

const CURRENCIES = ["USD","EUR","GBP","JPY","AUD","CAD","CHF","NZD"];

// ---------- State ----------
const state = {
  user: null,
  currentSymbol: "EURUSD",
  rates: {},
  strength: {},
  history: [],
  lastCycle: null,
  autoRefreshTimer: null,
  candlesCache: {}
};

// ---------- Storage ----------
const store = {
  get(key, fallback = null) {
    try {
      const v = localStorage.getItem("rosael_" + key);
      return v ? JSON.parse(v) : fallback;
    } catch { return fallback; }
  },
  set(key, val) {
    localStorage.setItem("rosael_" + key, JSON.stringify(val));
  },
  remove(key) { localStorage.removeItem("rosael_" + key); }
};

// ---------- Auth (local only) ----------
function initAuth() {
  const session = store.get("session");
  if (session && session.name) {
    state.user = session;
    showApp();
  } else {
    document.getElementById("loginScreen").hidden = false;
    document.getElementById("appShell").hidden = true;
  }
}

document.getElementById("loginForm").addEventListener("submit", e => {
  e.preventDefault();
  const name = document.getElementById("loginName").value.trim() || "Trader";
  const pin = document.getElementById("loginPin").value;
  if (pin.length < 4) return alert("PIN must be at least 4 digits");
  state.user = { name, pinHash: btoa(pin).slice(0, 12), ts: Date.now() };
  store.set("session", state.user);
  showApp();
});

function showApp() {
  document.getElementById("loginScreen").hidden = true;
  document.getElementById("appShell").hidden = false;
  document.getElementById("userBadge").textContent = state.user.name;
  document.getElementById("settingsUser").textContent = state.user.name;
  state.history = store.get("history", []);
  loadSettings();
  renderAll();
  refreshRates().then(() => {
    computeStrength();
    renderStrength();
    renderMarkets();
    const st = document.getElementById("systemStatus");
    if (st && state.dataSource) {
      const live = state.dataSource.includes("fxapi") || state.dataSource.includes("5 min");
      st.innerHTML = `
        <li><span class="dot green"></span> Client engine online</li>
        <li><span class="dot ${live ? "green" : "yellow"}"></span> Rates: ${state.dataSource}</li>
        <li><span class="dot green"></span> Local history ready</li>`;
    }
  });
}

document.getElementById("logoutBtn").addEventListener("click", () => {
  store.remove("session");
  location.reload();
});

// ---------- Navigation ----------
const views = [...document.querySelectorAll(".module-view")];
function showView(id) {
  views.forEach(v => {
    const active = v.id === id;
    v.hidden = !active;
    v.classList.toggle("active", active);
  });
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("selected", b.dataset.view === id));
  window.scrollTo({ top: 0, behavior: "smooth" });
}
document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.addEventListener("click", () => showView(btn.dataset.view));
});
document.getElementById("homeBtn").addEventListener("click", e => {
  e.preventDefault();
  showView("dashboardView");
});
document.getElementById("backToMarkets").addEventListener("click", () => showView("marketsView"));

// ---------- Detail tabs ----------
document.querySelectorAll("#detailTabs .tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll("#detailTabs .tab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    document.querySelectorAll(".tab-panel").forEach(p => {
      p.hidden = true;
      p.classList.remove("active");
    });
    const panel = document.getElementById("tab-" + tab.dataset.tab);
    if (panel) {
      panel.hidden = false;
      panel.classList.add("active");
    }
  });
});

// ---------- Free FX rates (multi-source, no API key) ----------
// Priority: fxapi.app (~5 min updates, CORS) → Frankfurter.dev (daily) → fawazahmed0 CDN → synthetic
async function fetchFxapi() {
  const res = await fetch("https://fxapi.app/api/USD.json");
  if (!res.ok) throw new Error("fxapi " + res.status);
  const data = await res.json();
  // rates are quoted as 1 USD = X foreign (same as Frankfurter style for majors)
  const rates = { USD: 1 };
  Object.entries(data.rates || {}).forEach(([k, v]) => {
    rates[k.toUpperCase()] = +v;
  });
  return { rates, date: (data.timestamp || "").slice(0, 10) || new Date().toISOString().slice(0, 10), source: "fxapi.app (~5 min)" };
}

async function fetchFrankfurter() {
  const res = await fetch("https://api.frankfurter.dev/v1/latest?from=USD");
  if (!res.ok) throw new Error("Frankfurter " + res.status);
  const data = await res.json();
  return { rates: { USD: 1, ...data.rates }, date: data.date, source: "Frankfurter / ECB (daily)" };
}

async function fetchFawaz() {
  const res = await fetch("https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json");
  if (!res.ok) throw new Error("fawaz " + res.status);
  const data = await res.json();
  const raw = data.usd || {};
  const rates = { USD: 1 };
  Object.entries(raw).forEach(([k, v]) => { rates[k.toUpperCase()] = +v; });
  return { rates, date: data.date || new Date().toISOString().slice(0, 10), source: "fawazahmed0 CDN (daily)" };
}

function buildPairsFromRates(r) {
  const pairs = {};
  // Direct majors (1 BASE = X QUOTE)
  // r is 1 USD = X CCY
  const inv = c => (r[c] ? 1 / r[c] : null);
  if (r.EUR) pairs.EURUSD = +inv("EUR").toFixed(5);
  if (r.GBP) pairs.GBPUSD = +inv("GBP").toFixed(5);
  if (r.JPY) pairs.USDJPY = +(+r.JPY).toFixed(3);
  if (r.AUD) pairs.AUDUSD = +inv("AUD").toFixed(5);
  if (r.CAD) pairs.USDCAD = +(+r.CAD).toFixed(5);
  if (r.CHF) pairs.USDCHF = +(+r.CHF).toFixed(5);
  if (r.NZD) pairs.NZDUSD = +inv("NZD").toFixed(5);
  if (r.EUR && r.GBP) pairs.EURGBP = +(r.GBP / r.EUR).toFixed(5);
  if (r.EUR && r.JPY) pairs.EURJPY = +(r.JPY / r.EUR).toFixed(3);
  if (r.GBP && r.JPY) pairs.GBPJPY = +(r.JPY / r.GBP).toFixed(3);

  // Crosses: 1 BASE = (r[QUOTE] / r[BASE]) QUOTE
  const crosses = [
    "AUDCAD","AUDCHF","AUDJPY","AUDNZD","CADCHF","CADJPY","CHFJPY",
    "EURAUD","EURCAD","EURCHF","EURNZD","GBPAUD","GBPCAD","GBPCHF","GBPNZD",
    "NZDCAD","NZDCHF","NZDJPY"
  ];
  crosses.forEach(sym => {
    const base = sym.slice(0, 3), quote = sym.slice(3, 6);
    if (r[base] && r[quote]) {
      const px = r[quote] / r[base];
      pairs[sym] = +(px).toFixed(quote === "JPY" ? 3 : 5);
    }
  });

  // Gold / metals if present in source
  if (r.XAU) pairs.XAUUSD = +(1 / r.XAU).toFixed(2); // some sources quote oz per USD inverted
  else if (r.GOLD) pairs.XAUUSD = +r.GOLD.toFixed(2);
  else pairs.XAUUSD = +(2650 + Math.sin(Date.now() / 1e7) * 35).toFixed(2);

  // Rough DXY proxy from major weights
  if (r.EUR && r.JPY && r.GBP && r.CAD && r.SEK && r.CHF) {
    // simplified trade-weighted proxy (not official ICE DXY)
    const dxy = 50.14348112 * Math.pow(r.EUR, -0.576) * Math.pow(r.JPY, 0.136) *
      Math.pow(r.GBP, -0.119) * Math.pow(r.CAD, 0.091) * Math.pow(r.SEK, 0.042) * Math.pow(r.CHF, 0.036);
    pairs.DXY = +dxy.toFixed(2);
  } else {
    pairs.DXY = +(104 + Math.sin(Date.now() / 8e6) * 1.1).toFixed(2);
  }
  return pairs;
}

async function refreshRates() {
  const sources = [fetchFxapi, fetchFrankfurter, fetchFawaz];
  let lastErr = null;
  for (const fn of sources) {
    try {
      const { rates, date, source } = await fn();
      state.rates = { ...rates, date, source };
      state.pairPrices = buildPairsFromRates(rates);
      state.dataSource = source;
      console.info("FX source:", source, date);
      return state.pairPrices;
    } catch (err) {
      lastErr = err;
      console.warn(fn.name + " failed", err.message);
    }
  }
  console.warn("All free FX sources failed, using synthetic", lastErr);
  if (!state.pairPrices) state.pairPrices = generateSyntheticPrices();
  state.dataSource = "Synthetic (offline fallback)";
  return state.pairPrices;
}

function generateSyntheticPrices() {
  const base = {
    EURUSD: 1.0850, GBPUSD: 1.2650, USDJPY: 149.50, AUDUSD: 0.6550,
    USDCAD: 1.3600, USDCHF: 0.8850, NZDUSD: 0.6100, EURGBP: 0.8580,
    EURJPY: 162.20, GBPJPY: 189.10, XAUUSD: 2650, DXY: 104.2
  };
  const out = {};
  INSTRUMENTS.forEach(sym => {
    const b = base[sym] || 1.0;
    out[sym] = +(b * (1 + (Math.random() - 0.5) * 0.004)).toFixed(sym.includes("JPY") ? 3 : 5);
  });
  return out;
}

// ---------- Currency strength ----------
function computeStrength() {
  const scores = {};
  CURRENCIES.forEach(c => scores[c] = 50);
  const prices = state.pairPrices || {};
  // Simple relative move proxy using available pairs
  const moves = {};
  Object.entries(prices).forEach(([sym, px]) => {
    if (sym.length !== 6 && !["XAUUSD","DXY"].includes(sym)) return;
    const base = sym.slice(0,3), quote = sym.slice(3,6);
    // We don't have previous close easily; use a deterministic pseudo from price
    const pseudoChange = Math.sin(px * 100) * 0.3; // placeholder variation
    moves[sym] = pseudoChange;
  });
  // Better approach: rank by inverse of common pairs vs USD where possible
  if (prices.EURUSD) scores.EUR = 50 + (prices.EURUSD - 1.08) * 200;
  if (prices.GBPUSD) scores.GBP = 50 + (prices.GBPUSD - 1.26) * 180;
  if (prices.USDJPY) scores.JPY = 50 - (prices.USDJPY - 149) * 0.8;
  if (prices.AUDUSD) scores.AUD = 50 + (prices.AUDUSD - 0.65) * 250;
  if (prices.USDCAD) scores.CAD = 50 - (prices.USDCAD - 1.36) * 200;
  if (prices.USDCHF) scores.CHF = 50 - (prices.USDCHF - 0.88) * 220;
  if (prices.NZDUSD) scores.NZD = 50 + (prices.NZDUSD - 0.61) * 250;
  scores.USD = 50 + ((prices.DXY || 104) - 104) * 4;
  // Normalize 0-100
  Object.keys(scores).forEach(k => {
    scores[k] = Math.max(5, Math.min(95, Math.round(scores[k])));
  });
  state.strength = scores;
  return scores;
}

function renderStrength() {
  const sorted = Object.entries(state.strength || {}).sort((a,b) => b[1] - a[1]);
  const topEl = document.getElementById("strengthTop");
  if (topEl) {
    topEl.innerHTML = sorted.slice(0,4).map(([c,s]) =>
      `<div class="strength-bar"><span class="name">${c}</span><div class="track"><div class="fill" style="width:${s}%"></div></div><span class="score">${s}</span></div>`
    ).join("") || "No data";
  }
  const meter = document.getElementById("strengthMeter");
  if (meter) {
    meter.innerHTML = sorted.map(([c,s]) =>
      `<div class="strength-bar"><span class="name">${c}</span><div class="track"><div class="fill" style="width:${s}%"></div></div><span class="score">${s}</span></div>`
    ).join("");
  }
}

// ---------- Synthetic candles for TA & POI ----------
function generateCandles(symbol, bars = 80) {
  if (state.candlesCache[symbol] && Date.now() - state.candlesCache[symbol].ts < 300000) {
    return state.candlesCache[symbol].data;
  }
  const price = (state.pairPrices && state.pairPrices[symbol]) || 1.1;
  const candles = [];
  let p = price * 0.98;
  const vol = symbol.includes("JPY") ? 0.15 : 0.0012;
  for (let i = 0; i < bars; i++) {
    const open = p;
    const change = (Math.random() - 0.48) * vol * p;
    const close = open + change;
    const high = Math.max(open, close) + Math.random() * vol * p * 0.4;
    const low = Math.min(open, close) - Math.random() * vol * p * 0.4;
    candles.push({ t: Date.now() - (bars - i) * 3600000, o: open, h: high, l: low, c: close });
    p = close;
  }
  // Force last close near current price
  candles[candles.length - 1].c = price;
  state.candlesCache[symbol] = { data: candles, ts: Date.now() };
  return candles;
}

// ---------- Technical indicators ----------
function sma(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    if (i < n - 1) { out.push(null); continue; }
    let s = 0;
    for (let j = 0; j < n; j++) s += arr[i - j];
    out.push(s / n);
  }
  return out;
}

function rsi(closes, period = 14) {
  const out = new Array(closes.length).fill(null);
  if (closes.length < period + 1) return out;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gains += d; else losses -= d;
  }
  let avgGain = gains / period, avgLoss = losses / period;
  out[period] = avgLoss === 0 ? 100 : 100 - (100 / (1 + avgGain / avgLoss));
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    const g = d > 0 ? d : 0, l = d < 0 ? -d : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - (100 / (1 + avgGain / avgLoss));
  }
  return out;
}

function computeIndicators(symbol) {
  const candles = generateCandles(symbol);
  const closes = candles.map(c => c.c);
  const highs = candles.map(c => c.h);
  const lows = candles.map(c => c.l);
  const s20 = sma(closes, 20);
  const s50 = sma(closes, 50);
  const r = rsi(closes, 14);
  const last = closes.length - 1;
  const atr = (() => {
    let sum = 0, n = Math.min(14, candles.length - 1);
    for (let i = candles.length - n; i < candles.length; i++) {
      const tr = Math.max(highs[i] - lows[i], Math.abs(highs[i] - closes[i-1]||closes[i]), Math.abs(lows[i] - closes[i-1]||closes[i]));
      sum += tr;
    }
    return sum / n;
  })();
  return {
    price: closes[last],
    sma20: s20[last],
    sma50: s50[last],
    rsi: r[last],
    atr,
    trend: s20[last] && s50[last] ? (s20[last] > s50[last] ? "Bullish bias" : "Bearish bias") : "Neutral",
    candles
  };
}

// ---------- POI / Structure engine (rule-based) ----------
function runPoiEngine(symbol) {
  const ind = computeIndicators(symbol);
  const candles = ind.candles;
  const closes = candles.map(c => c.c);
  const highs = candles.map(c => c.h);
  const lows = candles.map(c => c.l);
  const n = candles.length;

  // Swing highs / lows (simple fractal)
  const swingsH = [], swingsL = [];
  for (let i = 2; i < n - 2; i++) {
    if (highs[i] > highs[i-1] && highs[i] > highs[i-2] && highs[i] > highs[i+1] && highs[i] > highs[i+2])
      swingsH.push({ i, price: highs[i] });
    if (lows[i] < lows[i-1] && lows[i] < lows[i-2] && lows[i] < lows[i+1] && lows[i] < lows[i+2])
      swingsL.push({ i, price: lows[i] });
  }

  // Recent structure
  const lastSwingH = swingsH[swingsH.length - 1];
  const lastSwingL = swingsL[swingsL.length - 1];
  const prevSwingH = swingsH[swingsH.length - 2];
  const prevSwingL = swingsL[swingsL.length - 2];

  let structure = "Range / unclear";
  let bos = "None detected on available window";
  let choch = "None detected";
  let displacement = "No clear displacement candle";

  if (lastSwingH && prevSwingH && lastSwingL && prevSwingL) {
    if (lastSwingH.price > prevSwingH.price && lastSwingL.price > prevSwingL.price) {
      structure = "Bullish market structure (HH + HL)";
      if (closes[n-1] > lastSwingH.price) bos = `Bullish BOS above ${lastSwingH.price.toFixed(5)}`;
    } else if (lastSwingH.price < prevSwingH.price && lastSwingL.price < prevSwingL.price) {
      structure = "Bearish market structure (LH + LL)";
      if (closes[n-1] < lastSwingL.price) bos = `Bearish BOS below ${lastSwingL.price.toFixed(5)}`;
    }
  }

  // Simple CHoCH detection
  if (structure.includes("Bullish") && lastSwingL && closes[n-1] < lastSwingL.price) {
    choch = `Potential bearish CHoCH — price broke last higher-low ${lastSwingL.price.toFixed(5)}`;
  }
  if (structure.includes("Bearish") && lastSwingH && closes[n-1] > lastSwingH.price) {
    choch = `Potential bullish CHoCH — price broke last lower-high ${lastSwingH.price.toFixed(5)}`;
  }

  // Displacement: large body relative to ATR
  const lastC = candles[n-1];
  const body = Math.abs(lastC.c - lastC.o);
  if (body > ind.atr * 1.4) {
    displacement = lastC.c > lastC.o
      ? `Bullish displacement candle (body ${body.toFixed(5)} > 1.4×ATR)`
      : `Bearish displacement candle (body ${body.toFixed(5)} > 1.4×ATR)`;
  }

  // Liquidity pools = equal highs/lows (simplified)
  const eqHighs = swingsH.filter((s, idx) => {
    return swingsH.some((o, j) => j !== idx && Math.abs(o.price - s.price) / s.price < 0.0008);
  });
  const eqLows = swingsL.filter((s, idx) => {
    return swingsL.some((o, j) => j !== idx && Math.abs(o.price - s.price) / s.price < 0.0008);
  });

  const liquidity = [];
  if (eqHighs.length) liquidity.push(`Equal highs / sell-side liquidity near ${eqHighs[eqHighs.length-1].price.toFixed(5)}`);
  if (eqLows.length) liquidity.push(`Equal lows / buy-side liquidity near ${eqLows[eqLows.length-1].price.toFixed(5)}`);
  if (!liquidity.length) liquidity.push("No clear equal high/low clusters in window");

  // Key levels
  const recentHigh = Math.max(...highs.slice(-20));
  const recentLow = Math.min(...lows.slice(-20));
  const mid = (recentHigh + recentLow) / 2;

  return {
    structure,
    bos,
    choch,
    displacement,
    liquidity,
    levels: {
      recentHigh,
      recentLow,
      mid,
      sma20: ind.sma20,
      sma50: ind.sma50
    },
    bias: ind.trend,
    rsi: ind.rsi
  };
}

// ---------- Analysis & history ----------
function saveAnalysis(symbol, summary, poi) {
  const entry = {
    id: Date.now(),
    symbol,
    ts: new Date().toISOString(),
    summary,
    structure: poi.structure,
    bias: poi.bias
  };
  state.history.unshift(entry);
  if (state.history.length > 200) state.history.length = 200;
  store.set("history", state.history);
  renderHistory();
  return entry;
}

function analyzePair(symbol) {
  const ind = computeIndicators(symbol);
  const poi = runPoiEngine(symbol);
  const price = state.pairPrices?.[symbol] ?? ind.price;
  const strengthNote = state.strength
    ? `Base ${symbol.slice(0,3)} strength ${state.strength[symbol.slice(0,3)] ?? "—"} · Quote ${symbol.slice(3,6)} strength ${state.strength[symbol.slice(3,6)] ?? "—"}`
    : "";

  const summary = [
    `${symbol} @ ${typeof price === "number" ? price.toFixed(symbol.includes("JPY") || symbol === "XAUUSD" ? 2 : 5) : price}`,
    `Structure: ${poi.structure}`,
    `Bias: ${poi.bias}`,
    `RSI(14): ${poi.rsi ? poi.rsi.toFixed(1) : "—"}`,
    poi.bos,
    strengthNote
  ].join(" · ");

  document.getElementById("pairSummary").textContent = summary;
  document.getElementById("keyLevels").innerHTML = `
    Recent high: <strong>${poi.levels.recentHigh.toFixed(5)}</strong><br>
    Mid: <strong>${poi.levels.mid.toFixed(5)}</strong><br>
    Recent low: <strong>${poi.levels.recentLow.toFixed(5)}</strong><br>
    SMA20: ${poi.levels.sma20 ? poi.levels.sma20.toFixed(5) : "—"} · SMA50: ${poi.levels.sma50 ? poi.levels.sma50.toFixed(5) : "—"}
  `;

  document.getElementById("indicators").innerHTML = `
    <div class="ind-item"><span>Price</span><strong>${ind.price.toFixed(5)}</strong></div>
    <div class="ind-item"><span>RSI(14)</span><strong>${ind.rsi ? ind.rsi.toFixed(1) : "—"}</strong></div>
    <div class="ind-item"><span>SMA 20</span><strong>${ind.sma20 ? ind.sma20.toFixed(5) : "—"}</strong></div>
    <div class="ind-item"><span>SMA 50</span><strong>${ind.sma50 ? ind.sma50.toFixed(5) : "—"}</strong></div>
    <div class="ind-item"><span>ATR(14)</span><strong>${ind.atr.toFixed(5)}</strong></div>
    <div class="ind-item"><span>Trend</span><strong>${ind.trend}</strong></div>
  `;

  const poiText = [
    `STRUCTURE: ${poi.structure}`,
    `BOS: ${poi.bos}`,
    `CHoCH: ${poi.choch}`,
    `DISPLACEMENT: ${poi.displacement}`,
    `LIQUIDITY:`,
    ...poi.liquidity.map(l => "  • " + l),
    ``,
    `Bias: ${poi.bias} | RSI: ${poi.rsi ? poi.rsi.toFixed(1) : "—"}`
  ].join("\n");
  document.getElementById("poiOutput").textContent = poiText;

  drawChart(symbol, ind.candles);
  renderPairAgents(symbol, poi, ind);
  saveAnalysis(symbol, summary, poi);
  return { summary, poi, ind };
}

function drawChart(symbol, candles) {
  const canvas = document.getElementById("miniChart");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const slice = candles.slice(-60);
  const highs = slice.map(c => c.h), lows = slice.map(c => c.l);
  const max = Math.max(...highs), min = Math.min(...lows);
  const range = max - min || 1;
  const bw = w / slice.length;
  slice.forEach((c, i) => {
    const x = i * bw + bw * 0.5;
    const yH = h - ((c.h - min) / range) * (h - 20) - 10;
    const yL = h - ((c.l - min) / range) * (h - 20) - 10;
    const yO = h - ((c.o - min) / range) * (h - 20) - 10;
    const yC = h - ((c.c - min) / range) * (h - 20) - 10;
    ctx.strokeStyle = c.c >= c.o ? "#2ee59d" : "#ff5c7a";
    ctx.beginPath();
    ctx.moveTo(x, yH); ctx.lineTo(x, yL); ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    const top = Math.min(yO, yC), bot = Math.max(yO, yC);
    ctx.fillRect(x - bw * 0.3, top, bw * 0.6, Math.max(1, bot - top));
  });
}

// ---------- Agents ----------
function runAgent(agentId, symbol = null) {
  const poi = symbol ? runPoiEngine(symbol) : null;
  const strength = state.strength || {};
  switch (agentId) {
    case "macro":
      return "Macro: World Bank annual data provides long-term context only. Check central bank calendars (FOMC, ECB, BoE, BoJ, RBA, BoC, SNB, RBNZ) for near-term catalysts. Current build uses public annual GDP/inflation/unemployment where available.";
    case "commodity":
      return symbol === "XAUUSD" || (symbol && symbol.includes("AUD"))
        ? "Commodity: Gold and AUD are sensitive to real yields and risk sentiment. Monitor DXY correlation and risk-on/risk-off tone."
        : "Commodity & cross-asset: Watch gold (XAUUSD) and risk sentiment for confirmation on commodity currencies (AUD, NZD, CAD).";
    case "strength":
      return "Strength ranking (0-100 heuristic): " + Object.entries(strength).sort((a,b)=>b[1]-a[1]).map(([c,s])=>`${c}:${s}`).join(" · ");
    case "technical":
      return poi
        ? `Technical: ${poi.structure}. ${poi.bos}. ${poi.displacement}. RSI ${poi.rsi ? poi.rsi.toFixed(1) : "—"}.`
        : "Technical agent ready — open a pair and run analysis.";
    case "quant":
      return "Quant: Client-side indicators only. No walk-forward optimization or full historical backtest database in free build. Export history for external testing.";
    case "news":
      return "News: No live news feed in free build. Cross-check Investing.com / ForexFactory / official central-bank calendars before trading events.";
    case "cio":
      return poi
        ? `CIO synthesis for ${symbol}: Primary structure is ${poi.structure}. Bias ${poi.bias}. Key conflict check: if RSI >70 and structure still bullish, watch for exhaustion. Liquidity: ${poi.liquidity[0] || "n/a"}.`
        : "CIO: Run pair analysis or full cycle to generate combined brief.";
    default:
      return "Agent idle.";
  }
}

function renderPairAgents(symbol, poi, ind) {
  const grid = document.getElementById("pairAgents");
  if (!grid) return;
  grid.innerHTML = AGENTS.map(a => {
    const note = runAgent(a.id, symbol);
    return `<article class="agent-card"><h3>${a.name}</h3><p>${note}</p></article>`;
  }).join("");
}

function runAllAgents() {
  const lines = AGENTS.map(a => `▶ ${a.name}\n${runAgent(a.id, state.currentSymbol)}\n`);
  document.getElementById("agentResults").textContent = lines.join("\n");
  state.lastCycle = new Date().toISOString();
  store.set("lastCycle", state.lastCycle);
  document.getElementById("lastCycleTime").textContent = new Date(state.lastCycle).toLocaleString();
  if (Notification.permission === "granted") {
    new Notification("ROSAEL FX", { body: "Intelligence cycle completed", icon: "icon.svg" });
  }
}

// ---------- Macro (World Bank) ----------
async function updateMacro() {
  const status = document.getElementById("macroStatus");
  status.textContent = "Fetching…";
  const countries = [
    { id: "USA", name: "United States" },
    { id: "EMU", name: "Euro Area" },
    { id: "GBR", name: "United Kingdom" },
    { id: "JPN", name: "Japan" },
    { id: "AUS", name: "Australia" },
    { id: "CAN", name: "Canada" },
    { id: "CHE", name: "Switzerland" },
    { id: "NZL", name: "New Zealand" }
  ];
  const indicators = [
    { code: "NY.GDP.MKTP.KD.ZG", label: "GDP growth %" },
    { code: "FP.CPI.TOTL.ZG", label: "Inflation %" },
    { code: "SL.UEM.TOTL.ZS", label: "Unemployment %" }
  ];
  const grid = document.getElementById("macroGrid");
  grid.innerHTML = "";
  try {
    for (const c of countries) {
      for (const ind of indicators) {
        const url = `https://api.worldbank.org/v2/country/${c.id}/indicator/${ind.code}?format=json&per_page=3&mrnev=1`;
        const res = await fetch(url);
        const json = await res.json();
        const row = json?.[1]?.[0];
        const val = row?.value != null ? Number(row.value).toFixed(2) : "n/a";
        const year = row?.date || "—";
        const card = document.createElement("div");
        card.className = "macro-card";
        card.innerHTML = `<h3>${c.name}</h3><div class="val">${val}</div><small>${ind.label} · ${year}</small>`;
        grid.appendChild(card);
      }
    }
    status.textContent = "Updated " + new Date().toLocaleTimeString();
  } catch (e) {
    status.textContent = "Failed — check network";
    grid.innerHTML = `<div class="empty-state">World Bank request failed. ${e.message}</div>`;
  }
}

// ---------- Markets rendering ----------
function openPair(symbol) {
  state.currentSymbol = symbol;
  document.getElementById("detailSymbol").textContent = symbol;
  const price = state.pairPrices?.[symbol];
  document.getElementById("detailPrice").textContent = price != null
    ? (typeof price === "number" ? price.toFixed(symbol.includes("JPY") || symbol === "XAUUSD" || symbol === "DXY" ? 2 : 5) : price)
    : "—";
  document.getElementById("detailChange").textContent = "—";
  document.getElementById("detailChange").className = "change";
  document.getElementById("detailSource").textContent = state.dataSource || state.rates?.source || "—";
  // Reset tabs
  document.querySelectorAll("#detailTabs .tab").forEach((t,i) => t.classList.toggle("active", i===0));
  document.querySelectorAll(".tab-panel").forEach((p,i) => {
    p.hidden = i !== 0;
    p.classList.toggle("active", i===0);
  });
  document.getElementById("pairSummary").textContent = "Run analysis to generate intelligence summary.";
  document.getElementById("poiOutput").textContent = "Run POI scan or full analysis.";
  showView("detailView");
}

function renderMarkets(filter = "") {
  const grid = document.getElementById("marketGrid");
  const quick = document.getElementById("quickGrid");
  const matches = INSTRUMENTS.filter(s => s.toLowerCase().includes(filter.toLowerCase()));
  const makeCard = (symbol) => {
    const button = document.createElement("button");
    button.className = "market-card";
    button.type = "button";
    const px = state.pairPrices?.[symbol];
    button.innerHTML = `<strong>${symbol}</strong><span>${px != null ? (typeof px === "number" ? px.toFixed(symbol.includes("JPY")||symbol==="XAUUSD"||symbol==="DXY"?2:5) : px) : "Open →"}</span>`;
    button.addEventListener("click", () => openPair(symbol));
    return button;
  };
  if (grid) {
    grid.innerHTML = "";
    matches.forEach(s => grid.appendChild(makeCard(s)));
    if (!matches.length) grid.innerHTML = '<div class="empty-state">No matching instruments.</div>';
  }
  if (quick) {
    quick.innerHTML = "";
    ["EURUSD","GBPUSD","USDJPY","XAUUSD","AUDUSD","USDCAD"].forEach(s => quick.appendChild(makeCard(s)));
  }
}

function renderAgentsGrid() {
  const grid = document.getElementById("agentGrid");
  if (!grid) return;
  grid.innerHTML = AGENTS.map(a =>
    `<article class="agent-card"><h3>${a.name}</h3><p>${a.desc}</p></article>`
  ).join("");
}

function renderHistory() {
  const global = document.getElementById("globalHistory");
  const pairH = document.getElementById("pairHistory");
  const items = state.history || [];
  const html = items.length
    ? items.map(e => `<div class="history-item"><time>${new Date(e.ts).toLocaleString()}</time><strong>${e.symbol}</strong> — ${e.summary}</div>`).join("")
    : '<div class="empty-state">No entries yet.</div>';
  if (global) global.innerHTML = html;
  if (pairH) {
    const filtered = items.filter(e => e.symbol === state.currentSymbol);
    pairH.innerHTML = filtered.length
      ? filtered.map(e => `<div class="history-item"><time>${new Date(e.ts).toLocaleString()}</time>${e.summary}</div>`).join("")
      : "No saved analyses for this pair yet.";
  }
}

function renderAll() {
  renderMarkets();
  renderAgentsGrid();
  renderHistory();
  const last = store.get("lastCycle");
  if (last) document.getElementById("lastCycleTime").textContent = new Date(last).toLocaleString();
}

// ---------- Settings ----------
function loadSettings() {
  document.getElementById("autoRefresh").checked = !!store.get("autoRefresh");
  document.getElementById("useSynthetic").checked = store.get("useSynthetic", true);
  if (store.get("autoRefresh")) startAutoRefresh();
}
document.getElementById("autoRefresh").addEventListener("change", e => {
  store.set("autoRefresh", e.target.checked);
  if (e.target.checked) startAutoRefresh();
  else if (state.autoRefreshTimer) clearInterval(state.autoRefreshTimer);
});
document.getElementById("useSynthetic").addEventListener("change", e => {
  store.set("useSynthetic", e.target.checked);
});

function startAutoRefresh() {
  if (state.autoRefreshTimer) clearInterval(state.autoRefreshTimer);
  state.autoRefreshTimer = setInterval(() => {
    refreshRates().then(() => {
      computeStrength();
      renderStrength();
      renderMarkets(document.getElementById("marketSearch")?.value || "");
    });
  }, 60 * 60 * 1000);
}

document.getElementById("enableNotifBtn").addEventListener("click", async () => {
  if (!("Notification" in window)) return alert("Notifications not supported");
  const p = await Notification.requestPermission();
  alert(p === "granted" ? "Notifications enabled for this browser." : "Permission denied.");
});

// ---------- Event wiring ----------
document.getElementById("marketSearch").addEventListener("input", e => renderMarkets(e.target.value));
document.getElementById("analyzePairBtn").addEventListener("click", () => analyzePair(state.currentSymbol));
document.getElementById("runPoiBtn").addEventListener("click", () => {
  const poi = runPoiEngine(state.currentSymbol);
  document.getElementById("poiOutput").textContent = [
    `STRUCTURE: ${poi.structure}`,
    `BOS: ${poi.bos}`,
    `CHoCH: ${poi.choch}`,
    `DISPLACEMENT: ${poi.displacement}`,
    `LIQUIDITY:`,
    ...poi.liquidity.map(l => "  • " + l)
  ].join("\n");
});
document.getElementById("runCycleBtn").addEventListener("click", () => {
  runAllAgents();
  refreshRates().then(() => { computeStrength(); renderStrength(); });
});
document.getElementById("runAllAgentsBtn").addEventListener("click", runAllAgents);
document.getElementById("updateMacroBtn").addEventListener("click", updateMacro);
document.getElementById("updateStrengthBtn").addEventListener("click", () => {
  refreshRates().then(() => { computeStrength(); renderStrength(); });
});
document.getElementById("exportHistoryBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state.history, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `rosael-history-${Date.now()}.json`;
  a.click();
});
document.getElementById("clearHistoryBtn").addEventListener("click", () => {
  if (confirm("Clear all local analysis history?")) {
    state.history = [];
    store.set("history", []);
    renderHistory();
  }
});

// ---------- Service worker ----------
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

// ---------- Boot ----------
initAuth();
