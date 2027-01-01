import { Line } from '@react-three/drei';
import { gameState } from '../state.js';
import { useInteractionState } from '../interactionState.js';
import { getConnectionPointWorldPosition } from '../entities/connectionPoints.js';

export function DragPreviewLine() {
    const interaction = useInteractionState();
    const { dragConnectSourceId, dragConnectPreviewPoint } = interaction;
    if (!dragConnectSourceId || !dragConnectPreviewPoint) return null;

    const from = getConnectionPointWorldPosition(gameState, dragConnectSourceId);
    if (!from) return null;

    return (
        <Line
            points={[
                [from.x, 0.1, from.y],
                [dragConnectPreviewPoint.x, 0.1, dragConnectPreviewPoint.z],
            ]}
            color="#ffe066"
            lineWidth={3}
            transparent
            opacity={0.85}
        />
    );
}
