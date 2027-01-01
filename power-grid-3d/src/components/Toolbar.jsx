import { gameState } from '../state.js';
import { notifyStateChange } from '../store.js';
import { useGameState } from '../store.js';
import { deleteSelected } from '../interactions.js';

const TOOLS = [
    { id: 'select', label: 'Select / Delete' },
    { id: 'place-plant', label: 'Place Power Plant' },
    { id: 'place-transformer', label: 'Place Transformer' },
];

export function Toolbar() {
    const state = useGameState();

    function selectTool(toolId) {
        state.selectedTool = toolId;
        state.selectedEntity = null;
        notifyStateChange();
    }

    return (
        <>
            {TOOLS.map((tool) => (
                <button
                    key={tool.id}
                    type="button"
                    className={`tool-button${state.selectedTool === tool.id ? ' active' : ''}`}
                    onClick={() => selectTool(tool.id)}
                >
                    {tool.label}
                </button>
            ))}
            <button
                type="button"
                className="tool-button"
                style={{ marginTop: 16 }}
                onClick={() => deleteSelected(gameState, notifyStateChange)}
            >
                Delete Selected (Del)
            </button>
        </>
    );
}
