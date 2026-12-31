const instruments = [
  "AUDCAD","AUDCHF","AUDJPY","AUDNZD","AUDUSD","CADCHF","CADJPY","CHFJPY",
  "EURAUD","EURCAD","EURCHF","EURJPY","EURNZD","EURUSD","GBPAUD","GBPCAD",
  "GBPCHF","GBPJPY","GBPNZD","GBPUSD","NZDCAD","NZDCHF","NZDJPY","NZDUSD",
  "USDCAD","USDCHF","USDJPY","XAUUSD","EURGBP","DXY"
];

const agents = [
  ["Macroeconomic Intelligence","Tracks growth, inflation, employment and central-bank policy."],
  ["Commodity & Cross-Asset Intelligence","Monitors oil, metals, gold, yields and risk sentiment."],
  ["Currency Strength & Positioning","Compares currency performance and available positioning data."],
  ["Technical & Liquidity Intelligence","Maps D1/H4 structure, liquidity, displacement and POIs."],
  ["Quantitative Validation","Tests historical behaviour and reports limitations."],
  ["News & Event Intelligence","Tracks scheduled releases and verified market-moving news."],
  ["Chief Intelligence Officer","Combines specialist findings and flags conflicts or missing evidence."]
];

const views = [...document.querySelectorAll(".module-view")];
function showView(id) {
  views.forEach(v => { const active = v.id === id; v.hidden = !active; v.classList.toggle("active", active); });
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("selected", b.dataset.view === id));
  window.scrollTo({top: 0, behavior: "smooth"});
}

document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.addEventListener("click", () => showView(btn.dataset.view));
});

function renderMarkets(filter = "") {
  const grid = document.getElementById("marketGrid");
  const matches = instruments.filter(s => s.toLowerCase().includes(filter.toLowerCase()));
  grid.innerHTML = "";
  matches.forEach(symbol => {
    const button = document.createElement("button");
    button.className = "market-card";
    button.type = "button";
    button.innerHTML = `<strong>${symbol}</strong><span>Open analysis workspace →</span>`;
    button.addEventListener("click", () => {
      document.getElementById("detailSymbol").textContent = symbol;
      showView("detailView");
    });
    grid.appendChild(button);
  });
  if (!matches.length) grid.innerHTML = '<div class="empty-state">No matching instruments.</div>';
}
renderMarkets();
document.getElementById("marketSearch").addEventListener("input", e => renderMarkets(e.target.value));

const agentGrid = document.getElementById("agentGrid");
agents.forEach(([name, description]) => {
  const card = document.createElement("article");
  card.className = "agent-card";
  card.innerHTML = `<span class="tag">PLANNED ROLE · NOT CONNECTED</span><h2>${name}</h2><p>${description}</p>`;
  agentGrid.appendChild(card);
});

document.getElementById("backToMarkets").addEventListener("click", () => showView("marketsView"));

const countries = [
  {name:"United States", code:"USA"},
  {name:"Euro Area", code:"EMU"},
  {name:"Australia", code:"AUS"},
  {name:"Canada", code:"CAN"},
  {name:"Japan", code:"JPN"},
  {name:"New Zealand", code:"NZL"},
  {name:"Switzerland", code:"CHE"}
];
const indicators = [
  {key:"gdp", label:"GDP growth", code:"NY.GDP.MKTP.KD.ZG", unit:"%"},
  {key:"inflation", label:"Inflation", code:"FP.CPI.TOTL.ZG", unit:"%"},
  {key:"unemployment", label:"Unemployment", code:"SL.UEM.TOTL.ZS", unit:"%"}
];

function formatValue(value, unit) {
  return value === null || value === undefined ? "Unavailable" : `${Number(value).toFixed(1)}${unit}`;
}
function classifyMacro(data) {
  const gdp = data.gdp?.value;
  const inflation = data.inflation?.value;
  const unemployment = data.unemployment?.value;
  if (gdp == null || inflation == null || unemployment == null) return "Insufficient observations for a basic regime summary.";
  if (gdp < 0 && inflation > 4) return "Annual data suggests stagflation pressure; confirm with newer releases.";
  if (gdp < 0) return "Annual GDP contraction; recession risk needs confirmation from newer data.";
  if (gdp > 2 && inflation < 3) return "Growth with comparatively contained inflation; expansionary backdrop.";
  if (inflation >= 4) return "Elevated annual inflation; assess current policy and newer CPI releases.";
  return "Mixed or moderate annual conditions; no strong regime conclusion.";
}

async function fetchIndicator(countryCode, indicatorCode) {
  const url = `https://api.worldbank.org/v2/country/${countryCode}/indicator/${indicatorCode}?format=json&per_page=20`;
  const response = await fetch(url, {headers: {"Accept":"application/json"}});
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = await response.json();
  const rows = Array.isArray(payload) && Array.isArray(payload[1]) ? payload[1] : [];
  const latest = rows.find(row => row.value !== null && row.value !== undefined);
  return latest ? {value: latest.value, year: latest.date} : {value:null, year:null};
}

