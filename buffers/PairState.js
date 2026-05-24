'use strict';

const TRADE_CAPACITY = 10000;
const BOOK_CAPACITY  = 100;
const TRADE_FIELDS   = 3;
const BOOK_FIELDS    = 3;

class PairState {
    constructor(symbol) {
        this.symbol = symbol;

        this.tradeBuf  = new Float64Array(TRADE_CAPACITY * TRADE_FIELDS);
        this.tradeHead = 0;
        this.tradeSize = 0;

        this.bookBuf  = new Float64Array(BOOK_CAPACITY * BOOK_FIELDS);
        this.bookHead = 0;
        this.bookSize = 0;

        this.signalActive      = false;
        this.signalStartTs     = 0;
        this.lastSignalCheckTs = 0;

        // Plusieurs trades simultanés sur la même paire
        this.openTrades = [];

        this._lastMetrics = null;
    }

    addTrade(price, qty, ts) {
        const idx = this.tradeHead * TRADE_FIELDS;
        this.tradeBuf[idx]     = price;
        this.tradeBuf[idx + 1] = qty;
        this.tradeBuf[idx + 2] = ts;
        this.tradeHead = (this.tradeHead + 1) % TRADE_CAPACITY;
        if (this.tradeSize < TRADE_CAPACITY) this.tradeSize++;
    }

    addBook(bid, ask, ts) {
        const idx = this.bookHead * BOOK_FIELDS;
        this.bookBuf[idx]     = bid;
        this.bookBuf[idx + 1] = ask;
        this.bookBuf[idx + 2] = ts;
        this.bookHead = (this.bookHead + 1) % BOOK_CAPACITY;
        if (this.bookSize < BOOK_CAPACITY) this.bookSize++;
    }

    getLastBook() {
        if (!this.bookSize) return null;
        const slot = ((this.bookHead - 1) % BOOK_CAPACITY + BOOK_CAPACITY) % BOOK_CAPACITY;
        const idx  = slot * BOOK_FIELDS;
        return { bid: this.bookBuf[idx], ask: this.bookBuf[idx + 1], ts: this.bookBuf[idx + 2] };
    }

    getMidPrice() {
        const b = this.getLastBook();
        return b ? (b.bid + b.ask) / 2 : null;
    }

    forEachTrade(cb) {
        const size = this.tradeSize, cap = TRADE_CAPACITY;
        for (let i = 0; i < size; i++) {
            const slot = ((this.tradeHead - 1 - i) % cap + cap) % cap;
            const idx  = slot * TRADE_FIELDS;
            if (cb(this.tradeBuf[idx], this.tradeBuf[idx + 1], this.tradeBuf[idx + 2]) === false) break;
        }
    }

    forEachBook(cb) {
        const size = this.bookSize, cap = BOOK_CAPACITY;
        for (let i = 0; i < size; i++) {
            const slot = ((this.bookHead - 1 - i) % cap + cap) % cap;
            const idx  = slot * BOOK_FIELDS;
            if (cb(this.bookBuf[idx], this.bookBuf[idx + 1], this.bookBuf[idx + 2]) === false) break;
        }
    }
}

module.exports = { PairState };