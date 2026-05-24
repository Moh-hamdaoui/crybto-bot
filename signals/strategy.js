'use strict';

const { computeMetrics } = require('../metrics');

const SIGNAL_COOLDOWN = 60_000;

function evaluateSignal(state) {
    const now = Date.now();

    // Cooldown only blocks re-activation, not first evaluation
    const cooldownActive = state.lastSignalCheckTs > 0 &&
                           (now - state.lastSignalCheckTs < SIGNAL_COOLDOWN);
    if (cooldownActive && !state.signalActive) return { active: false };

    const m = computeMetrics(state);
    state._lastMetrics = m;

    if (!m.mid) return { active: false };

    const condA = m.count1m >= 5 && m.count5m >= 20;
    const condB = m.bookCount >= 5;
    const condC = m.avgVol5m >= m.avgVol30m / 1.5;
    const condD = m.tr30pct > 0.5 && m.tr5pct > 0.1;
    const condE = m.sma5m && m.sma30m && Math.abs(m.sma5m - m.sma30m) > m.tr5m / 2;

    const isValid = condA && condB && condC && condD && condE;

    if (isValid) {
        if (!state.signalActive) {
            state.signalActive  = true;
            state.signalStartTs = now;
        }
        return { active: true, metrics: m };
    } else {
        const wasActive = state.signalActive;
        if (wasActive) {
            state.signalActive      = false;
            state.lastSignalCheckTs = now;
        }
        return { active: false, wasActive, signalStartTs: state.signalStartTs };
    }
}

module.exports = { evaluateSignal };