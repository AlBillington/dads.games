import { BLOCKS, blockCenter } from '../world/blocks.js';
import { getBlockPlan } from '../world/townGenerator.js';

// A paved plaza under each city block — sits just above the grass ground
// plane (see GroundPlane.jsx) so buildings and trees within a block read as
// standing on a paved lot instead of loose grass, matching the reference
// city-kit look. Park blocks are skipped entirely — bare grass instead.
export function Pavement() {
    const plazas = [];
    for (const block of BLOCKS) {
        const plan = getBlockPlan(block);
        if (!plan || plan.kind === 'park') continue;
        const { x, z } = blockCenter(block);
        plazas.push(
            <mesh
                key={`${block.rowIndex}-${block.colIndex}`}
                position={[x, 0.015, z]}
                rotation={[-Math.PI / 2, 0, 0]}
                receiveShadow
            >
                <planeGeometry args={[block.w, block.h]} />
                <meshStandardMaterial color="#6b6f76" />
            </mesh>
        );
    }
    return <>{plazas}</>;
}
