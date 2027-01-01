import { useSyncExternalStore } from 'react';

// Ephemeral UI-only drag state (which connection point is mid-drag, the
// live preview line endpoint, which building/interconnect is being moved
// and whether its current position is legal) — never touches gameState
// directly, mirroring how gameState.js itself is a plain mutable object
// paired with a notify() to tell React to re-render.
export const interactionState = {
    dragConnectSourceId: null,
    dragConnectPreviewPoint: null, // { x, z } world coords
    moveTarget: null, // { kind: 'building' | 'interconnect', id }
    moveOriginal: null, // snapshot to revert to if released somewhere invalid
    moveValid: false,
    placementPreview: null, // { cellX, cellY, footprint, valid } — hover ghost while a placement tool is active
};

let version = 0;
const listeners = new Set();

function notify() {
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

export function useInteractionState() {
    useSyncExternalStore(subscribe, getSnapshot);
    return interactionState;
}

export function beginConnectDrag(sourceId) {
    interactionState.dragConnectSourceId = sourceId;
    interactionState.dragConnectPreviewPoint = null;
    notify();
}

export function updateConnectDragPreview(point) {
    interactionState.dragConnectPreviewPoint = point;
    notify();
}

export function endConnectDrag() {
    interactionState.dragConnectSourceId = null;
    interactionState.dragConnectPreviewPoint = null;
    notify();
}

export function beginMove(kind, id, original) {
    interactionState.moveTarget = { kind, id };
    interactionState.moveOriginal = original;
    interactionState.moveValid = true;
    notify();
}

export function setMoveValid(valid) {
    if (interactionState.moveValid === valid) return;
    interactionState.moveValid = valid;
    notify();
}

export function endMove() {
    interactionState.moveTarget = null;
    interactionState.moveOriginal = null;
    interactionState.moveValid = false;
    notify();
}

export function setPlacementPreview(cellX, cellY, footprint, valid) {
    const p = interactionState.placementPreview;
    if (p && p.cellX === cellX && p.cellY === cellY && p.valid === valid && p.footprint === footprint) return;
    interactionState.placementPreview = { cellX, cellY, footprint, valid };
    notify();
}

export function clearPlacementPreview() {
    if (!interactionState.placementPreview) return;
    interactionState.placementPreview = null;
    notify();
}
