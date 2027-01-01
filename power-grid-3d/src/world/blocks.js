// Shared geometry for the town's city-block layout — roads, pavement,
// trees, and the placeholder town's building positions all key off this so
// they stay consistent with each other.
//
// Layout: rows stack top-to-bottom (uniform, full-width horizontal roads
// between them), but each row divides its own width into blocks
// independently — alternating between two "phases" with a different
// number/size of blocks. Adjacent rows' internal roads land at different X
// positions (a brick/running-bond offset), so most internal crossings are
// T-junctions where one row's street dead-ends into the next row's block,
// rather than every crossing being a 4-way intersection. The outer
// perimeter is still one continuous rectangle (every row shares the same
// overall width) — that's what makes the loop road possible.
const ROAD_WIDTH = 1;
const INTERIOR_WIDTH = 13; // shared by every row so the west/east perimeter lines up

// Per-row-band column partitions (block widths, left to right), keyed by
// rowIndex % 2. Both phases' widths + gaps must sum to INTERIOR_WIDTH.
const ROW_PHASES = [
    [4, 4, 3], // phase A (even rows): 3 blocks — 4+1+4+1+3 = 13
    [6, 6], // phase B (odd rows): 2 blocks, offset from phase A — 6+1+6 = 13
];
const ROW_HEIGHTS = [4, 5, 4, 5, 4]; // 5 rows, alternating phase A/B/A/B/A

function layoutBands(sizes) {
    const bands = [];
    let pos = ROAD_WIDTH;
    for (let i = 0; i < sizes.length; i++) {
        bands.push({ start: pos, size: sizes[i] });
        pos += sizes[i] + ROAD_WIDTH;
    }
    const perimeterMinRaw = 0;
    const perimeterMaxRaw = pos - ROAD_WIDTH;
    const shift = -Math.round((perimeterMaxRaw - perimeterMinRaw) / 2);
    return {
        bands: bands.map((b) => ({ start: b.start + shift, size: b.size })),
        perimeterMin: perimeterMinRaw + shift,
        perimeterMax: perimeterMaxRaw + shift,
    };
}

const ROW_LAYOUT = layoutBands(ROW_HEIGHTS);
// Reuse the same helper for the shared column envelope (perimeter + shift)
// so every row's columns land in the same world-space frame.
const COLUMN_ENVELOPE = layoutBands([INTERIOR_WIDTH]);
export const CITY_MIN_X = COLUMN_ENVELOPE.perimeterMin;
export const CITY_MAX_X = COLUMN_ENVELOPE.perimeterMax;
export const CITY_MIN_Z = ROW_LAYOUT.perimeterMin;
export const CITY_MAX_Z = ROW_LAYOUT.perimeterMax;
const COLUMN_CONTENT_START = COLUMN_ENVELOPE.bands[0].start; // = CITY_MIN_X + ROAD_WIDTH

export const NUM_ROWS = ROW_HEIGHTS.length;
export const CITY_BOUNDS = { minCellX: CITY_MIN_X, maxCellX: CITY_MAX_X, minCellY: CITY_MIN_Z, maxCellY: CITY_MAX_Z };
// Z span of each row band, in row order — Roads.jsx needs this to know
// where each row's horizontal boundary lines fall.
export const ROW_BANDS = ROW_LAYOUT.bands;

function columnsForRow(rowIndex) {
    const widths = ROW_PHASES[rowIndex % 2];
    const bands = [];
    let pos = COLUMN_CONTENT_START;
    for (const w of widths) {
        bands.push({ start: pos, size: w });
        pos += w + ROAD_WIDTH;
    }
    return bands;
}

// Flat list of every block: { cellX, cellY, w, h, rowIndex, colIndex }.
export const BLOCKS = [];
for (let rowIndex = 0; rowIndex < NUM_ROWS; rowIndex++) {
    const rowBand = ROW_LAYOUT.bands[rowIndex];
    const colBands = columnsForRow(rowIndex);
    for (let colIndex = 0; colIndex < colBands.length; colIndex++) {
        const cb = colBands[colIndex];
        BLOCKS.push({
            cellX: cb.start,
            cellY: rowBand.start,
            w: cb.size,
            h: rowBand.size,
            rowIndex,
            colIndex,
        });
    }
}

export function blockCenter(block) {
    return { x: block.cellX + block.w / 2, z: block.cellY + block.h / 2 };
}

// West/center/east zoning by each block's horizontal position within the
// city, independent of which row-phase it belongs to — "houses on one
// side, commercial together, industrial on the other edge" regardless of
// the brick offset.
export function zoneForBlock(block) {
    const { x } = blockCenter(block);
    const t = (x - COLUMN_CONTENT_START) / INTERIOR_WIDTH; // 0..1 across the city
    if (t < 1 / 3) return 'residential';
    if (t < 2 / 3) return 'commercial';
    return 'industrial';
}

// --- Road network -----------------------------------------------------
// A vertical road exists at x for the span of row `rowIndex` if x is one
// of that row's column-band boundaries — including its west/east edges,
// which are always the shared city perimeter, so every row implicitly
// borders it.
export function verticalXsForRow(rowIndex) {
    const colBands = columnsForRow(rowIndex);
    const xs = [CITY_MIN_X];
    for (let i = 0; i < colBands.length - 1; i++) {
        xs.push(colBands[i].start + colBands[i].size);
    }
    xs.push(CITY_MAX_X);
    return xs;
}

// True if the given cell sits on any road (a horizontal row-boundary line,
// or a vertical line within whichever row it borders) — used to keep
// buildings off roads (they can still go anywhere on a block's interior).
export function isRoadCell(cellX, cellY) {
    if (cellX < CITY_MIN_X || cellX > CITY_MAX_X || cellY < CITY_MIN_Z || cellY > CITY_MAX_Z) return false;

    const horizontalLines = [CITY_MIN_Z, ...ROW_LAYOUT.bands.map((b) => b.start + b.size)];
    if (horizontalLines.includes(cellY)) return true;

    const rowIndex = ROW_LAYOUT.bands.findIndex((b) => cellY >= b.start && cellY < b.start + b.size);
    if (rowIndex === -1) return false;
    return verticalXsForRow(rowIndex).includes(cellX);
}

export function footprintOnRoad(cellX, cellY, footprint) {
    for (let x = cellX; x < cellX + footprint.w; x++) {
        for (let y = cellY; y < cellY + footprint.h; y++) {
            if (isRoadCell(x, y)) return true;
        }
    }
    return false;
}

export function footprintWithinCity(cellX, cellY, footprint) {
    return (
        cellX >= CITY_MIN_X &&
        cellX + footprint.w - 1 <= CITY_MAX_X &&
        cellY >= CITY_MIN_Z &&
        cellY + footprint.h - 1 <= CITY_MAX_Z
    );
}
