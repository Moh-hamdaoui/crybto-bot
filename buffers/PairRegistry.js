'use strict';

const { PairState } = require('./PairState');

// symbol → PairState
const registry = new Map();

function getOrCreate(symbol) {
    let state = registry.get(symbol);
    if (!state) {
        state = new PairState(symbol);
        registry.set(symbol, state);
    }
    return state;
}

function get(symbol) {
    return registry.get(symbol) || null;
}

function getAll() {
    return registry;
}

module.exports = { getOrCreate, get, getAll };