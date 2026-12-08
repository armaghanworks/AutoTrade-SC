'use strict';

// BR-10: the "lowest acceptable price" a seller sets (hidden from buyers) can be no lower than this share of the asking price.
// 85 means a seller can allow at most a 15% discount.
const MIN_FLOOR_PERCENT = 85;

// Offers and counters: a buyer who tries prices below the hidden lowest price too many times must wait.
const MAX_TOO_LOW_TRIES = 5;
const TOO_LOW_WINDOW_MS = 60 * 60 * 1000;

const floorBounds = (price) => ({ lowest: Math.ceil((price * MIN_FLOOR_PERCENT) / 100), highest: price });

module.exports = { MIN_FLOOR_PERCENT, MAX_TOO_LOW_TRIES, TOO_LOW_WINDOW_MS, floorBounds };