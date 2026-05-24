'use strict';

const https = require('https');

const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL;
const agent = new https.Agent({ keepAlive: true });

async function sendDiscordSignal(signal) {

    const mem = process.memoryUsage();
    const payload = {
        pair:            signal.symbol,
        signalId:        signal.signalId,
        serverTimestamp: new Date().toISOString(),
        rss:             mem.rss,
        heapUsed:        mem.heapUsed
    };

    const body = JSON.stringify({
        content: `\n\`\`\`json\n${JSON.stringify(payload, null, 2)}\n\`\`\``
    });

    return new Promise((resolve) => {
        const url = new URL(DISCORD_WEBHOOK_URL);
        const req = https.request({
            hostname: url.hostname,
            path:     url.pathname + url.search,
            method:   'POST',
            headers:  { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
            agent
        }, (res) => {
            res.resume();
            if (res.statusCode !== 204) {
                console.error(`Discord HTTP ${res.statusCode}`);
            } else {
                console.log(`Signal envoyé: ${signal.symbol}`);
            }
            resolve();
        });
        req.on('error', (e) => { console.error('Discord err:', e.message); resolve(); });
        req.write(body);
        req.end();
    });
}

module.exports = { sendDiscordSignal };