import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { BLOCKS } from '../world/blocks.js';
import { getBlockFootprints, getBlockPlan } from '../world/townGenerator.js';

const TREE_URLS = [
    '/models/nature/tree_default.glb',
    '/models/nature/tree_oak.glb',
    '/models/nature/tree_fat.glb',
    '/models/nature/tree_detailed.glb',
    '/models/nature/plant_bush.glb',
    '/models/nature/plant_bushLarge.glb',
];

const MARGIN = 0.35; // clearance kept between a tree and a building footprint
const EDGE_INSET = 0.3; // keeps trees from poking past the paved block edge
const MAX_ATTEMPTS_PER_TREE = 12;
// Trees-per-cell-of-block-area — scales with block size so bigger blocks
// don't look sparser than small ones, and park blocks get a real
// dense-park feel instead of just a few stray trees.
const NORMAL_DENSITY = [0.12, 0.2];
const PARK_DENSITY = [0.35, 0.5];

// Deterministic PRNG (mulberry32) — trees are "random" but stable across
// re-renders and don't shift every time gameState changes elsewhere.
function mulberry32(seed) {
    let a = seed;
    return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function overlapsAnyFootprint(x, z, footprints) {
    return footprints.some(
        (f) =>
            x > f.cellX - MARGIN &&
            x < f.cellX + f.footprint.w + MARGIN &&
            z > f.cellY - MARGIN &&
            z < f.cellY + f.footprint.h + MARGIN
    );
}

function TreeModel({ url, x, z, rotationDeg, scale }) {
    const { scene } = useGLTF(url);
    return (
        <primitive
            object={scene.clone()}
            position={[x, 0, z]}
            rotation={[0, (rotationDeg * Math.PI) / 180, 0]}
            scale={scale}
        />
    );
}

// Scattered trees/bushes per city block, randomized in count, position,
// type, rotation, and scale but deterministic per block (seeded rejection
// sampling against that block's actual building footprints, so a tree never
// lands on top of a house/factory/plant regardless of how many buildings
// share the block).
export function Trees() {
    const trees = useMemo(() => {
        const placed = [];
        for (const block of BLOCKS) {
            const plan = getBlockPlan(block);
            if (!plan) continue;
            const footprints = getBlockFootprints(block);
            const { cellX: bx, cellY: by, w, h } = block;
            const rand = mulberry32((block.rowIndex + 2) * 7919 + (block.colIndex + 2) * 104729 + 1);
            const [densityMin, densityMax] = plan.kind === 'park' ? PARK_DENSITY : NORMAL_DENSITY;
            const density = densityMin + rand() * (densityMax - densityMin);
            const count = Math.max(2, Math.round(w * h * density));

            for (let i = 0; i < count; i++) {
                let placedOk = false;
                for (let attempt = 0; attempt < MAX_ATTEMPTS_PER_TREE; attempt++) {
                    const x = bx + EDGE_INSET + rand() * (w - EDGE_INSET * 2);
                    const z = by + EDGE_INSET + rand() * (h - EDGE_INSET * 2);
                    if (overlapsAnyFootprint(x, z, footprints)) continue;
                    placed.push({
                        key: `${block.rowIndex}-${block.colIndex}-${i}`,
                        x,
                        z,
                        url: TREE_URLS[Math.floor(rand() * TREE_URLS.length)],
                        rotationDeg: rand() * 360,
                        scale: 0.8 + rand() * 0.5,
                    });
                    placedOk = true;
                    break;
                }
                if (!placedOk) break; // block's too full to fit more, stop trying
            }
        }
        return placed;
    }, []);

    return (
        <>
            {trees.map((t) => (
                <TreeModel key={t.key} url={t.url} x={t.x} z={t.z} rotationDeg={t.rotationDeg} scale={t.scale} />
            ))}
        </>
    );
}

for (const url of TREE_URLS) useGLTF.preload(url);
