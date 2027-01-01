import { findConnectionPoint } from './connectionPoints.js';

let nextLineId = 1;

export function createPowerLine(state, tier, pointA, pointB) {
    const line = {
        id: `l${nextLineId++}`,
        tier,
        fromNodeId: pointA.id,
        toNodeId: pointB.id,
    };

    for (const point of [pointA, pointB]) {
        point.connections.push(line.id);
        if (point.tier == null) {
            point.tier = tier; // interconnect adopting its first connection's tier
        }
    }

    state.lines.push(line);
    return line;
}

export function removePowerLine(state, lineId) {
    const index = state.lines.findIndex((l) => l.id === lineId);
    if (index === -1) return;

    const [line] = state.lines.splice(index, 1);

    for (const nodeId of [line.fromNodeId, line.toNodeId]) {
        const point = findConnectionPoint(state, nodeId);
        if (point) {
            point.connections = point.connections.filter((id) => id !== lineId);
        }
    }
}
