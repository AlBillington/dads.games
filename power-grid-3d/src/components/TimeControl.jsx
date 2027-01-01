import { useGameState } from '../store.js';
import { notifyStateChange } from '../store.js';

function formatTime(hour) {
    const h = Math.floor(hour) % 24;
    const m = Math.round((hour - Math.floor(hour)) * 60) % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function TimeControl() {
    const state = useGameState();

    return (
        <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: '0.85em', marginBottom: 6 }}>Time of day: {formatTime(state.timeOfDay)}</div>
            <input
                type="range"
                min="0"
                max="24"
                step="0.25"
                value={state.timeOfDay}
                style={{ width: '100%' }}
                onChange={(event) => {
                    state.timeOfDay = parseFloat(event.target.value);
                    notifyStateChange();
                }}
            />
        </div>
    );
}
