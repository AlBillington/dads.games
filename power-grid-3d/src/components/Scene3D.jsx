import { useGameState } from '../store.js';
import { computeGridState } from '../simulation/connectivity.js';
import { getLineCapacity, getTransformerCapacity } from '../simulation/load.js';
import { getDayNightFactors } from '../render/dayNight.js';
import { BuildingModel } from './BuildingModel.jsx';
import { InterconnectMarker } from './InterconnectMarker.jsx';
import { Wire } from './Wire.jsx';
import { GroundPlane } from './GroundPlane.jsx';
import { DragPreviewLine } from './DragPreviewLine.jsx';
import { MoveGhost } from './MoveGhost.jsx';
import { PlacementGhost } from './PlacementGhost.jsx';
import { Roads } from './Roads.jsx';
import { Pavement } from './Pavement.jsx';
import { Trees } from './Trees.jsx';

export function Scene3D() {
    const state = useGameState();
    const { lineLoads, buildingLoads, poweredBuildingIds } = computeGridState(state);
    const { color: sunColor, intensityFactor } = getDayNightFactors(state.timeOfDay);

    return (
        <>
            <ambientLight intensity={0.55 * intensityFactor} color={sunColor} />
            <directionalLight
                position={[30, 40, 20]}
                intensity={1.4 * intensityFactor}
                color={sunColor}
                castShadow
                shadow-mapSize-width={1024}
                shadow-mapSize-height={1024}
            />
            <GroundPlane />
            <Pavement />
            <Roads />
            <Trees />
            <MoveGhost />
            <PlacementGhost />
            <DragPreviewLine />
            {state.buildings.map((building) => (
                <BuildingModel
                    key={building.id}
                    building={building}
                    isSelected={state.selectedEntity?.kind === 'building' && state.selectedEntity.id === building.id}
                    load={building.type === 'transformer' ? buildingLoads.get(building.id) || 0 : 0}
                    capacity={building.type === 'transformer' ? getTransformerCapacity() : 0}
                    isPowered={poweredBuildingIds.has(building.id)}
                    timeOfDay={state.timeOfDay}
                />
            ))}
            {state.interconnects.map((interconnect) => (
                <InterconnectMarker
                    key={interconnect.id}
                    interconnect={interconnect}
                    isSelected={
                        state.selectedEntity?.kind === 'interconnect' && state.selectedEntity.id === interconnect.id
                    }
                />
            ))}
            {state.lines.map((line) => (
                <Wire
                    key={line.id}
                    line={line}
                    isSelected={state.selectedEntity?.kind === 'line' && state.selectedEntity.id === line.id}
                    load={lineLoads.get(line.id) || 0}
                    capacity={getLineCapacity(line)}
                />
            ))}
        </>
    );
}
