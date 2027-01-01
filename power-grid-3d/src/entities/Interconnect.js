import { removePowerLine } from './PowerLine.js';

let nextInterconnectId = 1;

// A free-placed junction point: no owning building, unlimited simultaneous
// connections, and no fixed tier until the first line connects to it.
export function createInterconnect(x, y) {
    return {
        id: `ic${nextInterconnectId++}`,
        x,
        y,
        tier: null,
        connections: [],
        capacity: Infinity,
    };
}

export function removeInterconnect(state, interconnectId) {
    const interconnect = state.interconnects.find((i) => i.id === interconnectId);
    if (!interconnect) return;

    const lineIds = [...interconnect.connections];
    for (const lineId of lineIds) {
        removePowerLine(state, lineId);
    }

    state.interconnects = state.interconnects.filter((i) => i.id !== interconnectId);
}
