import { CELL_SIZE } from '../world/grid.js';

let nextNodeId = 1;

// Which edges get a connection point, and at what tier. Transformers are the
// odd one out (2 separate points, one per half of its 2x1 footprint) since
// that's what makes rotation meaningful (HV/LV swap sides). Everything else
// just gets a single connection point at the building's center, with its
// clickable/drop area covering the whole footprint — see BuildingSprite.
const EDGE_SPECS = {
    plant: [{ edge: 'center', tier: 'transmission' }],
    transformer: [
        { edge: 'left-center', tier: 'transmission' },
        { edge: 'right-center', tier: 'distribution' },
    ],
    consumer: [{ edge: 'center', tier: 'distribution' }],
};

function edgeOffset(edge, footprint) {
    const halfW = (footprint.w * CELL_SIZE) / 2;
    const halfH = (footprint.h * CELL_SIZE) / 2;
    switch (edge) {
        case 'top':
            return { x: 0, y: -halfH };
        case 'bottom':
            return { x: 0, y: halfH };
        case 'left':
            return { x: -halfW, y: 0 };
        case 'right':
            return { x: halfW, y: 0 };
        case 'left-center':
            return { x: -CELL_SIZE / 2, y: 0 };
        case 'right-center':
            return { x: CELL_SIZE / 2, y: 0 };
        default:
            return { x: 0, y: 0 }; // 'center'
    }
}

// Rotates an edge-midpoint offset around the building center in 90° steps.
// A no-op for 'center' nodes (0,0 rotates to itself) — rotation only ever
// visibly matters for a transformer's HV/LV sides.
export function rotateOffset(offset, rotationDegrees) {
    const steps = (((rotationDegrees / 90) % 4) + 4) % 4;
    let { x, y } = offset;
    for (let i = 0; i < steps; i++) {
        const nx = -y;
        const ny = x;
        x = nx;
        y = ny;
    }
    return { x, y };
}

// A node's canonical edge + the building's current footprint/rotation is the
// single source of truth for its offset — nothing about rotation is baked
// into the node itself.
export function getNodeOffset(node, building) {
    return rotateOffset(edgeOffset(node.edge, building.footprint), building.rotation);
}

export function createNodesForBuilding(buildingId, type) {
    const specs = EDGE_SPECS[type] || [];
    return specs.map((spec) => ({
        id: `n${nextNodeId++}`,
        buildingId,
        edge: spec.edge,
        tier: spec.tier,
        connections: [],
        // A single center node stands in for the whole building, so it can
        // take as many lines as the player wants (same idea as an
        // interconnect). A transformer's LV side is the same story in real
        // life — one transformer commonly fans a single primary feed out to
        // many secondary drops — so only its HV intake stays capped at one
        // incoming feed for now (multiple HV feeds would be a redundancy/
        // contingency feature, not a load-spreading one).
        capacity: type === 'transformer' && spec.edge === 'left-center' ? 1 : Infinity,
    }));
}
