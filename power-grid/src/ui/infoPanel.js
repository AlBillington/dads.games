import { isPlayerEditable } from '../entities/Building.js';
import { computeGridState } from '../simulation/connectivity.js';
import { getBuildingDemand, getLineCapacity, getTransformerCapacity } from '../simulation/load.js';

const TYPE_LABELS = {
    'power-plant': 'Power Plant',
    substation: 'Transformer',
    house: 'House',
    factory: 'Factory',
    business: 'Business',
};

export function initInfoPanel(panelEl, state, { onRotate }) {
    function render() {
        panelEl.innerHTML = '';
        const selected = state.selectedEntity;

        if (!selected) {
            panelEl.appendChild(paragraph('Select something to see details.'));
            return;
        }

        if (selected.kind === 'building') {
            const building = state.buildings.find((b) => b.id === selected.id);
            if (!building) return;
            panelEl.appendChild(heading(TYPE_LABELS[building.subtype] || building.type));
            if (building.type === 'consumer') {
                panelEl.appendChild(paragraph(`Demand: ${getBuildingDemand(building, state.timeOfDay).toFixed(1)} kW`));
            } else if (building.type === 'transformer') {
                const { buildingLoads } = computeGridState(state);
                const load = buildingLoads.get(building.id) || 0;
                panelEl.appendChild(paragraph(`Load: ${load.toFixed(1)} / ${getTransformerCapacity()} kW`));
            } else if (building.type === 'plant') {
                // All plants share one ground/bus in this model, so these
                // are grid-wide totals rather than just this plant's share.
                const { totalDemand, totalLoss, totalGeneration } = computeGridState(state);
                panelEl.appendChild(paragraph(`Load provided: ${totalDemand.toFixed(1)} kW`));
                panelEl.appendChild(paragraph(`Losses: ${totalLoss.toFixed(1)} kW`));
                panelEl.appendChild(paragraph(`Total generation: ${totalGeneration.toFixed(1)} kW`));
            }
            if (isPlayerEditable(building)) {
                panelEl.appendChild(button('Rotate (R)', onRotate));
            }
        } else if (selected.kind === 'interconnect') {
            panelEl.appendChild(heading('Interconnect'));
        } else if (selected.kind === 'line') {
            const line = state.lines.find((l) => l.id === selected.id);
            if (!line) return;
            panelEl.appendChild(heading('Power Line'));
            panelEl.appendChild(paragraph(`Tier: ${line.tier}`));
            const { lineLoads, lineLosses } = computeGridState(state);
            const load = lineLoads.get(line.id) || 0;
            const loss = lineLosses.get(line.id) || 0;
            const capacity = getLineCapacity(line);
            panelEl.appendChild(paragraph(`Load: ${load.toFixed(1)} / ${capacity} kW`));
            panelEl.appendChild(paragraph(`Loss: ${loss.toFixed(2)} kW`));
        }
    }

    function heading(text) {
        const h = document.createElement('h2');
        h.textContent = text;
        h.style.fontSize = '1.05em';
        h.style.margin = '0 0 12px 0';
        return h;
    }

    function paragraph(text) {
        const p = document.createElement('p');
        p.textContent = text;
        p.style.opacity = '0.6';
        p.style.fontSize = '0.9em';
        return p;
    }

    function button(label, onClick) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tool-button';
        btn.textContent = label;
        btn.addEventListener('click', onClick);
        return btn;
    }

    render();
    return { render };
}
