import { Application, Container, Graphics } from 'pixi.js';
import { Viewport } from 'pixi-viewport';
import {
    CELL_SIZE,
    GRID_BOUNDS,
    footprintCenter,
    footprintAnchorFromCell,
    worldToCell,
    isFootprintFree,
    isFootprintWithinBounds,
    isPointInsideAnyBuilding,
    isPointWithinBounds,
    snapToGridCorner,
} from '../world/grid.js';
import { BuildingSprite } from './BuildingSprite.js';
import { LineSprite } from './LineGraphics.js';
import { InterconnectSprite } from './InterconnectSprite.js';
import { GridLayer } from './GridLayer.js';
import { getConnectionPointWorldPosition } from '../entities/connectionPoints.js';
import { computeGridState } from '../simulation/connectivity.js';
import { getLineCapacity, getTransformerCapacity } from '../simulation/load.js';

export class Scene {
    constructor() {
        this.app = null;
        this.viewport = null;
        this.buildingLayer = null;
        this.lineLayer = null;
        this.interconnectLayer = null;
        this.gridLayer = null;
        this.dragPreview = null;
        this.placementPreview = null;
        this.buildingSprites = new Map();
        this.lineSprites = new Map();
        this.interconnectSprites = new Map();

        this._state = null;
        this._dragSourceId = null;
        this._moveTarget = null; // { kind: 'interconnect' | 'building', id }
        this._moveOriginal = null; // snapshot to revert to if released somewhere invalid
        this._moveValid = false;

        // Wired up by the interaction controller.
        this.onBuildingClick = null;
        this.onLineClick = null;
        this.onLineDoubleClick = null;
        this.onInterconnectClick = null;
        this.onEmptyCellClick = null;
        this.onEmptyCellDoubleClick = null;
        this.onDragEnd = null;
        this.onInterconnectMoved = null;
        this.onBuildingMoved = null;
        this.onHoverMove = null;
    }

    async init(containerEl) {
        this.app = new Application();
        await this.app.init({
            resizeTo: containerEl,
            backgroundColor: 0x2b3038,
            antialias: true,
        });
        containerEl.appendChild(this.app.canvas);

        this.viewport = new Viewport({
            screenWidth: containerEl.clientWidth,
            screenHeight: containerEl.clientHeight,
            worldWidth: (GRID_BOUNDS.maxCellX - GRID_BOUNDS.minCellX + 1) * CELL_SIZE,
            worldHeight: (GRID_BOUNDS.maxCellY - GRID_BOUNDS.minCellY + 1) * CELL_SIZE,
            events: this.app.renderer.events,
        });
        this.app.stage.addChild(this.viewport);
        // No click-drag panning — it fights with drag-to-connect on nodes.
        // Wheel/pinch zoom only for now.
        this.viewport.wheel().pinch().decelerate();
        this.viewport.clampZoom({ minScale: 0.4, maxScale: 4 });
        this.viewport.moveCenter(0, 0);

        this.gridLayer = new GridLayer(GRID_BOUNDS);
        this.gridLayer.on('celltap', (cellX, cellY) => this.onEmptyCellClick?.(cellX, cellY));
        this.gridLayer.on('celldoubletap', (x, y) => this.onEmptyCellDoubleClick?.(x, y));
        this.viewport.addChild(this.gridLayer);

        this.placementPreview = new Graphics();
        this.lineLayer = new Container();
        this.interconnectLayer = new Container();
        this.buildingLayer = new Container();
        this.dragPreview = new Graphics();
        // Explicitly non-interactive: since app.stage is 'static' (needed for
        // the drag listeners below), Pixi inherits that interactive mode down
        // through every descendant that doesn't say otherwise — without this,
        // these overlay graphics (which sit on top and often end exactly at
        // the cursor) would hit-test as the target instead of whatever is
        // actually beneath them.
        this.placementPreview.eventMode = 'none';
        this.dragPreview.eventMode = 'none';
        this.viewport.addChild(this.placementPreview);
        this.viewport.addChild(this.lineLayer);
        this.viewport.addChild(this.interconnectLayer);
        this.viewport.addChild(this.buildingLayer);
        this.viewport.addChild(this.dragPreview);

        // Drag-to-connect (and node/building move) need move/up tracking
        // across the whole canvas, not just while the pointer stays over
        // the origin.
        this.app.stage.eventMode = 'static';
        this.app.stage.on('globalpointermove', (event) => this._handlePointerMove(event));
        this.app.stage.on('pointerup', (event) => this._handlePointerEnd(event));
        this.app.stage.on('pointerupoutside', (event) => this._handlePointerEnd(event));
    }

    _beginDrag(sourceId) {
        this._dragSourceId = sourceId;
        this._highlight(sourceId, 0xffe066);
    }

