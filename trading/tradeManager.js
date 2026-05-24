'use strict';

const { saveTrade } = require('../db/database');

const POSITION_SIZE_USDC = 10;
const FEE_RATE           = 0.001; // 0.1% par side

function openTrade(state, metrics, signalStartTs) {
    const book = state.getLastBook();
    if (!book) return;

    const tr5 = metrics.tr5m;
    if (!tr5 || tr5 <= 0) return;

    const entryPrice = book.bid; // bestBid selon spec

    const trade = {
        pair:          state.symbol,
        signalStartTs,
        signalEndTs:   null,
        entryTs:       Date.now(),
        entryPrice,
        // Spec: takeProfit = entryPrice + 3 × TR5
        // On utilise 1 × TR5 pour des fermetures plus rapides
        takeProfit:    entryPrice + 1 * tr5,
        stopLoss:      entryPrice - 1 * tr5,
        qty:           POSITION_SIZE_USDC / entryPrice,
    };

    state.openTrades.push(trade);
    console.log(`[${state.symbol}] Trade ouvert @ ${entryPrice} | TP: ${trade.takeProfit.toFixed(6)} | SL: ${trade.stopLoss.toFixed(6)} | Ouverts: ${state.openTrades.length}`);
}

function onSignalEnd(state, signalEndTs) {
    for (const trade of state.openTrades) {
        if (!trade.signalEndTs) trade.signalEndTs = signalEndTs;
    }
    if (state.openTrades.length > 0) {
        console.log(`[${state.symbol}] Signal terminé, ${state.openTrades.length} trade(s) en cours`);
    }
}

function checkAndCloseTrades(state) {
    if (!state.openTrades.length) return;

    const book = state.getLastBook();
    if (!book) return;

    const exitPrice = book.ask; // bestAsk selon spec
    const now       = Date.now();

    for (let i = state.openTrades.length - 1; i >= 0; i--) {
        const trade = state.openTrades[i];

        let result = null;
        if (exitPrice >= trade.takeProfit) result = 'TP';
        if (exitPrice <= trade.stopLoss)   result = 'SL';

        if (!result) continue;

        state.openTrades.splice(i, 1);
        _closeTrade(trade, exitPrice, result, now);
    }
}

function _closeTrade(trade, exitPrice, result, exitTs) {
    // Frais : 0.1% à l'entrée + 0.1% à la sortie = 0.2% total
    const grossPnl = (exitPrice - trade.entryPrice) / trade.entryPrice * 100;
    const fees     = FEE_RATE * 2 * 100; // 0.2%
    const netPnl   = grossPnl - fees;

    const record = {
        pair:                 trade.pair,
        signalStartTimestamp: new Date(trade.signalStartTs).toISOString(),
        signalEndTimestamp:   trade.signalEndTs ? new Date(trade.signalEndTs).toISOString() : null,
        entryTimestamp:       new Date(trade.entryTs).toISOString(),
        exitTimestamp:        new Date(exitTs).toISOString(),
        entryPrice:           trade.entryPrice,
        exitPrice,
        takeProfit:           trade.takeProfit,
        stopLoss:             trade.stopLoss,
        result,
        durationSeconds:      Math.round((exitTs - trade.entryTs) / 1000),
        pnlPercent:           parseFloat(grossPnl.toFixed(4)),
        pnlNetPercent:        parseFloat(netPnl.toFixed(4))
    };

    saveTrade(record);
    console.log(`[${trade.pair}] Trade fermé: ${result} | PnL brut: ${grossPnl.toFixed(3)}% | Frais: -0.20% | PnL net: ${netPnl.toFixed(3)}%`);
}

module.exports = { openTrade, onSignalEnd, checkAndCloseTrades };