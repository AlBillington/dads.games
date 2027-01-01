import { footprintCenter } from '../world/grid.js';
import { getNodeOffset } from './Node.js';

// Unified lookup across building-nodes and free-standing interconnects —
// both are "connection points" from a wiring/rendering point of view.
export function findConnectionPoint(state, id) {
    for (const building of state.buildings) {
        const node = building.nodes.find((n) => n.id === id);
        if (node) return node;
    }
    return state.interconnects.find((ic) => ic.id === id) || null;
}

export function getConnectionPointWorldPosition(state, id) {
    for (const building of state.buildings) {
        const node = building.nodes.find((n) => n.id === id);
        if (node) {
            const center = footprintCenter(building.cellX, building.cellY, building.footprint);
            const offset = getNodeOffset(node, building);
            return { x: center.x + offset.x, y: center.y + offset.y };
        }
    }
    const ic = state.interconnects.find((i) => i.id === id);
    return ic ? { x: ic.x, y: ic.y } : null;
}
