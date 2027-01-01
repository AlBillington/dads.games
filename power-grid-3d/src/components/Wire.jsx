import { useRef } from 'react';
import { Line } from '@react-three/drei';
import { gameState } from '../state.js';
import { notifyStateChange } from '../store.js';
import { getConnectionPointWorldPosition } from '../entities/connectionPoints.js';
import { removePowerLine } from '../entities/PowerLine.js';
import { getLoadColor } from '../render/loadColor.js';

// Tier still controls thickness (transmission carries more, reads thicker);
// color represents load instead, so congestion is visible independent of
// which tier a line is.
const TIER_WIDTH = {
    transmission: 4,
    distribution: 2,
};
const DOUBLE_CLICK_MS = 350;
const SELECTED_COLOR = '#ffe066';

function toHexString(hexNumber) {
    return `#${hexNumber.toString(16).padStart(6, '0')}`;
}

export function Wire({ line, isSelected, load, capacity }) {
    const lastClickTime = useRef(0);

    const from = getConnectionPointWorldPosition(gameState, line.fromNodeId);
    const to = getConnectionPointWorldPosition(gameState, line.toNodeId);
    if (!from || !to) return null;

    function handleClick(event) {
        event.stopPropagation();
        const now = performance.now();
        const isDouble = now - lastClickTime.current < DOUBLE_CLICK_MS;
        lastClickTime.current = isDouble ? 0 : now;

        if (isDouble) {
            if (gameState.selectedEntity?.kind === 'line' && gameState.selectedEntity.id === line.id) {
                gameState.selectedEntity = null;
            }
            removePowerLine(gameState, line.id);
        } else {
            gameState.selectedEntity = { kind: 'line', id: line.id };
        }
        notifyStateChange();
    }

    const color = isSelected ? SELECTED_COLOR : toHexString(getLoadColor(load, capacity));

    return (
        <group onClick={handleClick}>
            {/* Wide, invisible hit line underneath — more forgiving to click
                than the thin visible stroke. */}
            <Line
                points={[
                    [from.x, 0.02, from.y],
                    [to.x, 0.02, to.y],
                ]}
                lineWidth={14}
                transparent
                opacity={0}
            />
            <Line
                points={[
                    [from.x, 0.05, from.y],
                    [to.x, 0.05, to.y],
                ]}
                color={color}
                lineWidth={TIER_WIDTH[line.tier] || 2}
            />
        </group>
    );
}
