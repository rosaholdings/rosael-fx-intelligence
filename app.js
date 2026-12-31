const instruments = [{"symbol": "AUDCAD", "type": "FX"}, {"symbol": "AUDCHF", "type": "FX"}, {"symbol": "AUDJPY", "type": "FX"}, {"symbol": "AUDNZD", "type": "FX"}, {"symbol": "AUDUSD", "type": "FX"}, {"symbol": "CADCHF", "type": "FX"}, {"symbol": "CADJPY", "type": "FX"}, {"symbol": "CHFJPY", "type": "FX"}, {"symbol": "EURAUD", "type": "FX"}, {"symbol": "EURCAD", "type": "FX"}, {"symbol": "EURCHF", "type": "FX"}, {"symbol": "EURJPY", "type": "FX"}, {"symbol": "EURNZD", "type": "FX"}, {"symbol": "EURUSD", "type": "FX"}, {"symbol": "GBPAUD", "type": "FX"}, {"symbol": "GBPCAD", "type": "FX"}, {"symbol": "GBPCHF", "type": "FX"}, {"symbol": "GBPJPY", "type": "FX"}, {"symbol": "GBPNZD", "type": "FX"}, {"symbol": "GBPUSD", "type": "FX"}, {"symbol": "NZDCAD", "type": "FX"}, {"symbol": "NZDCHF", "type": "FX"}, {"symbol": "NZDJPY", "type": "FX"}, {"symbol": "NZDUSD", "type": "FX"}, {"symbol": "USDCAD", "type": "FX"}, {"symbol": "USDCHF", "type": "FX"}, {"symbol": "USDJPY", "type": "FX"}, {"symbol": "XAUUSD", "type": "METAL"}, {"symbol": "EURGBP", "type": "FX"}, {"symbol": "DXY", "type": "INDEX"}];
const list = document.getElementById("instrumentList");
const search = document.getElementById("searchInput");
let activeFilter = "ALL";
function render(){
  const q=search.value.trim().toUpperCase();
  const shown=instruments.filter(x=>(activeFilter==="ALL"||x.type===activeFilter)&&x.symbol.includes(q));
  list.innerHTML="";
  if(!shown.length){list.innerHTML='<p class="muted">No matching instruments.</p>';return;}
  shown.forEach(x=>{
    const row=document.createElement("button");
    row.className="instrument";row.type="button";
    row.innerHTML=`<div><span class="pair-name">${x.symbol}</span><span class="pair-type">${x.type==="FX"?"FOREX":x.type}</span></div><div class="quote"><label>CURRENT PRICE</label><b>Not connected</b></div><div class="quote long"><label>LONG POI</label><b>No clear prices</b></div>`;
    row.addEventListener("click",()=>openDetail(x));
    list.appendChild(row);
  });
  document.getElementById("instrumentCount").textContent=instruments.length;
}
function openDetail(x){
  document.getElementById("detailContent").innerHTML=`
    <h2 class="detail-title">${x.symbol}</h2><div class="muted">${x.type==="FX"?"Forex instrument":x.type} · Market feed not connected</div>
    <div class="detail-grid">
      <div class="detail-box"><label>CURRENT PRICE</label><strong>Unavailable</strong></div>
      <div class="detail-box"><label>DATA STATUS</label><strong style="color:var(--gold)">Awaiting connection</strong></div>
      <div class="detail-box"><label>LONG POI</label><strong style="color:var(--teal)">No clear prices</strong></div>
      <div class="detail-box"><label>SHORT POI</label><strong style="color:var(--red)">No clear prices</strong></div>
    </div>
    <div class="detail-section"><h3>Macro intelligence</h3><p>Not yet connected. Economic releases, central-bank policy and cross-asset context will appear here after the data engine is built.</p></div>
    <div class="detail-section"><h3>Technical intelligence</h3><p>D1 bias, H4 structure, liquidity, sweep, displacement, BOS/CHoCH and M15/H1 confirmation are not yet calculated.</p></div>
    <div class="detail-section"><h3>Decision</h3><p>No trade recommendation. The application has no live price feed or validated analysis engine in this foundation version.</p></div>`;
  document.getElementById("detailDialog").showModal();
}
search.addEventListener("input",render);
document.querySelectorAll(".filter").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".filter").forEach(x=>x.classList.remove("active"));b.classList.add("active");activeFilter=b.dataset.filter;render()}));
document.getElementById("closeDialog").addEventListener("click",()=>document.getElementById("detailDialog").close());
document.getElementById("refreshBtn").addEventListener("click",()=>showToast("Foundation refreshed. Live market data is not connected."));
function showToast(s){const t=document.getElementById("toast");t.textContent=s;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2300)}
["agentsNav","alertsNav","settingsNav"].forEach(id=>document.getElementById(id).addEventListener("click",e=>{e.preventDefault();showToast("This module is scheduled for a later build stage.")}));
if("serviceWorker" in navigator && location.protocol.startsWith("http")){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}))}
render();