    _beginMove(kind, id) {
        this._moveTarget = { kind, id };
        this._moveValid = true;
        if (kind === 'interconnect') {
            const interconnect = this._state.interconnects.find((ic) => ic.id === id);
            this._moveOriginal = interconnect ? { x: interconnect.x, y: interconnect.y } : null;
        } else {
            const building = this._state.buildings.find((b) => b.id === id);
            this._moveOriginal = building ? { cellX: building.cellX, cellY: building.cellY } : null;
        }
    }

    _handlePointerMove(event) {
        if (this._moveTarget) {
            this._handleMoveDrag(event);
        } else if (this._dragSourceId) {
            this._handleConnectDrag(event);
        } else {
            const local = event.getLocalPosition(this.viewport);
            this.onHoverMove?.(local.x, local.y);
        }
    }

    _handleConnectDrag(event) {
        if (!this._state) return;
        const sourcePos = getConnectionPointWorldPosition(this._state, this._dragSourceId);
        if (!sourcePos) return;
        const local = event.getLocalPosition(this.viewport);
        this.dragPreview.clear();
        this.dragPreview
            .moveTo(sourcePos.x, sourcePos.y)
            .lineTo(local.x, local.y)
            .stroke({ width: 3, color: 0xffe066, alpha: 0.85 });
    }

    _handleMoveDrag(event) {
        if (!this._state || !this._moveTarget) return;
        const local = event.getLocalPosition(this.viewport);
        if (this._moveTarget.kind === 'interconnect') {
            this._dragInterconnect(local);
        } else {
            this._dragBuilding(local);
        }
    }

    _dragInterconnect(local) {
        const interconnect = this._state.interconnects.find((ic) => ic.id === this._moveTarget.id);
        if (!interconnect) return;

        // Snap live while dragging, not just on release, so the ghost tracks
        // the grid corner it'll actually land on.
        const { x, y } = snapToGridCorner(local.x, local.y);
        interconnect.x = x;
        interconnect.y = y;

        this._moveValid = isPointWithinBounds(x, y) && !isPointInsideAnyBuilding(this._state, x, y);

        const sprite = this.interconnectSprites.get(interconnect.id);
        sprite?.setPosition(x, y);
        sprite?.setHighlight(this._moveValid ? 0x4caf50 : 0xff4444);
        this._syncLinesTouching(interconnect.id);
    }

    _dragBuilding(local) {
        const building = this._state.buildings.find((b) => b.id === this._moveTarget.id);
        if (!building) return;

        const { cellX, cellY } = worldToCell(local.x, local.y);
        const anchor = footprintAnchorFromCell(cellX, cellY, building.footprint);
        building.cellX = anchor.cellX;
        building.cellY = anchor.cellY;

        this._moveValid =
            isFootprintWithinBounds(anchor.cellX, anchor.cellY, building.footprint) &&
            isFootprintFree(this._state, anchor.cellX, anchor.cellY, building.footprint, building.id);
        this.setPlacementPreview(anchor.cellX, anchor.cellY, building.footprint, this._moveValid);

        const sprite = this.buildingSprites.get(building.id);
        if (sprite) {
            const center = footprintCenter(anchor.cellX, anchor.cellY, building.footprint);
            sprite.position.set(center.x, center.y);
        }
        for (const node of building.nodes) {
            this._syncLinesTouching(node.id);
        }
    }

    _syncLinesTouching(connectionPointId) {
        // Only position changes during a move-drag, but update() needs the
        // load/capacity pair regardless, so just recompute (cheap at this
        // scale) rather than caching stale values from the last full render.
        const { lineLoads } = computeGridState(this._state);
        for (const line of this._state.lines) {
            if (line.fromNodeId !== connectionPointId && line.toNodeId !== connectionPointId) continue;
            const sprite = this.lineSprites.get(line.id);
            if (!sprite) continue;
            const isSelected =
                this._state.selectedEntity?.kind === 'line' && this._state.selectedEntity.id === line.id;
            sprite.update(line, this._state, isSelected, lineLoads.get(line.id) || 0, getLineCapacity(line));
        }
    }

    _handlePointerEnd(event) {
        if (this._moveTarget) {
            this._finishMove();
            return;
        }
        if (!this._dragSourceId) return;

        const sourceId = this._dragSourceId;
        this._dragSourceId = null;
        this._highlight(sourceId, 0xffffff);
        this.dragPreview.clear();

        const hit = event.target;
        const targetId = hit?.connectionPointId || null;
        if (targetId && targetId !== sourceId) {
            this.onDragEnd?.(sourceId, targetId);
        }
    }

    _finishMove() {
        const target = this._moveTarget;
        this._moveTarget = null;
        this.clearPlacementPreview();

        if (target.kind === 'interconnect') {
            this._highlight(target.id, 0xffffff);
            const interconnect = this._state.interconnects.find((ic) => ic.id === target.id);
            if (interconnect && !this._moveValid && this._moveOriginal) {
                interconnect.x = this._moveOriginal.x;
                interconnect.y = this._moveOriginal.y;
            }
            this.onInterconnectMoved?.();
        } else {
            const building = this._state.buildings.find((b) => b.id === target.id);
            if (building && !this._moveValid && this._moveOriginal) {
                building.cellX = this._moveOriginal.cellX;
                building.cellY = this._moveOriginal.cellY;
            }
            this.onBuildingMoved?.();
        }

        this._moveOriginal = null;
    }

