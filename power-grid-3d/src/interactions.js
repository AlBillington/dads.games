import { removeBuilding, isPlayerEditable, rotateBuilding } from './entities/Building.js';
import { removeInterconnect } from './entities/Interconnect.js';
import { removePowerLine } from './entities/PowerLine.js';

export function deleteSelected(state, rerender) {
    const selected = state.selectedEntity;
    if (!selected) return;

    if (selected.kind === 'line') {
        removePowerLine(state, selected.id);
    } else if (selected.kind === 'interconnect') {
        removeInterconnect(state, selected.id);
    } else if (selected.kind === 'building') {
        const building = state.buildings.find((b) => b.id === selected.id);
        if (building && isPlayerEditable(building)) {
            removeBuilding(state, selected.id);
        }
    }

    state.selectedEntity = null;
    rerender();
}

export function rotateSelected(state, rerender) {
    const selected = state.selectedEntity;
    if (!selected || selected.kind !== 'building') return;
    const building = state.buildings.find((b) => b.id === selected.id);
    if (building && isPlayerEditable(building)) {
        rotateBuilding(building);
        rerender();
    }
}
