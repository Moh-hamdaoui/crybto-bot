'use strict';

require('dotenv').config();

const { getPairsToWatch, getHistoricalTrades } = require('./data/binanceApi');
const { getOrCreate } = require('./buffers/PairRegistry');
const { startWebsockets } = require('./data/websocket');
const { startDashboard } = require('./dashboard/server');
const { getTradeCount } = require('./db/database');

async function main() {
    console.log('⏳ Récupération des paires...');
    const symbols = await getPairsToWatch();

    for (const sym of symbols) getOrCreate(sym);

    console.log('⏳ Chargement historique 30min...');
    await Promise.all(symbols.map(async sym => {
        const trades = await getHistoricalTrades(sym);
        const state  = getOrCreate(sym);
        for (const t of trades) state.addTrade(t.price, t.qty, t.ts);
        console.log(`  ${sym}: ${trades.length} trades`);
    }));

    // Affiche le nombre de trades déjà en base au démarrage
    const existingTrades = getTradeCount();
    console.log(`📊 Base de données: ${existingTrades} trades historiques chargés`);

    startWebsockets(symbols);
    console.log('🔌 WebSockets démarrés');

    startDashboard();
}

main().catch(err => {
    console.error('Erreur fatale:', err.message);
    process.exit(1);
});