    // Finds whichever sprite owns this connection point id and delegates the
    // actual visual change to it, instead of reaching into a sprite's
    // internals from here.
    _highlight(connectionPointId, tint) {
        for (const sprite of this.buildingSprites.values()) {
            if (sprite.highlightNode(connectionPointId, tint)) return;
        }
        this.interconnectSprites.get(connectionPointId)?.setHighlight(tint);
    }

    setPlacementPreview(cellX, cellY, footprint, isValid) {
        this.placementPreview.clear();
        const left = cellX * CELL_SIZE;
        const top = cellY * CELL_SIZE;
        const w = footprint.w * CELL_SIZE;
        const h = footprint.h * CELL_SIZE;
        const color = isValid ? 0x4caf50 : 0xff4444;
        this.placementPreview.rect(left, top, w, h).fill({ color, alpha: 0.35 });
    }

    clearPlacementPreview() {
        this.placementPreview.clear();
    }

    render(state) {
        this._state = state;
        // Redrawn fresh on the next hover move if still relevant (e.g. after
        // a tool switch with no mouse movement yet, it just stays cleared).
        this.placementPreview.clear();
        this.gridLayer.setTimeOfDay(state.timeOfDay);
        const gridState = computeGridState(state);
        this._syncBuildings(state, gridState.poweredBuildingIds, gridState.buildingLoads);
        this._syncInterconnects(state);
        this._syncLines(state, gridState.lineLoads);
    }

    _syncBuildings(state, poweredBuildingIds, buildingLoads) {
        const seen = new Set();

        for (const building of state.buildings) {
            seen.add(building.id);
            let sprite = this.buildingSprites.get(building.id);

            if (!sprite) {
                sprite = new BuildingSprite(building);
                sprite.on('nodedown', (nodeId) => this._beginDrag(nodeId));
                sprite.on('movedown', () => this._beginMove('building', building.id));
                sprite.on('tap', () => this.onBuildingClick?.(building.id));
                this.buildingLayer.addChild(sprite);
                this.buildingSprites.set(building.id, sprite);
            }

            const isSelected =
                state.selectedEntity?.kind === 'building' && state.selectedEntity.id === building.id;
            sprite.update(building, {
                isSelected,
                isPowered: poweredBuildingIds.has(building.id),
                load: buildingLoads.get(building.id) || 0,
                capacity: building.type === 'transformer' ? getTransformerCapacity() : 0,
                timeOfDay: state.timeOfDay,
            });
        }

        for (const [id, sprite] of this.buildingSprites) {
            if (!seen.has(id)) {
                sprite.destroy({ children: true });
                this.buildingSprites.delete(id);
            }
        }
    }

    _syncInterconnects(state) {
        const seen = new Set();

        for (const interconnect of state.interconnects) {
            seen.add(interconnect.id);
            let sprite = this.interconnectSprites.get(interconnect.id);

            if (!sprite) {
                sprite = new InterconnectSprite(interconnect);
                sprite.on('dragdown', () => this._beginDrag(interconnect.id));
                sprite.on('movedown', () => this._beginMove('interconnect', interconnect.id));
                sprite.on('tap', () => this.onInterconnectClick?.(interconnect.id));
                this.interconnectLayer.addChild(sprite);
                this.interconnectSprites.set(interconnect.id, sprite);
            }

            const isSelected =
                state.selectedEntity?.kind === 'interconnect' && state.selectedEntity.id === interconnect.id;
            sprite.update(interconnect, { isSelected });
        }

        for (const [id, sprite] of this.interconnectSprites) {
            if (!seen.has(id)) {
                sprite.destroy();
                this.interconnectSprites.delete(id);
            }
        }
    }

    _syncLines(state, lineLoads) {
        const seen = new Set();

        for (const line of state.lines) {
            seen.add(line.id);
            let sprite = this.lineSprites.get(line.id);

            if (!sprite) {
                sprite = new LineSprite();
                sprite.on('tap', () => this.onLineClick?.(line.id));
                sprite.on('doubletap', () => this.onLineDoubleClick?.(line.id));
                this.lineLayer.addChild(sprite);
                this.lineSprites.set(line.id, sprite);
            }

            const isSelected =
                state.selectedEntity?.kind === 'line' && state.selectedEntity.id === line.id;
            sprite.update(line, state, isSelected, lineLoads.get(line.id) || 0, getLineCapacity(line));
        }

        for (const [id, sprite] of this.lineSprites) {
            if (!seen.has(id)) {
                sprite.destroy();
                this.lineSprites.delete(id);
            }
        }
    }

    flashConnectionPointReject(id) {
        this._highlight(id, 0xff4444);
        setTimeout(() => this._highlight(id, 0xffffff), 250);
    }
}
