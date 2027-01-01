import { Graphics, Circle } from 'pixi.js';

const TIER_COLORS = {
    transmission: 0xffa500,
    distribution: 0x4a90e2,
};
const UNSET_COLOR = 0x888888;
const RADIUS = 7;
const HIT_RADIUS = 13; // bigger than the visible dot, forgiving to click/drop on

export class InterconnectSprite extends Graphics {
    constructor(interconnect) {
        super();
        this._interconnect = interconnect;
        this.position.set(interconnect.x, interconnect.y);
        this.eventMode = 'static';
        this.cursor = 'pointer';
        this.hitArea = new Circle(0, 0, HIT_RADIUS);
        this.connectionPointId = interconnect.id;

        this.on('pointerdown', (event) => {
            event.stopPropagation();
            if (event.ctrlKey) {
                this.emit('movedown');
                return;
            }
            if (this._interconnect.connections.length < this._interconnect.capacity) {
                this.emit('dragdown');
            }
        });
        this.on('pointertap', (event) => {
            event.stopPropagation();
            this.emit('tap');
        });
    }

    update(interconnect, { isSelected }) {
        this._interconnect = interconnect;
        this.clear();
        const color = interconnect.tier ? TIER_COLORS[interconnect.tier] : UNSET_COLOR;
        this.circle(0, 0, RADIUS).fill(color).stroke({ width: 1.5, color: 0x111318 });
        if (isSelected) {
            this.circle(0, 0, RADIUS + 4).stroke({ width: 2, color: 0xffe066 });
        }
    }

    setHighlight(tint) {
        this.tint = tint;
    }

    setPosition(x, y) {
        this.position.set(x, y);
    }
}
