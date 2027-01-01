import { Container, Graphics, Circle, Rectangle, BlurFilter } from 'pixi.js';
import { CELL_SIZE, footprintCenter } from '../world/grid.js';
import { getNodeOffset } from '../entities/Node.js';
import { getLoadColor, lerpColor } from './loadColor.js';
import { getDemandMultiplier } from '../simulation/load.js';

const BODY_COLORS = {
    'power-plant': 0xd9534f,
    substation: 0x5bc0de,
    house: 0x8bc34a,
    factory: 0x795548,
    business: 0xffc107,
};

const NODE_COLORS = {
    transmission: 0xffa500,
    distribution: 0x4a90e2,
};

const NODE_RADIUS = 8;
const NODE_HIT_RADIUS = 13; // bigger than the visible dot, forgiving to click/drop on
const BODY_PADDING = 3; // keep grid lines visible around the footprint edge

const WINDOW_DIM_LIT_COLOR = 0x8a6a2a; // dim amber, low usage right now
const WINDOW_BRIGHT_LIT_COLOR = 0xffe066; // bright yellow, peak usage right now
const WINDOW_UNLIT_COLOR = 0x2a2e35;
const WINDOW_SIZE_RATIO = 0.35;
// Observed demand-multiplier range across the curves in simulation/load.js —
// clamps + normalizes it into a 0..1 brightness fraction.
const WINDOW_BRIGHTNESS_MIN_MULTIPLIER = 0.1;
const WINDOW_BRIGHTNESS_MAX_MULTIPLIER = 1.6;

const USAGE_FILL_BASE_COLOR = 0x2ecc71; // green, well under capacity
const USAGE_FILL_WARN_START = 0.8;

// Top-down view — windows read as marks along the building's outer wall
// line, not scattered across the roof interior.
function windowPositions(footprint) {
    const { w, h } = footprint;
    const halfW = (w * CELL_SIZE) / 2;
    const halfH = (h * CELL_SIZE) / 2;
    const inset = CELL_SIZE * 0.22;
    const cellCenter = (i, count) => (i - (count - 1) / 2) * CELL_SIZE;

    const positions = [];
    for (let gx = 0; gx < w; gx++) {
        const x = cellCenter(gx, w);
        positions.push({ x, y: -halfH + inset });
        positions.push({ x, y: halfH - inset });
    }
    // Left/right edges, skipping the corner rows already covered above.
    for (let gy = 1; gy < h - 1; gy++) {
        const y = cellCenter(gy, h);
        positions.push({ x: -halfW + inset, y });
        positions.push({ x: halfW - inset, y });
    }
    return positions;
}

export class BuildingSprite extends Container {
    constructor(building) {
        super();
        const center = footprintCenter(building.cellX, building.cellY, building.footprint);
        this.position.set(center.x, center.y);
        this.eventMode = 'static';

        this._building = building;

        this._body = new Graphics();
        this._body.eventMode = 'static';
        this._body.cursor = 'pointer';
        this.addChild(this._body);

        this._glow = new Graphics();
        this._glow.eventMode = 'none'; // decorative only
        this._glow.filters = [new BlurFilter({ strength: 3 })];
        this._glow.blendMode = 'add';
        this.addChild(this._glow);

        this._windows = new Graphics();
        this._windows.eventMode = 'none'; // decorative only
        this.addChild(this._windows);

        this._usageFill = new Graphics();
        this._usageFill.eventMode = 'none'; // decorative only
        this.addChild(this._usageFill);

        // Clips the fill to the body's rounded-rect shape so a partial fill
        // never pokes out past the casing's rounded corners. Footprint is
        // fixed for the sprite's lifetime, so this only needs drawing once.
        const bodyW = building.footprint.w * CELL_SIZE - BODY_PADDING * 2;
        const bodyH = building.footprint.h * CELL_SIZE - BODY_PADDING * 2;
        this._fillMask = new Graphics().roundRect(-bodyW / 2, -bodyH / 2, bodyW, bodyH, 6).fill(0xffffff);
        this._fillMask.eventMode = 'none';
        this._fillMask.renderable = false;
        this.addChild(this._fillMask);
        this._usageFill.mask = this._fillMask;

        this._nodeMarkers = new Map();
        const { w, h } = building.footprint;
        for (const node of building.nodes) {
            const marker = new Graphics();
            marker.eventMode = 'static';
            marker.cursor = 'pointer';
            marker.connectionPointId = node.id;
            // A single center node's clickable/droppable area is the whole
            // footprint; a multi-node building (transformer) keeps small
            // per-side hit circles so its two sides stay distinguishable.
            marker.hitArea =
                node.edge === 'center'
                    ? new Rectangle((-w * CELL_SIZE) / 2, (-h * CELL_SIZE) / 2, w * CELL_SIZE, h * CELL_SIZE)
                    : new Circle(0, 0, NODE_HIT_RADIUS);
            // Stays hit-testable always — alpha is what hides it, so
            // hovering the hit zone itself is what reveals this one node.
            marker.alpha = 0;
            marker.on('pointerover', () => {
                marker.alpha = 1;
            });
            marker.on('pointerout', () => {
                marker.alpha = 0;
            });
            marker.on('pointerdown', (event) => {
                event.stopPropagation();
                if (event.ctrlKey) {
                    // Only player-built infrastructure can be relocated —
                    // consumer buildings (houses etc.) represent the town
                    // and aren't the player's to move.
                    if (this._building.type !== 'consumer') this.emit('movedown');
                    return;
                }
                if (node.connections.length < node.capacity) {
                    this.emit('nodedown', node.id);
                }
            });
            this.addChild(marker);
            this._nodeMarkers.set(node.id, marker);
        }

        this.on('pointertap', (event) => {
            event.stopPropagation();
            this.emit('tap');
        });

        // Ctrl+click on the body itself (not covered by a node marker's hit
        // area — mainly the transformer, whose two small hit circles don't
        // cover the whole footprint) also starts a move.
        this.on('pointerdown', (event) => {
            if (!event.ctrlKey || this._building.type === 'consumer') return;
            event.stopPropagation();
            this.emit('movedown');
        });
    }

