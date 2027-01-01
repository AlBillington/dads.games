import { gameState } from '../state.js';
import { notifyStateChange } from '../store.js';
import { useGameState } from '../store.js';
import { isPlayerEditable } from '../entities/Building.js';
import { computeGridState } from '../simulation/connectivity.js';
import { getBuildingDemand, getLineCapacity, getTransformerCapacity } from '../simulation/load.js';
import { rotateSelected } from '../interactions.js';

const TYPE_LABELS = {
    'power-plant': 'Power Plant',
    substation: 'Transformer',
    house: 'House',
    factory: 'Factory',
    business: 'Business',
};

export function InfoPanel() {
    const state = useGameState();
    const selected = state.selectedEntity;

    if (!selected) {
        return <p>Select something to see details.</p>;
    }

    if (selected.kind === 'building') {
        const building = state.buildings.find((b) => b.id === selected.id);
        if (!building) return null;

        let details = null;
        if (building.type === 'consumer') {
            details = <p>Demand: {getBuildingDemand(building, state.timeOfDay).toFixed(1)} kW</p>;
        } else if (building.type === 'transformer') {
            const { buildingLoads } = computeGridState(state);
            const load = buildingLoads.get(building.id) || 0;
            details = (
                <p>
                    Load: {load.toFixed(1)} / {getTransformerCapacity()} kW
                </p>
            );
        } else if (building.type === 'plant') {
            // All plants share one ground/bus in this model, so these are
            // grid-wide totals rather than just this plant's share.
            const { totalDemand, totalLoss, totalGeneration } = computeGridState(state);
            details = (
                <>
                    <p>Load provided: {totalDemand.toFixed(1)} kW</p>
                    <p>Losses: {totalLoss.toFixed(1)} kW</p>
                    <p>Total generation: {totalGeneration.toFixed(1)} kW</p>
                </>
            );
        }

        return (
            <>
                <h2>{TYPE_LABELS[building.subtype] || building.type}</h2>
                {details}
                {isPlayerEditable(building) && (
                    <button
                        type="button"
                        className="tool-button"
                        onClick={() => rotateSelected(gameState, notifyStateChange)}
                    >
                        Rotate (R)
                    </button>
                )}
            </>
        );
    }

    if (selected.kind === 'interconnect') {
        return <h2>Interconnect</h2>;
    }

    if (selected.kind === 'line') {
        const line = state.lines.find((l) => l.id === selected.id);
        if (!line) return null;
        const { lineLoads, lineLosses } = computeGridState(state);
        const load = lineLoads.get(line.id) || 0;
        const loss = lineLosses.get(line.id) || 0;
        const capacity = getLineCapacity(line);
        return (
            <>
                <h2>Power Line</h2>
                <p>Tier: {line.tier}</p>
                <p>
                    Load: {load.toFixed(1)} / {capacity} kW
                </p>
                <p>Loss: {loss.toFixed(2)} kW</p>
            </>
        );
    }

    return null;
}
