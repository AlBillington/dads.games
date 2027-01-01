import {
    createBuilding,
    removeBuilding,
    isPlayerEditable,
    rotateBuilding,
    getFootprint,
} from '../entities/Building.js';
import { createInterconnect, removeInterconnect } from '../entities/Interconnect.js';
import { findConnectionPoint } from '../entities/connectionPoints.js';
import { canConnect } from '../entities/connectionRules.js';
import { createPowerLine, removePowerLine } from '../entities/PowerLine.js';
import {
    isFootprintFree,
    footprintAnchorFromCell,
    isPointInsideAnyBuilding,
    worldToCell,
    snapToGridCorner,
} from '../world/grid.js';

const PLACEMENT_TOOLS = {
    'place-plant': { type: 'plant', subtype: 'power-plant' },
    'place-transformer': { type: 'transformer', subtype: 'substation' },
};

export function attachInteractions(scene, state, rerender, { onBuildingPlaced } = {}) {
    scene.onEmptyCellClick = (cellX, cellY) => {
        const placement = PLACEMENT_TOOLS[state.selectedTool];
        if (placement) {
            const footprint = getFootprint(placement.subtype);
            const anchor = footprintAnchorFromCell(cellX, cellY, footprint);
            if (isFootprintFree(state, anchor.cellX, anchor.cellY, footprint)) {
                state.buildings.push(
                    createBuilding(placement.type, placement.subtype, anchor.cellX, anchor.cellY)
                );
                rerender();
                onBuildingPlaced?.();
            }
            return;
        }

        // Select tool: clicking empty space clears the current selection.
        state.selectedEntity = null;
        rerender();
    };

    scene.onEmptyCellDoubleClick = (worldX, worldY) => {
        const { x, y } = snapToGridCorner(worldX, worldY);
        if (isPointInsideAnyBuilding(state, x, y)) return;
        state.interconnects.push(createInterconnect(x, y));
        rerender();
    };

    scene.onBuildingClick = (buildingId) => {
        if (state.selectedTool !== 'select') return;
        state.selectedEntity = { kind: 'building', id: buildingId };
        rerender();
    };

    scene.onLineClick = (lineId) => {
        if (state.selectedTool !== 'select') return;
        state.selectedEntity = { kind: 'line', id: lineId };
        rerender();
    };

    scene.onLineDoubleClick = (lineId) => {
        if (state.selectedEntity?.kind === 'line' && state.selectedEntity.id === lineId) {
            state.selectedEntity = null;
        }
        removePowerLine(state, lineId);
        rerender();
    };

    scene.onInterconnectClick = (interconnectId) => {
        if (state.selectedTool !== 'select') return;
        state.selectedEntity = { kind: 'interconnect', id: interconnectId };
        rerender();
    };

    scene.onDragEnd = (sourceId, targetId) => {
        const pointA = findConnectionPoint(state, sourceId);
        const pointB = findConnectionPoint(state, targetId);
        const result = canConnect(pointA, pointB);

        if (result.ok) {
            createPowerLine(state, result.tier, pointA, pointB);
            rerender();
        } else {
            scene.flashConnectionPointReject(targetId);
        }
    };

    scene.onInterconnectMoved = () => {
        rerender();
    };

    scene.onBuildingMoved = () => {
        rerender();
    };

    // While a placement tool is active, show a green/red footprint ghost
    // under the cursor; otherwise make sure nothing lingers.
    scene.onHoverMove = (worldX, worldY) => {
        const placement = PLACEMENT_TOOLS[state.selectedTool];
        if (!placement) {
            scene.clearPlacementPreview();
            return;
        }
        const footprint = getFootprint(placement.subtype);
        const { cellX, cellY } = worldToCell(worldX, worldY);
        const anchor = footprintAnchorFromCell(cellX, cellY, footprint);
        const valid = isFootprintFree(state, anchor.cellX, anchor.cellY, footprint);
        scene.setPlacementPreview(anchor.cellX, anchor.cellY, footprint, valid);
    };

    window.addEventListener('keydown', (event) => {
        if (event.key === 'Delete' || event.key === 'Backspace') {
            deleteSelected(state, rerender);
        } else if (event.key === 'r' || event.key === 'R') {
            rotateSelected(state, rerender);
        }
    });
}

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
