'use strict';

const http = require('http');
const { getAll } = require('../buffers/PairRegistry');
const { computeMetrics } = require('../metrics');
const { getGlobalStats, getStatsByPair, getRecentTrades } = require('../db/database');

const PORT       = process.env.DASHBOARD_PORT || 3000;
const START_TIME = Date.now();
const FEE_RATE   = 0.1; // 0.1% par side, affiché dans le dashboard

function startDashboard() {
    const server = http.createServer((req, res) => {
        const url = req.url.split('?')[0];
        if (url === '/data') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(buildData()));
        } else if (url === '/trades') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(getRecentTrades()));
        } else if (url === '/' || url === '') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(HTML);
        } else {
            res.writeHead(404); res.end();
        }
    });
    server.listen(PORT, '0.0.0.0', () => console.log(`http://localhost:${PORT}`));
}

function buildData() {
    const mem    = process.memoryUsage();
    const global = getGlobalStats();
    const byPair = getStatsByPair();
    const pairs  = [];

    for (const [symbol, state] of getAll()) {
        const m = state._lastMetrics || computeMetrics(state);
        state._lastMetrics = m;

        // Premier trade ouvert pour affichage (s'il y en a plusieurs)
        const firstTrade = state.openTrades && state.openTrades.length > 0
            ? state.openTrades[0] : null;

        pairs.push({
            symbol,
            count1m:      m.count1m,
            count5m:      m.count5m,
            count30m:     m.count30m,
            vol5m:        m.avgVol5m.toFixed(0),
            tr5pct:       m.tr5pct.toFixed(4),
            tr30pct:      m.tr30pct.toFixed(4),
            sma5:         m.sma5m  ? m.sma5m.toFixed(6)  : '-',
            sma30:        m.sma30m ? m.sma30m.toFixed(6) : '-',
            signalActive: state.signalActive,
            openTradesCount: state.openTrades ? state.openTrades.length : 0,
            openTrade:    firstTrade ? {
                entryPrice: firstTrade.entryPrice,
                tp:         firstTrade.takeProfit,
                sl:         firstTrade.stopLoss,
            } : null
        });
    }

    pairs.sort((a, b) => (b.signalActive ? 1 : 0) - (a.signalActive ? 1 : 0));

    return {
        global: {
            pairs:     pairs.length,
            rss:       (mem.rss / 1024 / 1024).toFixed(1) + ' MB',
            heapUsed:  (mem.heapUsed / 1024 / 1024).toFixed(1) + ' MB',
            uptime:    _uptime(),
            feeRate:   FEE_RATE + '% / side (0.2% total)',
            ...global
        },
        byPair,
        pairs
    };
}

function _uptime() {
    const s = Math.floor((Date.now() - START_TIME) / 1000);
    return `${Math.floor(s/3600)}h ${Math.floor((s%3600)/60)}m ${s%60}s`;
}