    update(building, { isSelected, isPowered, load = 0, capacity = 0, timeOfDay = 12 }) {
        this._building = building;
        const center = footprintCenter(building.cellX, building.cellY, building.footprint);
        this.position.set(center.x, center.y);
        this._paintBody(isSelected);
        this._paintWindows(isPowered, timeOfDay);
        this._paintUsageFill(load, capacity);
        for (const node of building.nodes) {
            this._paintNodeMarker(node);
        }
    }

    highlightNode(nodeId, tint) {
        const marker = this._nodeMarkers.get(nodeId);
        if (!marker) return false;
        marker.tint = tint;
        return true;
    }

    _paintBody(isSelected) {
        const building = this._building;
        this._body.clear();
        const color = BODY_COLORS[building.subtype] || 0xaaaaaa;
        const w = building.footprint.w * CELL_SIZE - BODY_PADDING * 2;
        const h = building.footprint.h * CELL_SIZE - BODY_PADDING * 2;
        this._body
            .roundRect(-w / 2, -h / 2, w, h, 6)
            .fill(color)
            .stroke({ width: isSelected ? 3 : 1.5, color: isSelected ? 0xffe066 : 0x111318 });
    }

    // A transformer's own throughput is the real-world bottleneck (its kVA
    // rating), not how many wires are plugged in — shown as a bottom-up fill
    // gauge inside the casing rather than recoloring the whole box.
    _paintUsageFill(load, capacity) {
        const building = this._building;
        this._usageFill.clear();
        if (building.type !== 'transformer') return;

        const w = building.footprint.w * CELL_SIZE - BODY_PADDING * 2;
        const h = building.footprint.h * CELL_SIZE - BODY_PADDING * 2;
        const fraction = capacity > 0 ? Math.min(load / capacity, 1) : 0;
        const fillHeight = h * fraction;
        if (fillHeight <= 0) return;

        const color = getLoadColor(load, capacity, {
            baseColor: USAGE_FILL_BASE_COLOR,
            warnStart: USAGE_FILL_WARN_START,
        });
        this._usageFill.rect(-w / 2, h / 2 - fillHeight, w, fillHeight).fill(color);
    }

    // Windows aren't just on/off — how bright they are tracks how much
    // power this building is actually drawing right now (from its demand
    // curve), so a house's evening peak visibly glows brighter than its
    // 3am trough even though it's powered the whole time either way.
    _paintWindows(isPowered, timeOfDay) {
        const building = this._building;
        this._windows.clear();
        this._glow.clear();
        if (building.type !== 'consumer') return;

        const size = CELL_SIZE * WINDOW_SIZE_RATIO;
        const positions = windowPositions(building.footprint);

        let color = WINDOW_UNLIT_COLOR;
        let glowAlpha = 0;
        if (isPowered) {
            const multiplier = getDemandMultiplier(building.subtype, timeOfDay);
            const clamped = Math.min(
                Math.max(multiplier, WINDOW_BRIGHTNESS_MIN_MULTIPLIER),
                WINDOW_BRIGHTNESS_MAX_MULTIPLIER
            );
            const t =
                (clamped - WINDOW_BRIGHTNESS_MIN_MULTIPLIER) /
                (WINDOW_BRIGHTNESS_MAX_MULTIPLIER - WINDOW_BRIGHTNESS_MIN_MULTIPLIER);
            color = lerpColor(WINDOW_DIM_LIT_COLOR, WINDOW_BRIGHT_LIT_COLOR, t);
            glowAlpha = 0.2 + t * 0.5;
        }

        for (const { x, y } of positions) {
            this._windows.roundRect(x - size / 2, y - size / 2, size, size, 1).fill(color);
        }

        if (isPowered) {
            const glowSize = size * 2.4;
            for (const { x, y } of positions) {
                this._glow
                    .roundRect(x - glowSize / 2, y - glowSize / 2, glowSize, glowSize, 2)
                    .fill({ color: WINDOW_BRIGHT_LIT_COLOR, alpha: glowAlpha });
            }
        }
    }

    _paintNodeMarker(node) {
        const marker = this._nodeMarkers.get(node.id);
        marker.clear();
        marker
            .circle(0, 0, NODE_RADIUS)
            .fill(NODE_COLORS[node.tier])
            .stroke({ width: 1.5, color: 0x111318 });
        if (node.connections.length > 0) {
            marker.circle(0, 0, NODE_RADIUS * 0.4).fill(0x111318);
        }
        const offset = getNodeOffset(node, this._building);
        marker.position.set(offset.x, offset.y);
    }
}
