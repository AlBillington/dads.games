export const CELL_SIZE = 26; // ~40% of the original 64px cell

// The playable area — town + margin for expansion. Used both for drawing
// the grid background and for validating placement/move destinations.
export const GRID_BOUNDS = { minCellX: -12, maxCellX: 12, minCellY: -10, maxCellY: 10 };

export function worldToCell(worldX, worldY) {
    return {
        cellX: Math.floor(worldX / CELL_SIZE),
        cellY: Math.floor(worldY / CELL_SIZE),
    };
}

export function cellToWorld(cellX, cellY) {
    return {
        x: cellX * CELL_SIZE + CELL_SIZE / 2,
        y: cellY * CELL_SIZE + CELL_SIZE / 2,
    };
}

// Snaps a free-form world position to the nearest grid corner (intersection
// of grid lines, not a cell center) — how a free-standing interconnect is
// positioned, both when first created and whenever it's moved afterward.
export function snapToGridCorner(worldX, worldY) {
    return {
        x: Math.round(worldX / CELL_SIZE) * CELL_SIZE,
        y: Math.round(worldY / CELL_SIZE) * CELL_SIZE,
    };
}

// Center of a footprint (in cells) anchored at its top-left cell.
export function footprintCenter(cellX, cellY, footprint) {
    return {
        x: cellX * CELL_SIZE + (footprint.w * CELL_SIZE) / 2,
        y: cellY * CELL_SIZE + (footprint.h * CELL_SIZE) / 2,
    };
}

// The clicked cell becomes roughly the center of the placed footprint
// rather than always its top-left corner.
export function footprintAnchorFromCell(clickedCellX, clickedCellY, footprint) {
    return {
        cellX: clickedCellX - Math.floor((footprint.w - 1) / 2),
        cellY: clickedCellY - Math.floor((footprint.h - 1) / 2),
    };
}

// excludeBuildingId lets a building check for free space while moving
// itself, without colliding against its own currently-occupied cells.
export function isFootprintFree(state, cellX, cellY, footprint, excludeBuildingId) {
    const aLeft = cellX;
    const aRight = cellX + footprint.w - 1;
    const aTop = cellY;
    const aBottom = cellY + footprint.h - 1;

    return !state.buildings.some((b) => {
        if (b.id === excludeBuildingId) return false;
        const bLeft = b.cellX;
        const bRight = b.cellX + b.footprint.w - 1;
        const bTop = b.cellY;
        const bBottom = b.cellY + b.footprint.h - 1;
        return aLeft <= bRight && aRight >= bLeft && aTop <= bBottom && aBottom >= bTop;
    });
}

export function isFootprintWithinBounds(cellX, cellY, footprint) {
    return (
        cellX >= GRID_BOUNDS.minCellX &&
        cellX + footprint.w - 1 <= GRID_BOUNDS.maxCellX &&
        cellY >= GRID_BOUNDS.minCellY &&
        cellY + footprint.h - 1 <= GRID_BOUNDS.maxCellY
    );
}

export function isPointWithinBounds(worldX, worldY) {
    const { cellX, cellY } = worldToCell(worldX, worldY);
    return (
        cellX >= GRID_BOUNDS.minCellX &&
        cellX <= GRID_BOUNDS.maxCellX &&
        cellY >= GRID_BOUNDS.minCellY &&
        cellY <= GRID_BOUNDS.maxCellY
    );
}

export function isPointInsideAnyBuilding(state, worldX, worldY) {
    const { cellX, cellY } = worldToCell(worldX, worldY);
    return state.buildings.some(
        (b) =>
            cellX >= b.cellX &&
            cellX < b.cellX + b.footprint.w &&
            cellY >= b.cellY &&
            cellY < b.cellY + b.footprint.h
    );
}
