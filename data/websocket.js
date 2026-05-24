'use strict';

const WebSocket = require('ws');
const { getOrCreate } = require('../buffers/PairRegistry');
const { evaluateSignal } = require('../signals/strategy');
const { computeMetrics } = require('../metrics');
const { openTrade, onSignalEnd, checkAndCloseTrades } = require('../trading/tradeManager');

const MAX_STREAMS   = 200;
const TRADE_COOLDOWN = 30_000; // 30s entre deux trades sur la même paire

function startWebsockets(symbols) {
    const streams = [];
    for (const s of symbols) {
        streams.push(`${s.toLowerCase()}@trade`, `${s.toLowerCase()}@bookTicker`);
    }
    for (let i = 0; i < streams.length; i += MAX_STREAMS) {
        _connect(streams.slice(i, i + MAX_STREAMS));
    }
}

function _connect(streams) {
    const url = `wss://stream.binance.com:9443/stream?streams=${streams.join('/')}`;
    const ws  = new WebSocket(url);

    ws.on('message', raw => {
        const { stream, data } = JSON.parse(raw);
        const symbol = stream.split('@')[0].toUpperCase();
        const state  = getOrCreate(symbol);

        if (stream.endsWith('@bookTicker')) {
            state.addBook(parseFloat(data.b), parseFloat(data.a), Date.now());

            // Ouvre un trade si signal actif
            // Cooldown de 30s pour éviter d'ouvrir un trade à chaque tick
            const now = Date.now();
            const lastOpen = state._lastTradeOpenTs || 0;
            if (state.signalActive && (now - lastOpen) > TRADE_COOLDOWN) {
                const m = computeMetrics(state);
                state._lastMetrics = m;
                if (m.tr5m > 0) {
                    openTrade(state, m, state.signalStartTs);
                    state._lastTradeOpenTs = now;
                }
            }

            checkAndCloseTrades(state);

        } else if (stream.endsWith('@trade')) {
            state.addTrade(parseFloat(data.p), parseFloat(data.q), data.T);

            const sig = evaluateSignal(state);
            if (sig.wasActive) {
                onSignalEnd(state, Date.now());
                state._lastTradeOpenTs = 0; // reset cooldown pour prochain signal
            }
        }
    });

    ws.on('error', err => console.error('WS error:', err.message));
    ws.on('close', () => {
        console.warn(`WS fermé — reconnexion dans 3s`);
        setTimeout(() => _connect(streams), 3000);
    });
}

module.exports = { startWebsockets };