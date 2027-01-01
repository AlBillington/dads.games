import { createBuilding, getFootprint } from '../entities/Building.js';
import { BLOCKS, NUM_ROWS, zoneForBlock } from './blocks.js';

// Assigns each block a kind, deterministically (not hand-authored per
// block like the old fixed 3x3 grid, since the number of blocks per row
// now varies) — zone (residential/commercial/industrial) comes from each
// block's actual position (see blocks.zoneForBlock), which stays correct
// no matter how the row-phase offset shuffles block counts/positions.
// One industrial block near the middle becomes the plant; a couple of
// blocks are set aside as parks for variety.
function buildBlockPlan() {
    const plan = new Map();
    const middleRow = Math.floor(NUM_ROWS / 2);

    const plantBlock =
        BLOCKS.find((b) => b.rowIndex === middleRow && zoneForBlock(b) === 'industrial') ??
        BLOCKS.find((b) => zoneForBlock(b) === 'industrial');
    if (plantBlock) plan.set(plantBlock, { kind: 'plant' });

    const parkCandidates = [
        BLOCKS.find((b) => b.rowIndex === 0 && zoneForBlock(b) === 'commercial'),
        BLOCKS.find((b) => b.rowIndex === NUM_ROWS - 1 && zoneForBlock(b) === 'residential'),
    ].filter((b) => b && !plan.has(b));
    for (const b of parkCandidates) plan.set(b, { kind: 'park' });

    for (const block of BLOCKS) {
        if (plan.has(block)) continue;
        const zone = zoneForBlock(block);
        if (zone === 'residential') plan.set(block, { kind: 'houses' });
        else if (zone === 'commercial') plan.set(block, { kind: 'single', type: 'consumer', subtype: 'business' });
        else plan.set(block, { kind: 'single', type: 'consumer', subtype: 'factory' });
    }

    return plan;
}

const BLOCK_PLAN = buildBlockPlan();

export function getBlockPlan(block) {
    return BLOCK_PLAN.get(block) || null;
}

// Fits as many 2x2 houses as will cleanly fit in a w x h block, in a grid
// with a 1-cell gap between houses (each house+gap takes 3 cells except
// the last in a row/column), centering the leftover margin evenly. Small
// blocks naturally end up with just 1-2 houses instead of forcing 4 into
// too little space.
function packHouses(w, h) {
    const cols = Math.max(1, Math.floor((w + 1) / 3));
    const rows = Math.max(1, Math.floor((h + 1) / 3));
    const usedW = cols * 3 - 1;
    const usedH = rows * 3 - 1;
    const marginX = Math.floor((w - usedW) / 2);
    const marginY = Math.floor((h - usedH) / 2);

    const offsets = [];
    for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
            offsets.push([marginX + c * 3, marginY + r * 3]);
        }
    }
    return offsets;
}

// Returns every building a block should contain, as
// { cellX, cellY, footprint, type, subtype } — the single source of truth
// used both to actually create the buildings (generateTown, below) and to
// know which cells are occupied so trees don't get scattered on top of a
// building (see Trees.jsx). Park blocks return no buildings at all.
export function getBlockFootprints(block) {
    const plan = getBlockPlan(block);
    if (!plan || plan.kind === 'park') return [];
    const { cellX: bx, cellY: by, w, h } = block;

    if (plan.kind === 'single') {
        const footprint = getFootprint(plan.subtype);
        const ox = Math.floor((w - footprint.w) / 2);
        const oy = Math.floor((h - footprint.h) / 2);
        return [{ cellX: bx + ox, cellY: by + oy, footprint, type: plan.type, subtype: plan.subtype }];
    }

    if (plan.kind === 'plant') {
        const plantFootprint = getFootprint('power-plant');
        const transformerFootprint = getFootprint('substation');
        const ox = Math.floor((w - plantFootprint.w) / 2);
        const oy = Math.max(Math.floor((h - plantFootprint.h) / 2) - 1, 0);
        return [
            {
                cellX: bx + ox,
                cellY: by + oy,
                footprint: plantFootprint,
                type: 'plant',
                subtype: 'power-plant',
            },
            {
                cellX: bx + Math.floor((w - transformerFootprint.w) / 2),
                cellY: by + Math.min(oy + plantFootprint.h, h - transformerFootprint.h),
                footprint: transformerFootprint,
                type: 'transformer',
                subtype: 'substation',
            },
        ];
    }

    const footprint = getFootprint('house');
    return packHouses(w, h).map(([ox, oy]) => ({
        cellX: bx + ox,
        cellY: by + oy,
        footprint,
        type: 'consumer',
        subtype: 'house',
    }));
}

export function generateTown(state) {
    for (const block of BLOCKS) {
        for (const { cellX, cellY, type, subtype } of getBlockFootprints(block)) {
            state.buildings.push(createBuilding(type, subtype, cellX, cellY));
        }
    }
}
