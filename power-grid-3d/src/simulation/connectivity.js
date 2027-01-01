import { getBuildingDemand } from './load.js';
import { getConnectionPointWorldPosition } from '../entities/connectionPoints.js';

const MAX_ITERATIONS = 1000;
const CONVERGENCE_EPSILON = 1e-4;
// Guards against a degenerate zero-length edge. In the 2D version this was
// 1 pixel (negligible against CELL_SIZE=26); here CELL_SIZE=1, so it's
// scaled down to stay negligible against a real edge instead of imposing an
// artificial minimum distance of a whole cell.
const MIN_LENGTH = 0.01;

// Transmission runs at much higher voltage than distribution, so for the
// same power delivered its current — and therefore its I²R loss — is
// dramatically lower over the same distance. That's the entire reason
// long-haul transmission is viable in real grids. We don't model volts/amps
// separately (current and delivered kW are the same number here), so the
// way to reproduce that observable effect is to give transmission a much
// lower relative resistance-per-length than distribution. A transformer's
// internal hop is engineered to be efficient too, so it's treated the same
// as transmission. These feed BOTH the solve (so current-dividers correctly
// favor the lower-impedance path, same as real current dividers) and the
// loss formula (so loss reflects that same difference).
const TIER_RESISTIVITY = {
    transmission: 1,
    distribution: 20,
};
const INTERNAL_EDGE_RESISTIVITY = TIER_RESISTIVITY.transmission;

// Scales relative-resistivity units down into a resistance value that keeps
// *losses* in a sane range (a few percent of throughput for a typical run,
// not multiples of it) — using distance directly as R made I²R losses come
// out many times larger than the power being delivered. The 2D version
// calibrated this against CELL_SIZE=26 (pixel) distances; this world uses
// CELL_SIZE=1, so the same per-cell loss behavior needs the constant scaled
// up by that same 26x to match — it's cell-count distance that was tuned,
// not the raw unit magnitude.
const RESISTANCE_SCALE = 0.000039; // 0.0000015 * 26, rescaled for CELL_SIZE=1

function edgeLength(state, a, b) {
    const posA = getConnectionPointWorldPosition(state, a);
    const posB = getConnectionPointWorldPosition(state, b);
    if (!posA || !posB) return MIN_LENGTH;
    return Math.max(Math.hypot(posB.x - posA.x, posB.y - posA.y), MIN_LENGTH);
}

