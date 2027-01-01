import { useGLTF } from '@react-three/drei';
import { NUM_ROWS, ROW_BANDS, CITY_MIN_X, CITY_MAX_X, verticalXsForRow } from '../world/blocks.js';

const ROAD_STRAIGHT_URL = '/models/roads/road-straight.glb';
const ROAD_CROSSROAD_URL = '/models/roads/road-crossroad.glb';
const ROAD_BEND_URL = '/models/roads/road-bend.glb';
const ROAD_INTERSECTION_URL = '/models/roads/road-intersection.glb';

// +0.5 on both axes: every cell's world position is its center (cellIndex +
// half a cell — see grid.js's cellToWorld), same convention buildings and
// pavement already use.
function RoadPiece({ url, x, z, rotationDeg = 0 }) {
    const { scene } = useGLTF(url);
    return (
        <primitive
            object={scene.clone()}
            position={[x + 0.5, 0, z + 0.5]}
            rotation={[0, (rotationDeg * Math.PI) / 180, 0]}
        />
    );
}

// Which piece + rotation belongs at a crossing, given which of the 4
// compass directions actually have more road beyond this point:
//  - all 4 open -> a full crossroad
//  - 3 open (1 missing) -> a T-junction, closed on the missing side — this
//    is where a row's internal road dead-ends into a horizontal boundary
//    it doesn't continue past (the brick/offset effect: most internal
//    crossings land here instead of a full crossroad)
//  - 2 open (adjacent pair) -> a corner bend
// Rotation conventions for the bend piece, tuned live against the running
// town (the isolated-test reading was off, and a +90° correction turned out
// to overshoot to 180° off — this is that +90° reading shifted -180°, i.e.
// -90° from the very first empirical reading):
//   bend:         270°=N+W   0°=W+S   90°=S+E   180°=E+N
//   intersection: 0°=closed-N   90°=closed-W   180°=closed-S   270°=closed-E
function pieceForCrossing(open) {
    const missing = ['north', 'south', 'east', 'west'].filter((d) => !open[d]);
    if (missing.length === 0) return { url: ROAD_CROSSROAD_URL, rotationDeg: 0 };
    if (missing.length === 1) {
        const rotationByMissing = { north: 0, west: 90, south: 180, east: 270 };
        return { url: ROAD_INTERSECTION_URL, rotationDeg: rotationByMissing[missing[0]] };
    }
    if (open.north && open.west) return { url: ROAD_BEND_URL, rotationDeg: 270 };
    if (open.west && open.south) return { url: ROAD_BEND_URL, rotationDeg: 0 };
    if (open.south && open.east) return { url: ROAD_BEND_URL, rotationDeg: 90 };
    return { url: ROAD_BEND_URL, rotationDeg: 180 }; // open.east && open.north
}

// The full road network. Horizontal lines run the whole city width, one
// above each row and one below the last (NUM_ROWS+1 total). Vertical roads
// are row-local — each row's own column-band boundaries (see
// blocks.verticalXsForRow) — so unlike a uniform grid, a vertical road
// only continues into the row above/below if that row *also* has a
// boundary at the same X (mostly not, since adjacent rows alternate
// phases), which is what produces T-junctions instead of every crossing
// being a 4-way intersection. The two outer edges (CITY_MIN_X/MAX_X) are
// present in every row, so they still form one continuous perimeter loop.
export function Roads() {
    const segments = [];
    // One horizontal boundary line above each row, plus one below the last.
    const horizontalLines = [ROW_BANDS[0].start - 1, ...ROW_BANDS.map((b) => b.start + b.size)];

    for (let lineIdx = 0; lineIdx <= NUM_ROWS; lineIdx++) {
        const z = horizontalLines[lineIdx];
        const aboveXs = lineIdx > 0 ? verticalXsForRow(lineIdx - 1) : [];
        const belowXs = lineIdx < NUM_ROWS ? verticalXsForRow(lineIdx) : [];
        const crossingXs = [...new Set([...aboveXs, ...belowXs])].sort((a, b) => a - b);

        for (const x of crossingXs) {
            const open = {
                north: aboveXs.includes(x),
                south: belowXs.includes(x),
                west: x > CITY_MIN_X,
                east: x < CITY_MAX_X,
            };
            const { url, rotationDeg } = pieceForCrossing(open);
            segments.push(<RoadPiece key={`x-${lineIdx}-${x}`} url={url} x={x} z={z} rotationDeg={rotationDeg} />);
        }

        const crossingSet = new Set(crossingXs);
        for (let x = CITY_MIN_X; x <= CITY_MAX_X; x++) {
            if (crossingSet.has(x)) continue;
            segments.push(<RoadPiece key={`h-${lineIdx}-${x}`} url={ROAD_STRAIGHT_URL} x={x} z={z} rotationDeg={0} />);
        }
    }

    for (let rowIndex = 0; rowIndex < NUM_ROWS; rowIndex++) {
        const band = ROW_BANDS[rowIndex];
        for (const x of verticalXsForRow(rowIndex)) {
            for (let z = band.start; z < band.start + band.size; z++) {
                segments.push(
                    <RoadPiece key={`v-${rowIndex}-${x}-${z}`} url={ROAD_STRAIGHT_URL} x={x} z={z} rotationDeg={90} />
                );
            }
        }
    }

    return <>{segments}</>;
}

useGLTF.preload(ROAD_STRAIGHT_URL);
useGLTF.preload(ROAD_CROSSROAD_URL);
useGLTF.preload(ROAD_BEND_URL);
useGLTF.preload(ROAD_INTERSECTION_URL);
