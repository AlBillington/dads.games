import { useRef } from 'react';
import { gameState } from '../state.js';
import { notifyStateChange } from '../store.js';
import {
    interactionState,
    updateConnectDragPreview,
    endConnectDrag,
    setMoveValid,
    endMove,
    setPlacementPreview,
    clearPlacementPreview,
} from '../interactionState.js';
import { createBuilding, getFootprint } from '../entities/Building.js';
import { createInterconnect } from '../entities/Interconnect.js';
import {
    worldToCell,
    footprintAnchorFromCell,
    isFootprintFree,
    isFootprintWithinBounds,
    isPointWithinBounds,
    isPointInsideAnyBuilding,
    snapToGridCorner,
} from '../world/grid.js';
import { footprintOnRoad, footprintWithinCity } from '../world/blocks.js';

const PLACEMENT_TOOLS = {
    'place-plant': { type: 'plant', subtype: 'power-plant' },
    'place-transformer': { type: 'transformer', subtype: 'substation' },
};

// Simulates a double-click by timing+distance between successive clicks —
// same approach as the 2D version's GridLayer, since a real browser
// dblclick fires alongside two separate click events and would double-place
// a building rather than cleanly distinguishing "one tap" from "two".
const DOUBLE_CLICK_MS = 350;
const DOUBLE_CLICK_DIST = 0.4;

function finishMove() {
    const target = interactionState.moveTarget;
    const original = interactionState.moveOriginal;
    const valid = interactionState.moveValid;
    if (!valid && original) {
        if (target.kind === 'interconnect') {
            const ic = gameState.interconnects.find((i) => i.id === target.id);
            if (ic) {
                ic.x = original.x;
                ic.y = original.y;
            }
        } else {
            const building = gameState.buildings.find((b) => b.id === target.id);
            if (building) {
                building.cellX = original.cellX;
                building.cellY = original.cellY;
            }
        }
    }
    endMove();
    notifyStateChange();
}

function handleMoveDrag(worldX, worldZ) {
    const target = interactionState.moveTarget;
    if (target.kind === 'interconnect') {
        const ic = gameState.interconnects.find((i) => i.id === target.id);
        if (!ic) return;
        const { x, y } = snapToGridCorner(worldX, worldZ);
        ic.x = x;
        ic.y = y;
        setMoveValid(isPointWithinBounds(x, y) && !isPointInsideAnyBuilding(gameState, x, y));
    } else {
        const building = gameState.buildings.find((b) => b.id === target.id);
        if (!building) return;
        const { cellX, cellY } = worldToCell(worldX, worldZ);
        const anchor = footprintAnchorFromCell(cellX, cellY, building.footprint);
        building.cellX = anchor.cellX;
        building.cellY = anchor.cellY;
        setMoveValid(
            isFootprintWithinBounds(anchor.cellX, anchor.cellY, building.footprint) &&
                footprintWithinCity(anchor.cellX, anchor.cellY, building.footprint) &&
                isFootprintFree(gameState, anchor.cellX, anchor.cellY, building.footprint, building.id) &&
                !footprintOnRoad(anchor.cellX, anchor.cellY, building.footprint)
        );
    }
    notifyStateChange();
}

export function GroundPlane() {
    const lastClick = useRef({ time: 0, x: 0, z: 0 });

    function handlePointerMove(event) {
        if (interactionState.moveTarget) {
            handleMoveDrag(event.point.x, event.point.z);
            return;
        }
        if (interactionState.dragConnectSourceId) {
            updateConnectDragPreview({ x: event.point.x, z: event.point.z });
            return;
        }

        const placement = PLACEMENT_TOOLS[gameState.selectedTool];
        if (!placement) {
            clearPlacementPreview();
            return;
        }
        const footprint = getFootprint(placement.subtype);
        const { cellX, cellY } = worldToCell(event.point.x, event.point.z);
        const anchor = footprintAnchorFromCell(cellX, cellY, footprint);
        const valid =
            isFootprintWithinBounds(anchor.cellX, anchor.cellY, footprint) &&
            footprintWithinCity(anchor.cellX, anchor.cellY, footprint) &&
            isFootprintFree(gameState, anchor.cellX, anchor.cellY, footprint) &&
            !footprintOnRoad(anchor.cellX, anchor.cellY, footprint);
        setPlacementPreview(anchor.cellX, anchor.cellY, footprint, valid);
    }

    function handlePointerUp() {
        if (interactionState.moveTarget) {
            finishMove();
        } else if (interactionState.dragConnectSourceId) {
            // Released over empty ground (not a connection point) — cancel.
            endConnectDrag();
        }
    }

    function handleClick(event) {
        event.stopPropagation();
        // A click firing right after a move/connect drag release is just the
        // browser's normal click-after-pointerup — those gestures are fully
        // handled in pointerup, so ignore it here instead of double-acting.
        if (interactionState.moveTarget || interactionState.dragConnectSourceId) return;

        const { x, z } = event.point;
        const now = performance.now();
        const isDouble =
            now - lastClick.current.time < DOUBLE_CLICK_MS &&
            Math.hypot(x - lastClick.current.x, z - lastClick.current.z) < DOUBLE_CLICK_DIST;

        if (isDouble) {
            lastClick.current = { time: 0, x: 0, z: 0 };
            const { x: sx, y: sy } = snapToGridCorner(x, z);
            if (!isPointInsideAnyBuilding(gameState, sx, sy)) {
                gameState.interconnects.push(createInterconnect(sx, sy));
                notifyStateChange();
            }
            return;
        }
        lastClick.current = { time: now, x, z };

        const placement = PLACEMENT_TOOLS[gameState.selectedTool];
        if (placement) {
            const footprint = getFootprint(placement.subtype);
            const { cellX, cellY } = worldToCell(x, z);
            const anchor = footprintAnchorFromCell(cellX, cellY, footprint);
            if (
                isFootprintWithinBounds(anchor.cellX, anchor.cellY, footprint) &&
                footprintWithinCity(anchor.cellX, anchor.cellY, footprint) &&
                isFootprintFree(gameState, anchor.cellX, anchor.cellY, footprint) &&
                !footprintOnRoad(anchor.cellX, anchor.cellY, footprint)
            ) {
                gameState.buildings.push(createBuilding(placement.type, placement.subtype, anchor.cellX, anchor.cellY));
                notifyStateChange();
            }
            return;
        }

        gameState.selectedEntity = null;
        notifyStateChange();
    }

    return (
        <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onClick={handleClick}
        >
            <planeGeometry args={[400, 400]} />
            <meshStandardMaterial color="#3a4a3a" />
        </mesh>
    );
}
