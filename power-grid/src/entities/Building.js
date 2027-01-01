import { createNodesForBuilding } from './Node.js';
import { removePowerLine } from './PowerLine.js';

let nextBuildingId = 1;

const FOOTPRINTS = {
    'power-plant': { w: 3, h: 3 },
    substation: { w: 2, h: 1 },
    house: { w: 2, h: 2 },
    factory: { w: 3, h: 3 },
    business: { w: 3, h: 3 },
};

export function getFootprint(subtype) {
    return FOOTPRINTS[subtype] || { w: 1, h: 1 };
}

export function createBuilding(type, subtype, cellX, cellY) {
    const id = `b${nextBuildingId++}`;
    const footprint = getFootprint(subtype);
    return {
        id,
        type, // 'plant' | 'transformer' | 'consumer'
        subtype, // 'power-plant', 'substation', 'house', 'factory', 'business'
        cellX, // top-left cell of the footprint
        cellY,
        footprint,
        rotation: 0, // 0 | 90 | 180 | 270
        nodes: createNodesForBuilding(id, type),
    };
}

export function isPlayerEditable(building) {
    return building.type === 'plant' || building.type === 'transformer';
}

export function rotateBuilding(building) {
    building.rotation = (building.rotation + 90) % 360;
}

export function removeBuilding(state, buildingId) {
    const building = state.buildings.find((b) => b.id === buildingId);
    if (!building) return;

    const attachedLineIds = new Set(building.nodes.flatMap((n) => n.connections));
    for (const lineId of attachedLineIds) {
        removePowerLine(state, lineId);
    }

    state.buildings = state.buildings.filter((b) => b.id !== buildingId);
}