async function loadCountry(country) {
  const result = {};
  for (const indicator of indicators) {
    result[indicator.key] = await fetchIndicator(country.code, indicator.code);
  }
  return result;
}

function macroCard(country, data) {
  const card = document.createElement("article");
  card.className = "macro-card";
  const years = indicators.map(i => data[i.key]?.year).filter(Boolean);
  const yearText = years.length ? `Latest available observation years: ${[...new Set(years)].join(", ")}` : "Observation year unavailable";
  card.innerHTML = `<div class="macro-card-head"><h2>${country.name}</h2><span class="tag">WORLD BANK</span></div>
    <div class="metric-row">${indicators.map(i => `<div class="metric"><span>${i.label}</span><strong>${formatValue(data[i.key]?.value, i.unit)}</strong><small>${data[i.key]?.year || "No year"}</small></div>`).join("")}</div>
    <p class="regime"><strong>Basic context:</strong> ${classifyMacro(data)}</p>
    <p class="source-note">${yearText}</p>`;
  return card;
}

async function updateMacro() {
  const button = document.getElementById("updateMacroBtn");
  const status = document.getElementById("macroStatus");
  const grid = document.getElementById("macroGrid");
  button.disabled = true;
  button.textContent = "Updating…";
  status.textContent = "Requesting World Bank observations…";
  grid.innerHTML = "";
  let success = 0;
  for (const country of countries) {
    const placeholder = document.createElement("article");
    placeholder.className = "macro-card";
    placeholder.innerHTML = `<h2>${country.name}</h2><p class="muted">Loading annual observations…</p>`;
    grid.appendChild(placeholder);
    try {
      const data = await loadCountry(country);
      placeholder.replaceWith(macroCard(country, data));
      success++;
      status.textContent = `Loaded ${success} of ${countries.length} economies…`;
    } catch (error) {
      placeholder.innerHTML = `<h2>${country.name}</h2><p class="error">Could not retrieve data. Check connection and retry.</p>`;
    }
  }
  status.textContent = `Finished: ${success} of ${countries.length} economies loaded.`;
  button.disabled = false;
  button.textContent = "Update data";
}
document.getElementById("updateMacroBtn").addEventListener("click", updateMacro);

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}


