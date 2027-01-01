import { useInteractionState } from '../interactionState.js';
import { footprintCenter } from '../world/grid.js';

// Translucent green/red footprint outline shown under the cursor while a
// placement tool (Place Power Plant / Place Transformer) is active — the
// hover-preview equivalent of MoveGhost, shown before the player has even
// clicked. Same y=0.03 + depthTest:false treatment so it clears the road
// and pavement meshes instead of rendering underneath them.
export function PlacementGhost() {
    const interaction = useInteractionState();
    const preview = interaction.placementPreview;
    if (!preview) return null;

    const center = footprintCenter(preview.cellX, preview.cellY, preview.footprint);
    const color = preview.valid ? '#4caf50' : '#ff4444';

    return (
        <mesh position={[center.x, 0.03, center.y]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={997}>
            <planeGeometry args={[preview.footprint.w, preview.footprint.h]} />
            <meshBasicMaterial color={color} transparent opacity={0.45} depthTest={false} />
        </mesh>
    );
}