const HTML = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Crypto Bot v3</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{background:#0d0f14;color:#c9d1d9;font-family:'Courier New',monospace;font-size:13px}
header{padding:14px 24px;border-bottom:1px solid #21262d;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
h1{font-size:15px;color:#58a6ff;letter-spacing:2px;text-transform:uppercase}
nav{display:flex;gap:8px;margin-left:auto}
nav button{background:#161b22;border:1px solid #30363d;color:#8b949e;padding:4px 12px;border-radius:4px;cursor:pointer;font-size:11px}
nav button.active{color:#58a6ff;border-color:#58a6ff}
.stats{display:flex;gap:10px;flex-wrap:wrap;padding:14px 24px;border-bottom:1px solid #21262d}
.stat{background:#161b22;border:1px solid #30363d;border-radius:6px;padding:8px 14px;min-width:110px}
.stat-label{font-size:10px;color:#8b949e;text-transform:uppercase;letter-spacing:1px}
.stat-value{font-size:15px;color:#f0f6fc;margin-top:2px}
.section{padding:14px 24px;display:none}
.section.active{display:block}
table{width:100%;border-collapse:collapse}
th{text-align:left;padding:7px 8px;font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#8b949e;border-bottom:1px solid #21262d}
td{padding:6px 8px;border-bottom:1px solid #161b22;white-space:nowrap}
tr:hover td{background:#161b22}
.sym{color:#58a6ff;font-weight:bold}
.ok{color:#3fb950}.ko{color:#f85149}
.tp{color:#3fb950;font-weight:bold}.sl{color:#f85149;font-weight:bold}
.sig-on{color:#ffa657;font-weight:bold}
.trade-on{color:#58a6ff}
.update{padding:6px 24px;font-size:10px;color:#8b949e}
</style>
</head>
<body>
<header>
  <h1>⚡ Crypto Bot v3</h1>
  <span id="uptime-badge" style="font-size:11px;color:#8b949e"></span>
  <span id="fee-badge" style="font-size:11px;color:#ffa657;margin-left:8px"></span>
  <nav>
    <button class="active" onclick="showTab('market')">Marché</button>
    <button onclick="showTab('perf')">Performance</button>
    <button onclick="showTab('trades')">Trades récents</button>
  </nav>
</header>
<div class="stats" id="stats"></div>

<div id="market" class="section active">
  <table>
    <thead><tr>
      <th>Paire</th><th>1m</th><th>5m</th><th>30m</th><th>Vol5m</th>
      <th>TR5%</th><th>TR30%</th><th>SMA5</th><th>SMA30</th>
      <th>Signal</th><th>Trades ouverts</th>
    </tr></thead>
    <tbody id="market-body"></tbody>
  </table>
</div>

<div id="perf" class="section">
  <table>
    <thead><tr>
      <th>Paire</th><th>Trades</th><th>Wins</th><th>Losses</th>
      <th>Win rate</th><th>PnL moy.</th><th>PnL total</th>
    </tr></thead>
    <tbody id="perf-body"></tbody>
  </table>
</div>

<div id="trades" class="section">
  <table>
    <thead><tr>
      <th>Paire</th><th>Entrée</th><th>Sortie</th>
      <th>Prix entrée</th><th>Prix sortie</th>
      <th>TP</th><th>SL</th><th>Résultat</th>
      <th>Durée</th><th>PnL brut%</th><th>Frais</th><th>PnL net%</th>
    </tr></thead>
    <tbody id="trades-body"></tbody>
  </table>
</div>
<div class="update" id="updated"></div>

<script>
let currentTab = 'market';
function showTab(t) {
  currentTab = t;
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('nav button').forEach(b => b.classList.remove('active'));
  document.getElementById(t).classList.add('active');
  event.target.classList.add('active');
}

function c1m(v)  { return parseInt(v)   >= 5   ? 'ok' : 'ko'; }
function c5m(v)  { return parseInt(v)   >= 20  ? 'ok' : 'ko'; }
function cT5(v)  { return parseFloat(v) > 0.1  ? 'ok' : 'ko'; }
function cT30(v) { return parseFloat(v) > 0.5  ? 'ok' : 'ko'; }

async function refresh() {
  const d = await fetch('/data').then(r=>r.json()).catch(()=>null);
  if (!d) return;
  const g = d.global;
  document.getElementById('uptime-badge').textContent = g.uptime;
  document.getElementById('fee-badge').textContent = 'Frais: ' + g.feeRate;

  document.getElementById('stats').innerHTML =
    stat('Paires', g.pairs) + stat('RAM', g.rss) + stat('Heap', g.heapUsed) +
    stat('Trades', g.totalTrades||0) + stat('Wins', g.wins||0) +
    stat('Losses', g.losses||0) +
    stat('Win rate', (g.winRate||0)+'%') +
    stat('PnL total', (g.totalPnl||0)+'%') +
    stat('PnL moy.', (g.avgPnl||0)+'%');

  if (currentTab === 'market') {
    document.getElementById('market-body').innerHTML = d.pairs.map(p => {
      const ot = p.openTrade;
      return '<tr>' +
        '<td class="sym">' + p.symbol + '</td>' +
        '<td class="' + c1m(p.count1m) + '">' + p.count1m + '</td>' +
        '<td class="' + c5m(p.count5m) + '">' + p.count5m + '</td>' +
        '<td>' + p.count30m + '</td>' +
        '<td>' + p.vol5m + '</td>' +
        '<td class="' + cT5(p.tr5pct) + '">' + p.tr5pct + '%</td>' +
        '<td class="' + cT30(p.tr30pct) + '">' + p.tr30pct + '%</td>' +
        '<td>' + p.sma5 + '</td>' +
        '<td>' + p.sma30 + '</td>' +
        '<td class="' + (p.signalActive ? 'sig-on' : '') + '">' + (p.signalActive ? 'ACTIF' : '-') + '</td>' +
        '<td class="' + (p.openTradesCount > 0 ? 'trade-on' : '') + '">' + (p.openTradesCount || '-') + '</td>' +
        '<td>' + (ot ? ot.entryPrice.toFixed(6) : '-') + '</td>' +
        '<td>' + (ot ? ot.tp.toFixed(6) : '-') + '</td>' +
        '<td>' + (ot ? ot.sl.toFixed(6) : '-') + '</td>' +
        '</tr>';
    }).join('');
  }

  if (currentTab === 'perf') {
    document.getElementById('perf-body').innerHTML = d.byPair.map(p =>
      '<tr>' +
      '<td class="sym">' + p.pair + '</td>' +
      '<td>' + p.trades + '</td>' +
      '<td class="ok">' + p.wins + '</td>' +
      '<td class="ko">' + (p.trades - p.wins) + '</td>' +
      '<td>' + p.winRate + '%</td>' +
      '<td class="' + (p.avgPnl >= 0 ? 'ok' : 'ko') + '">' + p.avgPnl + '%</td>' +
      '<td class="' + (p.totalPnl >= 0 ? 'ok' : 'ko') + '">' + p.totalPnl + '%</td>' +
      '</tr>'
    ).join('');
  }

  if (currentTab === 'trades') {
    const trades = await fetch('/trades').then(r=>r.json()).catch(()=>[]);
    document.getElementById('trades-body').innerHTML = trades.map(t => {
      const fees = (0.2).toFixed(2);
      return '<tr>' +
        '<td class="sym">' + t.pair + '</td>' +
        '<td>' + (t.entryTimestamp||'').slice(0,19).replace('T',' ') + '</td>' +
        '<td>' + (t.exitTimestamp||'').slice(0,19).replace('T',' ') + '</td>' +
        '<td>' + t.entryPrice + '</td>' +
        '<td>' + t.exitPrice + '</td>' +
        '<td>' + t.takeProfit + '</td>' +
        '<td>' + t.stopLoss + '</td>' +
        '<td class="' + (t.result==='TP'?'tp':'sl') + '">' + t.result + '</td>' +
        '<td>' + t.durationSeconds + 's</td>' +
        '<td class="' + (t.pnlPercent>=0?'ok':'ko') + '">' + t.pnlPercent + '%</td>' +
        '<td style="color:#8b949e">-' + fees + '%</td>' +
        '<td class="' + (t.pnlNetPercent>=0?'ok':'ko') + '">' + t.pnlNetPercent + '%</td>' +
        '</tr>';
    }).join('');
  }

  document.getElementById('updated').textContent = 'Mis à jour: ' + new Date().toLocaleTimeString();
}

function stat(label, val) {
  return '<div class="stat"><div class="stat-label">'+label+'</div><div class="stat-value">'+val+'</div></div>';
}

refresh();
setInterval(refresh, 2000);
</script>
</body>
</html>`;

module.exports = { startDashboard };