// Official release-source directory. These are source links, not scraped live readings.
const releaseSources = [
  {currency:"USD", economy:"United States", topic:"Inflation / CPI", provider:"Bureau of Labor Statistics", url:"https://www.bls.gov/cpi/", cadence:"Monthly"},
  {currency:"USD", economy:"United States", topic:"Employment / unemployment", provider:"Bureau of Labor Statistics", url:"https://www.bls.gov/news.release/empsit.toc.htm", cadence:"Monthly"},
  {currency:"USD", economy:"United States", topic:"GDP", provider:"Bureau of Economic Analysis", url:"https://www.bea.gov/data/gdp/gross-domestic-product", cadence:"Quarterly"},
  {currency:"USD", economy:"United States", topic:"Policy rate", provider:"Federal Reserve", url:"https://www.federalreserve.gov/monetarypolicy/openmarket.htm", cadence:"Scheduled decisions"},
  {currency:"EUR", economy:"Euro Area", topic:"Inflation / HICP", provider:"Eurostat", url:"https://ec.europa.eu/eurostat/web/hicp", cadence:"Monthly"},
  {currency:"EUR", economy:"Euro Area", topic:"Unemployment", provider:"Eurostat", url:"https://ec.europa.eu/eurostat/web/lfs", cadence:"Monthly"},
  {currency:"EUR", economy:"Euro Area", topic:"GDP", provider:"Eurostat", url:"https://ec.europa.eu/eurostat/web/national-accounts", cadence:"Quarterly"},
  {currency:"EUR", economy:"Euro Area", topic:"Policy rates", provider:"European Central Bank", url:"https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html", cadence:"Scheduled decisions"},
  {currency:"AUD", economy:"Australia", topic:"Inflation / CPI", provider:"Australian Bureau of Statistics", url:"https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation/consumer-price-index-australia", cadence:"Monthly / quarterly series"},
  {currency:"AUD", economy:"Australia", topic:"Employment / unemployment", provider:"Australian Bureau of Statistics", url:"https://www.abs.gov.au/statistics/labour/employment-and-unemployment/labour-force-australia", cadence:"Monthly"},
  {currency:"AUD", economy:"Australia", topic:"GDP", provider:"Australian Bureau of Statistics", url:"https://www.abs.gov.au/statistics/economy/national-accounts/australian-national-accounts-national-income-expenditure-and-product", cadence:"Quarterly"},
  {currency:"AUD", economy:"Australia", topic:"Cash rate", provider:"Reserve Bank of Australia", url:"https://www.rba.gov.au/statistics/cash-rate/", cadence:"Scheduled decisions"},
  {currency:"CAD", economy:"Canada", topic:"Inflation / CPI", provider:"Statistics Canada", url:"https://www.statcan.gc.ca/en/subjects-start/prices_and_price_indexes/consumer_price_indexes", cadence:"Monthly"},
  {currency:"CAD", economy:"Canada", topic:"Employment / unemployment", provider:"Statistics Canada", url:"https://www.statcan.gc.ca/en/subjects-start/labour_", cadence:"Monthly"},
  {currency:"CAD", economy:"Canada", topic:"GDP", provider:"Statistics Canada", url:"https://www.statcan.gc.ca/en/subjects-start/national_accounts", cadence:"Monthly / quarterly"},
  {currency:"CAD", economy:"Canada", topic:"Policy rate", provider:"Bank of Canada", url:"https://www.bankofcanada.ca/core-functions/monetary-policy/key-interest-rate/", cadence:"Scheduled decisions"},
  {currency:"JPY", economy:"Japan", topic:"Inflation / CPI", provider:"Statistics Bureau of Japan", url:"https://www.stat.go.jp/english/data/cpi/", cadence:"Monthly"},
  {currency:"JPY", economy:"Japan", topic:"Employment / unemployment", provider:"Statistics Bureau of Japan", url:"https://www.stat.go.jp/english/data/roudou/", cadence:"Monthly"},
  {currency:"JPY", economy:"Japan", topic:"GDP", provider:"Cabinet Office, Government of Japan", url:"https://www.esri.cao.go.jp/en/sna/menu.html", cadence:"Quarterly"},
  {currency:"JPY", economy:"Japan", topic:"Policy rate / monetary policy", provider:"Bank of Japan", url:"https://www.boj.or.jp/en/mopo/mpmdeci/index.htm", cadence:"Scheduled decisions"},
  {currency:"NZD", economy:"New Zealand", topic:"Inflation / CPI", provider:"Stats NZ", url:"https://www.stats.govt.nz/topics/consumers-price-index/", cadence:"Quarterly"},
  {currency:"NZD", economy:"New Zealand", topic:"Employment / unemployment", provider:"Stats NZ", url:"https://www.stats.govt.nz/topics/labour-market/", cadence:"Quarterly"},
  {currency:"NZD", economy:"New Zealand", topic:"GDP", provider:"Stats NZ", url:"https://www.stats.govt.nz/topics/gross-domestic-product/", cadence:"Quarterly"},
  {currency:"NZD", economy:"New Zealand", topic:"Official cash rate", provider:"Reserve Bank of New Zealand", url:"https://www.rbnz.govt.nz/monetary-policy/official-cash-rate-decisions", cadence:"Scheduled decisions"},
  {currency:"CHF", economy:"Switzerland", topic:"Inflation / CPI", provider:"Federal Statistical Office", url:"https://www.bfs.admin.ch/bfs/en/home/statistics/prices/consumer-price-index.html", cadence:"Monthly"},
  {currency:"CHF", economy:"Switzerland", topic:"Employment / unemployment", provider:"Federal Statistical Office", url:"https://www.bfs.admin.ch/bfs/en/home/statistics/work-income/employment-working-hours.html", cadence:"Quarterly / monthly indicators"},
  {currency:"CHF", economy:"Switzerland", topic:"GDP", provider:"State Secretariat for Economic Affairs (SECO)", url:"https://www.seco.admin.ch/seco/en/home/wirtschaftslage---wirtschaftspolitik/Wirtschaftslage/bip-quartalsschaetzungen-.html", cadence:"Quarterly"},
  {currency:"CHF", economy:"Switzerland", topic:"Policy rate", provider:"Swiss National Bank", url:"https://www.snb.ch/en/the-snb/mandates-goals/monetary-policy/monetary-policy-strategy", cadence:"Scheduled decisions"}
];

function renderReleaseSources(filter = "all") {
  const grid = document.getElementById("releaseGrid");
  if (!grid) return;
  grid.innerHTML = "";
  const rows = releaseSources.filter(item => filter === "all" || item.currency === filter);
  rows.forEach(item => {
    const card = document.createElement("article");
    card.className = "release-card";
    card.innerHTML = `<div class="release-head"><span class="tag">${item.currency}</span><span class="release-cadence">${item.cadence}</span></div>
      <h2>${item.topic}</h2><p>${item.economy}</p><small>${item.provider}</small>
      <a href="${item.url}" target="_blank" rel="noopener noreferrer">Open official source ↗</a>`;
    grid.appendChild(card);
  });
}
const releaseCountry = document.getElementById("releaseCountry");
if (releaseCountry) {
  releaseCountry.addEventListener("change", () => renderReleaseSources(releaseCountry.value));
  renderReleaseSources();
}
