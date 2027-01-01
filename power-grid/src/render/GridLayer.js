import { Graphics } from 'pixi.js';
import { CELL_SIZE } from '../world/grid.js';
import { lerpColor } from './loadColor.js';

const DOUBLE_CLICK_MS = 350;
const DOUBLE_CLICK_DIST = 10;
const NIGHT_TINT = 0x1c2440; // dark navy the terrain multiplies toward at midnight
const MAX_DARKEN = 0.85; // never quite pitch black, keep it playable at night

export class GridLayer extends Graphics {
    constructor(bounds) {
        super();
        this.eventMode = 'static';
        this._lastTapTime = 0;
        this._lastTapPos = null;

        const { minCellX, maxCellX, minCellY, maxCellY } = bounds;
        const left = minCellX * CELL_SIZE;
        const right = (maxCellX + 1) * CELL_SIZE;
        const top = minCellY * CELL_SIZE;
        const bottom = (maxCellY + 1) * CELL_SIZE;

        this.rect(left, top, right - left, bottom - top).fill(0x232830);
        for (let x = minCellX; x <= maxCellX + 1; x++) {
            this.moveTo(x * CELL_SIZE, top).lineTo(x * CELL_SIZE, bottom);
        }
        for (let y = minCellY; y <= maxCellY + 1; y++) {
            this.moveTo(left, y * CELL_SIZE).lineTo(right, y * CELL_SIZE);
        }
        this.stroke({ width: 1, color: 0x3a4048, alpha: 0.5 });

        this.on('pointertap', (event) => this._handleTap(event));
    }

    // Simulates the sun: full brightness (no tint) at noon, darkening toward
    // a dark navy tint at midnight, easing back and forth through dawn/dusk.
    setTimeOfDay(hour) {
        const darkness = (1 + Math.cos((hour / 24) * Math.PI * 2)) / 2; // 1 at midnight, 0 at noon
        this.tint = lerpColor(0xffffff, NIGHT_TINT, darkness * MAX_DARKEN);
    }

    _handleTap(event) {
        const local = event.getLocalPosition(this.parent);
        const now = performance.now();
        const isDouble =
            this._lastTapPos &&
            now - this._lastTapTime < DOUBLE_CLICK_MS &&
            Math.hypot(local.x - this._lastTapPos.x, local.y - this._lastTapPos.y) < DOUBLE_CLICK_DIST;

        if (isDouble) {
            this._lastTapTime = 0;
            this._lastTapPos = null;
            this.emit('celldoubletap', local.x, local.y);
            return;
        }

        this._lastTapTime = now;
        this._lastTapPos = local;
        const cellX = Math.floor(local.x / CELL_SIZE);
        const cellY = Math.floor(local.y / CELL_SIZE);
        this.emit('celltap', cellX, cellY);
    }
}
