import { gameState } from '../state.js';
import { useInteractionState } from '../interactionState.js';
import { footprintCenter } from '../world/grid.js';

// Translucent green/red footprint outline shown under a building while it's
// being ctrl-dragged, so illegal drop spots are obvious before release.
export function MoveGhost() {
    const interaction = useInteractionState();
    const target = interaction.moveTarget;
    if (!target || target.kind !== 'building') return null;

    const building = gameState.buildings.find((b) => b.id === target.id);
    if (!building) return null;

    const center = footprintCenter(building.cellX, building.cellY, building.footprint);
    const color = interaction.moveValid ? '#4caf50' : '#ff4444';

    return (
        // y=0.03 clears both the road (0.02) and pavement (0.015) meshes;
        // depthTest:false + high renderOrder as a safety net so it's never
        // visually buried regardless of what's underneath it.
        <mesh position={[center.x, 0.03, center.y]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={997}>
            <planeGeometry args={[building.footprint.w, building.footprint.h]} />
            <meshBasicMaterial color={color} transparent opacity={0.45} depthTest={false} />
        </mesh>
    );
}
