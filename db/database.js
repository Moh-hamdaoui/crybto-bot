'use strict';

const Database = require('better-sqlite3');
const path     = require('path');
const fs       = require('fs');

const DB_PATH = process.env.DB_PATH || path.join('/app/data', 'trades.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

db.exec(`
    CREATE TABLE IF NOT EXISTS trades (
        id                   INTEGER PRIMARY KEY AUTOINCREMENT,
        pair                 TEXT NOT NULL,
        signalStartTimestamp TEXT,
        signalEndTimestamp   TEXT,
        entryTimestamp       TEXT,
        exitTimestamp        TEXT,
        entryPrice           REAL,
        exitPrice            REAL,
        takeProfit           REAL,
        stopLoss             REAL,
        result               TEXT,
        durationSeconds      INTEGER,
        pnlPercent           REAL,
        pnlNetPercent        REAL,
        createdAt            TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_pair ON trades(pair);
    CREATE INDEX IF NOT EXISTS idx_result ON trades(result);
`);

const stmtInsert = db.prepare(`
    INSERT INTO trades (pair, signalStartTimestamp, signalEndTimestamp,
        entryTimestamp, exitTimestamp, entryPrice, exitPrice,
        takeProfit, stopLoss, result, durationSeconds, pnlPercent, pnlNetPercent)
    VALUES (@pair, @signalStartTimestamp, @signalEndTimestamp,
        @entryTimestamp, @exitTimestamp, @entryPrice, @exitPrice,
        @takeProfit, @stopLoss, @result, @durationSeconds, @pnlPercent, @pnlNetPercent)
`);

const stmtGlobal = db.prepare(`
    SELECT
        COUNT(*)                                        AS totalTrades,
        SUM(CASE WHEN result='TP' THEN 1 ELSE 0 END)   AS wins,
        SUM(CASE WHEN result='SL' THEN 1 ELSE 0 END)   AS losses,
        ROUND(AVG(pnlNetPercent), 4)                    AS avgPnl,
        ROUND(SUM(pnlNetPercent), 4)                    AS totalPnl
    FROM trades
`);

const stmtByPair = db.prepare(`
    SELECT
        pair,
        COUNT(*)                                        AS trades,
        SUM(CASE WHEN result='TP' THEN 1 ELSE 0 END)   AS wins,
        ROUND(AVG(pnlNetPercent), 4)                    AS avgPnl,
        ROUND(SUM(pnlNetPercent), 4)                    AS totalPnl
    FROM trades
    GROUP BY pair
    ORDER BY trades DESC
`);

const stmtRecent = db.prepare(`SELECT * FROM trades ORDER BY id DESC LIMIT 50`);
const stmtCount  = db.prepare(`SELECT COUNT(*) as count FROM trades`);

function saveTrade(record) {
    stmtInsert.run(record);
}

function getGlobalStats() {
    const row = stmtGlobal.get();
    const winRate = row.totalTrades > 0
        ? ((row.wins / row.totalTrades) * 100).toFixed(1)
        : '0.0';
    return { ...row, winRate };
}

function getStatsByPair() {
    return stmtByPair.all().map(r => ({
        ...r,
        winRate: r.trades > 0 ? ((r.wins / r.trades) * 100).toFixed(1) : '0.0'
    }));
}

function getRecentTrades() {
    return stmtRecent.all();
}

function getTradeCount() {
    return stmtCount.get().count;
}

module.exports = { saveTrade, getGlobalStats, getStatsByPair, getRecentTrades, getTradeCount };