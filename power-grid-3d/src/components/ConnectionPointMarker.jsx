import { useRef, useState } from 'react';
import { BackSide } from 'three';
import { gameState } from '../state.js';
import { notifyStateChange } from '../store.js';
import {
    interactionState,
    useInteractionState,
    beginConnectDrag,
    beginMove,
    endConnectDrag,
} from '../interactionState.js';
import { findConnectionPoint } from '../entities/connectionPoints.js';
import { canConnect } from '../entities/connectionRules.js';
import { createPowerLine } from '../entities/PowerLine.js';

const TIER_COLORS = {
    transmission: '#ffa500',
    distribution: '#4a90e2',
};
const UNSET_COLOR = '#888888';
const REJECT_COLOR = '#ff4444';
const RADIUS = 0.16;
const HIT_RADIUS = 0.24; // bigger than the visible dot, forgiving to click/drop on

// Shared visual + interaction behavior for a building node or a free-standing
// interconnect — both are "connection points" for wiring purposes (see
// entities/connectionPoints.js). onMoveStart is only passed for entities the
// player is allowed to relocate (plant/transformer bodies, interconnects) —
// consumer buildings don't get one, so ctrl+click on their node is a no-op,
// matching the 2D version.
export function ConnectionPointMarker({
    point,
    position,
    isSelected = false,
    isVisible = true,
    onSelect,
    onMoveStart,
    overrideColor,
}) {
    const meshRef = useRef();
    const [rejectFlash, setRejectFlash] = useState(false);
    const interaction = useInteractionState();
    // Reveal regardless of hover once a wiring drag is underway (so the
    // player can actually see where a drop would land) or while selected —
    // otherwise dots stay hidden until the cursor is on their building,
    // matching the 2D version's "hover reveals the node" behavior.
    const shown = isVisible || isSelected || interaction.dragConnectSourceId != null;

    function handlePointerDown(event) {
        event.stopPropagation();
        if (event.ctrlKey) {
            if (onMoveStart) onMoveStart();
            return;
        }
        if (point.connections.length < point.capacity) {
            beginConnectDrag(point.id);
        }
    }

    function handlePointerUp(event) {
        const sourceId = interactionState.dragConnectSourceId;
        if (!sourceId) return;
        event.stopPropagation();
        endConnectDrag();
        if (sourceId === point.id) return;

        const pointA = findConnectionPoint(gameState, sourceId);
        const pointB = findConnectionPoint(gameState, point.id);
        const result = canConnect(pointA, pointB);
        if (result.ok) {
            createPowerLine(gameState, result.tier, pointA, pointB);
            notifyStateChange();
        } else {
            setRejectFlash(true);
            setTimeout(() => setRejectFlash(false), 250);
        }
    }

    function handleClick(event) {
        event.stopPropagation();
        onSelect?.();
    }

    const color =
        overrideColor || (rejectFlash ? REJECT_COLOR : point.tier ? TIER_COLORS[point.tier] : UNSET_COLOR);

    return (
        <group position={position}>
            {/* Invisible, larger — owns all pointer handling so the hit area
                is more forgiving than the visible dot underneath it. */}
            <mesh
                ref={meshRef}
                onPointerDown={handlePointerDown}
                onPointerUp={handlePointerUp}
                onClick={handleClick}
                visible={false}
            >
                <sphereGeometry args={[HIT_RADIUS, 8, 8]} />
                <meshBasicMaterial />
            </mesh>
            {/* renderOrder + depthTest:false so the marker always draws on
                top instead of getting buried inside the building's own
                geometry — a "center" node sits at the building's own
                footprint center, which is inside its solid walls/roof from
                every camera angle otherwise. */}
            {/* Dark outline (inverted-hull technique: slightly bigger,
                back-face-only, drawn first) so the dot stays readable
                against whatever happens to be behind it — a plain colored
                dot could blend into similarly-toned parts of a building. */}
            <mesh renderOrder={998} visible={shown} scale={1.35}>
                <sphereGeometry args={[RADIUS, 12, 12]} />
                <meshBasicMaterial color="#111318" side={BackSide} depthTest={false} />
            </mesh>
            <mesh renderOrder={999} visible={shown}>
                <sphereGeometry args={[RADIUS, 12, 12]} />
                <meshStandardMaterial
                    color={color}
                    emissive={isSelected ? '#ffe066' : '#000000'}
                    emissiveIntensity={isSelected ? 0.6 : 0}
                    depthTest={false}
                />
            </mesh>
        </group>
    );
}

// Used by beginMove callers that need the pre-move snapshot without pulling
// beginMove's signature into every caller site.
export function startBuildingMove(building) {
    beginMove('building', building.id, { cellX: building.cellX, cellY: building.cellY });
}

export function startInterconnectMove(interconnect) {
    beginMove('interconnect', interconnect.id, { x: interconnect.x, y: interconnect.y });
}
