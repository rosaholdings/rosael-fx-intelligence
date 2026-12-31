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
