'use strict';

const https = require('https');

const REQUIRED = ['BTCUSDC', 'ETHUSDC', 'SOLUSDC', 'BNBUSDC', 'XRPUSDC'];
const MAX_PAIRS = 10;
const MIN_VOLUME = 1_000_000;
const EXCLUDED = ['PEPEUSDC', 'FDUSDUSDC', 'UUSDC', 'USD1USDC', 'EURUSDC'];

function httpsGet(url) {
    return new Promise((resolve, reject) => {
        https.get(url, res => {
            let raw = '';
            res.on('data', d => raw += d);
            res.on('end', () => { try { resolve(JSON.parse(raw)); } catch(e) { reject(e); } });
        }).on('error', reject);
    });
}

async function getPairsToWatch() {
    try {
        const tickers = await httpsGet('https://api.binance.com/api/v3/ticker/24hr');
        const eligible = tickers
            .filter(t => t.symbol.endsWith('USDC')
                && parseFloat(t.quoteVolume) >= MIN_VOLUME
                && !EXCLUDED.includes(t.symbol))
            .sort((a, b) => parseFloat(b.quoteVolume) - parseFloat(a.quoteVolume))
            .map(t => t.symbol);
        const all = [...new Set([...REQUIRED, ...eligible])].slice(0, MAX_PAIRS);
        console.log(`  ${all.length} paires: ${all.join(', ')}`);
        return all;
    } catch (err) {
        console.error('Erreur fetch pairs:', err.message);
        return REQUIRED;
    }
}

async function getHistoricalTrades(symbol) {
    const now     = Date.now();
    const startMs = now - 30 * 60 * 1000;
    const result  = [];
    let data;
    try {
        data = await httpsGet(`https://api.binance.com/api/v3/aggTrades?symbol=${symbol}&startTime=${startMs}&limit=1000`);
    } catch { return []; }
    if (!data.length) return [];
    for (const t of data) result.push({ price: parseFloat(t.p), qty: parseFloat(t.q), ts: t.T });
    while (data.length === 1000) {
        const nextId = data[data.length - 1].a + 1;
        try { data = await httpsGet(`https://api.binance.com/api/v3/aggTrades?symbol=${symbol}&fromId=${nextId}&limit=1000`); }
        catch { break; }
        if (!data.length) break;
        let done = false;
        for (const t of data) {
            if (t.T > now) { done = true; break; }
            if (t.T >= startMs) result.push({ price: parseFloat(t.p), qty: parseFloat(t.q), ts: t.T });
        }
        if (done || data[data.length - 1].T > now) break;
    }
    return result;
}

module.exports = { getPairsToWatch, getHistoricalTrades };