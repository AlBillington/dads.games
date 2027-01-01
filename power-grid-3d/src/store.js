import { useSyncExternalStore } from 'react';
import { gameState } from './state.js';

// gameState is a plain mutable object — all the validated placement/wiring
// logic in interactions.js (ported unchanged from the 2D version) mutates it
// directly and calls a `rerender` callback. notifyStateChange IS that
// callback: React just needs to know "something changed", not what.
let version = 0;
const listeners = new Set();

export function notifyStateChange() {
    version++;
    for (const listener of listeners) listener();
}

function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

function getSnapshot() {
    return version;
}

// Subscribing components re-render on any change; they still read the live
// gameState object directly (it's always current, mutation already happened
// by the time listeners fire).
export function useGameState() {
    useSyncExternalStore(subscribe, getSnapshot);
    return gameState;
}
