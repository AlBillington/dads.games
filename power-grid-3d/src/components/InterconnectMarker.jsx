import { gameState } from '../state.js';
import { notifyStateChange } from '../store.js';
import { useInteractionState } from '../interactionState.js';
import { ConnectionPointMarker, startInterconnectMove } from './ConnectionPointMarker.jsx';

export function InterconnectMarker({ interconnect, isSelected }) {
    const interaction = useInteractionState();
    const isMoving =
        interaction.moveTarget?.kind === 'interconnect' && interaction.moveTarget.id === interconnect.id;
    const overrideColor = isMoving ? (interaction.moveValid ? '#4caf50' : '#ff4444') : undefined;

    function handleSelect() {
        gameState.selectedEntity = { kind: 'interconnect', id: interconnect.id };
        notifyStateChange();
    }

    return (
        <ConnectionPointMarker
            point={interconnect}
            position={[interconnect.x, 0, interconnect.y]}
            isSelected={isSelected}
            onSelect={handleSelect}
            onMoveStart={() => startInterconnectMove(interconnect)}
            overrideColor={overrideColor}
        />
    );
}
