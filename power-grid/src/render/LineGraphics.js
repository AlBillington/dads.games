import { Graphics } from 'pixi.js';
import { getConnectionPointWorldPosition } from '../entities/connectionPoints.js';
import { getLoadColor } from './loadColor.js';

// Tier still controls thickness (transmission carries more, reads thicker);
// color represents load instead, so congestion is visible independent of
// which tier a line is.
const TIER_WIDTH = {
    transmission: 4,
    distribution: 2,
};
const HIT_WIDTH = 16; // much wider than the visible stroke, forgiving to click/double-click
const DOUBLE_CLICK_MS = 350;

export class LineSprite extends Graphics {
    constructor() {
        super();
        this.eventMode = 'static';
        this.cursor = 'pointer';
        this._lastTapTime = 0;

        this.on('pointertap', (event) => {
            event.stopPropagation();
            const now = performance.now();
            const isDouble = now - this._lastTapTime < DOUBLE_CLICK_MS;
            this._lastTapTime = isDouble ? 0 : now;
            this.emit(isDouble ? 'doubletap' : 'tap');
        });
    }

    update(line, state, isSelected, load, capacity) {
        const from = getConnectionPointWorldPosition(state, line.fromNodeId);
        const to = getConnectionPointWorldPosition(state, line.toNodeId);
        this.clear();
        if (!from || !to) return;

        const width = TIER_WIDTH[line.tier] || 2;
        const color = getLoadColor(load, capacity);

        // Invisible wide stroke purely so the hit area is much more forgiving
        // than the thin visible line itself.
        this.moveTo(from.x, from.y)
            .lineTo(to.x, to.y)
            .stroke({ width: HIT_WIDTH, color: 0xffffff, alpha: 0 });

        this.moveTo(from.x, from.y)
            .lineTo(to.x, to.y)
            .stroke({ width, color: isSelected ? 0xffe066 : color });
    }
}
