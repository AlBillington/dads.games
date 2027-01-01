import { createBuilding } from '../entities/Building.js';

// A small, fixed placeholder town for the POC: two rows of consumer
// buildings (sized per their footprint — houses 2x2, factory/business 3x3)
// with an empty band in the middle for the player to build plants/
// transformers and route lines through. Positions are spaced to avoid
// footprint overlap.
const TOWN_LAYOUT = [
    { cellX: -9, cellY: -8, subtype: 'house' },
    { cellX: -4, cellY: -8, subtype: 'house' },
    { cellX: 0, cellY: -8, subtype: 'factory' },
    { cellX: 5, cellY: -8, subtype: 'house' },
    { cellX: -9, cellY: 5, subtype: 'house' },
    { cellX: -4, cellY: 5, subtype: 'business' },
    { cellX: 1, cellY: 5, subtype: 'house' },
    { cellX: 5, cellY: 5, subtype: 'factory' },
];

export function generateTown(state) {
    for (const { cellX, cellY, subtype } of TOWN_LAYOUT) {
        state.buildings.push(createBuilding('consumer', subtype, cellX, cellY));
    }
}
