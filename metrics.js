'use strict';

function computeMetrics(state) {
    const now = Date.now();
    const mid = state.getMidPrice();

    const CUT_1M  = now - 60_000;
    const CUT_5M  = now - 300_000;
    const CUT_30M = now - 1_800_000;

    let count1m = 0, count5m = 0, count30m = 0;
    let vol5m = 0, vol30m = 0;
    let max5m = -Infinity, min5m = Infinity;
    let max30m = -Infinity, min30m = Infinity;
    const window5m = [], window30m = [];

    state.forEachTrade((price, qty, ts) => {
        if (ts < CUT_30M) return false;
        count30m++; vol30m += qty;
        if (price > max30m) max30m = price;
        if (price < min30m) min30m = price;
        window30m.push(price, ts);
        if (ts >= CUT_5M) {
            count5m++; vol5m += qty;
            if (price > max5m) max5m = price;
            if (price < min5m) min5m = price;
            window5m.push(price, ts);
            if (ts >= CUT_1M) count1m++;
        }
    });

    const tr5m    = max5m  > -Infinity ? max5m  - min5m  : 0;
    const tr30m   = max30m > -Infinity ? max30m - min30m : 0;
    const tr5pct  = mid ? (tr5m  / mid) * 100 : 0;
    const tr30pct = mid ? (tr30m / mid) * 100 : 0;

    // PairState v3 stocke (bid, ask, ts) — on prend le 3e argument
    const CUT_20S = now - 20_000;
    let bookCount = 0;
    state.forEachBook((bid, ask, ts) => {
        if (ts < CUT_20S) return false;
        bookCount++;
    });

    return {
        count1m, count5m, count30m,
        avgVol5m:  vol5m  / 5,
        avgVol30m: vol30m / 30,
        tr5m, tr5pct, tr30m, tr30pct,
        sma5m:  _timeSMA(window5m),
        sma30m: _timeSMA(window30m),
        bookCount,
        mid
    };
}

function _timeSMA(arr) {
    const len = arr.length;
    if (len < 4) return null;
    let wSum = 0, wTotal = 0;
    for (let i = len - 2; i >= 2; i -= 2) {
        const dt = arr[i - 1] - arr[i + 1];
        if (dt > 0) { wSum += arr[i] * dt; wTotal += dt; }
    }
    return wTotal > 0 ? wSum / wTotal : null;
}

module.exports = { computeMetrics };