// Models the wire graph as a DC resistor network — resistance proportional
// to each edge's physical length and tier (R = L × resistivity, same idea as
// real R = ρL/A: a longer run has more resistance, and material/voltage
// class changes the ρ) — and solves it with Gauss-Seidel iteration:
//   - every plant node is tied together as a shared ground (0 "volts")
//   - every powered consumer node injects current equal to its demand
//   - Kirchhoff's current law at every other node: current in = current out
// Current-divider ratios (ΔV × conductance per edge) already make load
// split correctly across any number of parallel paths of any length or
// tier. On top of that, "load" as displayed/checked against capacity is the
// power that must flow in from a line's upstream (plant-facing) side —
// which is more than what arrives at the downstream end, because a longer/
// more resistive run has to carry its own I²R loss (plus everything lost
// further downstream) in addition to what's actually delivered. That's
// computed by walking nodes from highest voltage (consumers, effectively
// "furthest from the plant" in this model) down to the plant, accumulating
// each node's required outflow and splitting it across its downstream edges
// in proportion to how much current each already carries.
export function computeGridState(state) {
    // nodeId -> [{ to, lineId, length, resistivity }] (lineId null = internal transformer edge)
    const adjacency = new Map();
    const addEdge = (a, b, lineId, length, resistivity) => {
        if (!adjacency.has(a)) adjacency.set(a, []);
        adjacency.get(a).push({ to: b, lineId, length, resistivity });
    };
    for (const line of state.lines) {
        const length = edgeLength(state, line.fromNodeId, line.toNodeId);
        const resistivity = TIER_RESISTIVITY[line.tier] ?? TIER_RESISTIVITY.distribution;
        addEdge(line.fromNodeId, line.toNodeId, line.id, length, resistivity);
        addEdge(line.toNodeId, line.fromNodeId, line.id, length, resistivity);
    }
    for (const building of state.buildings) {
        if (building.type !== 'transformer') continue;
        const nodeIds = building.nodes.map((n) => n.id);
        for (let i = 0; i < nodeIds.length; i++) {
            for (let j = i + 1; j < nodeIds.length; j++) {
                const length = edgeLength(state, nodeIds[i], nodeIds[j]);
                addEdge(nodeIds[i], nodeIds[j], null, length, INTERNAL_EDGE_RESISTIVITY);
                addEdge(nodeIds[j], nodeIds[i], null, length, INTERNAL_EDGE_RESISTIVITY);
            }
        }
    }

    const plantNodeIds = new Set();
    for (const building of state.buildings) {
        if (building.type !== 'plant') continue;
        for (const node of building.nodes) plantNodeIds.add(node.id);
    }

    // Reachability from any plant — also restricts the solve below to only
    // the component(s) that actually contain a plant (a group of buildings
    // wired together with no path to a plant just never gets touched).
    const visited = new Set(plantNodeIds);
    const queue = [...plantNodeIds];
    let qi = 0;
    while (qi < queue.length) {
        const current = queue[qi++];
        for (const { to } of adjacency.get(current) || []) {
            if (!visited.has(to)) {
                visited.add(to);
                queue.push(to);
            }
        }
    }

    const poweredBuildingIds = new Set();
    const demandByNode = new Map();
    for (const building of state.buildings) {
        if (building.type !== 'consumer') continue;
        const demand = getBuildingDemand(building, state.timeOfDay);
        for (const node of building.nodes) {
            if (!visited.has(node.id)) continue;
            poweredBuildingIds.add(building.id);
            demandByNode.set(node.id, (demandByNode.get(node.id) || 0) + demand);
        }
    }

    const voltage = new Map();
    for (const nodeId of visited) voltage.set(nodeId, 0);

    for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
        let maxDelta = 0;
        for (const nodeId of visited) {
            if (plantNodeIds.has(nodeId)) continue; // grounded, fixed at 0
            const neighbors = adjacency.get(nodeId) || [];
            let sumG = 0;
            let sumGV = 0;
            for (const { to, length, resistivity } of neighbors) {
                if (!visited.has(to)) continue;
                const g = 1 / (length * resistivity);
                sumG += g;
                sumGV += g * voltage.get(to);
            }
            if (sumG === 0) continue;
            const injected = demandByNode.get(nodeId) || 0;
            const nextV = (sumGV + injected) / sumG;
            maxDelta = Math.max(maxDelta, Math.abs(nextV - voltage.get(nodeId)));
            voltage.set(nodeId, nextV);
        }
        if (maxDelta < CONVERGENCE_EPSILON) break;
    }

    // Raw current per edge (u -> v, positive when flowing from u to v, i.e.
    // from higher to lower voltage) — the physically real quantity that
    // I²R loss is computed from, regardless of how "load" gets displayed.
    function currentAcross(a, b, length, resistivity) {
        return (voltage.get(a) - voltage.get(b)) / (length * resistivity);
    }

    const buildingLoads = new Map(); // buildingId -> aggregate throughput (transformers), plain current
    for (const building of state.buildings) {
        if (building.type !== 'transformer') continue;
        const nodeIds = building.nodes.map((n) => n.id);
        if (!nodeIds.every((id) => visited.has(id))) continue;
        let total = 0;
        for (let i = 0; i < nodeIds.length; i++) {
            for (let j = i + 1; j < nodeIds.length; j++) {
                const length = edgeLength(state, nodeIds[i], nodeIds[j]);
                total += Math.abs(currentAcross(nodeIds[i], nodeIds[j], length, INTERNAL_EDGE_RESISTIVITY));
            }
        }
        buildingLoads.set(building.id, total);
    }

    // Walk from highest voltage down to the plant (ground), accumulating
    // each node's required outflow and pushing it — split proportionally by
    // current, plus each edge's own I²R — onto whichever edges carry
    // current away from it. By the time a node is processed, everything
    // with higher voltage that could feed into it has already contributed.
    const requiredOutflow = new Map(demandByNode);
    const orderedDesc = [...visited].sort((a, b) => voltage.get(b) - voltage.get(a));

    let totalLoss = 0;
    const lineLoads = new Map();
    const lineLosses = new Map();
    for (const line of state.lines) {
        lineLoads.set(line.id, 0);
        lineLosses.set(line.id, 0);
    }

    for (const nodeId of orderedDesc) {
        if (plantNodeIds.has(nodeId)) continue; // ground: nothing further to push
        const need = requiredOutflow.get(nodeId) || 0;
        if (need === 0) continue;

        const downstreamEdges = [];
        let totalOutCurrent = 0;
        for (const { to, lineId, length, resistivity } of adjacency.get(nodeId) || []) {
            if (!visited.has(to)) continue;
            const current = currentAcross(nodeId, to, length, resistivity);
            if (current <= 0) continue; // current flows the other way across this edge
            downstreamEdges.push({ to, lineId, length, resistivity, current });
            totalOutCurrent += current;
        }
        if (totalOutCurrent === 0) continue; // shouldn't happen for a reachable non-plant node with outflow, but guard anyway

        for (const { to, lineId, length, resistivity, current } of downstreamEdges) {
            const resistance = length * resistivity * RESISTANCE_SCALE;
            const loss = current * current * resistance;
            const share = (current / totalOutCurrent) * need;
            const loadIntoEdge = share + loss;
            totalLoss += loss;

            if (lineId) {
                lineLoads.set(lineId, loadIntoEdge);
                lineLosses.set(lineId, loss);
            }
            requiredOutflow.set(to, (requiredOutflow.get(to) || 0) + loadIntoEdge);
        }
    }

    // What the plant(s) collectively have to generate: every consumer's
    // demand, plus everything lost getting it there.
    let totalDemand = 0;
    for (const load of demandByNode.values()) totalDemand += load;
    const totalGeneration = totalDemand + totalLoss;

    return {
        poweredBuildingIds,
        lineLoads,
        lineLosses,
        buildingLoads,
        totalLoss,
        totalDemand,
        totalGeneration,
    };
}
