import { useMemo, useState } from 'react';
import { Color } from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { gameState } from '../state.js';
import { notifyStateChange } from '../store.js';
import { isPlayerEditable } from '../entities/Building.js';
import { footprintCenter } from '../world/grid.js';
import { getConnectionPointWorldPosition } from '../entities/connectionPoints.js';
import { getLoadColor, lerpColor } from '../render/loadColor.js';
import { getDemandMultiplier } from '../simulation/load.js';
import { ConnectionPointMarker, startBuildingMove } from './ConnectionPointMarker.jsx';

// Kenney's City Kit packs give several interchangeable models per category —
// picking deterministically off the building id (not random) keeps a
// building's appearance stable across re-renders while still giving the
// placeholder town some visual variety.
const MODEL_SETS = {
    house: [
        '/models/suburban/building-type-a.glb',
        '/models/suburban/building-type-b.glb',
        '/models/suburban/building-type-c.glb',
        '/models/suburban/building-type-d.glb',
    ],
    business: [
        '/models/commercial/building-a.glb',
        '/models/commercial/building-b.glb',
        '/models/commercial/building-c.glb',
    ],
    factory: [
        '/models/industrial/building-a.glb',
        '/models/industrial/building-b.glb',
        '/models/industrial/building-c.glb',
        '/models/industrial/building-d.glb',
    ],
};

// No dedicated "power plant" or "transformer" model in these packs — the
// plant is an industrial building topped with a chimney (reads as a power
// station at a glance), the transformer/substation is a small storage-tank
// prop standing in for switchgear given its low visual priority.
const PLANT_BASE_URL = '/models/industrial/building-d.glb';
const PLANT_CHIMNEY_URL = '/models/industrial/chimney-large.glb';
const SUBSTATION_URL = '/models/industrial/detail-tank.glb';

function pickModelUrl(building) {
    if (building.subtype === 'power-plant') return null; // composed, see PlantModel
    if (building.subtype === 'substation') return SUBSTATION_URL;
    const set = MODEL_SETS[building.subtype];
    if (!set) return null;
    const idNum = parseInt(building.id.replace(/\D/g, ''), 10) || 0;
    return set[idNum % set.length];
}

function SingleModel({ url }) {
    const { scene } = useGLTF(url);
    return <primitive object={scene.clone()} />;
}

// Kenney's building models are a single mesh with one baked texture atlas —
// there's no separate "window" mesh to light individually, BUT the window
// glass is a distinctly blue swatch in that atlas (verified by sampling the
// rendered texture), unlike the white walls/colored roof. A custom fragment
// shader mask keys off that raw texture color (before lighting, so the
// day/night tint doesn't false-positive on it) and adds emissive light only
// to those pixels — a genuine per-window glow, not a whole-building tint.
const WINDOW_DIM_COLOR = 0x8a6a2a;
const WINDOW_BRIGHT_COLOR = 0xffe066;
const BRIGHTNESS_MIN_MULTIPLIER = 0.1;
const BRIGHTNESS_MAX_MULTIPLIER = 1.6;
// Much higher than a typical emissive value — each window is only a few
// pixels at normal play zoom, so it needs to be this bright to still read
// clearly at a distance instead of just up close.
const MIN_EMISSIVE_INTENSITY = 4;
const MAX_EMISSIVE_INTENSITY = 12;

function installWindowGlowShader(material) {
    material.onBeforeCompile = (shader) => {
        shader.uniforms.uGlowColor = { value: new Color(0x000000) };
        shader.uniforms.uGlowIntensity = { value: 0 };
        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <common>',
                '#include <common>\nuniform vec3 uGlowColor;\nuniform float uGlowIntensity;'
            )
            .replace(
                '#include <map_fragment>',
                `#include <map_fragment>
#ifdef USE_MAP
    // Window glass in this texture atlas is a clearly saturated, bright
    // blue — thresholds tuned empirically against the real atlas (a looser
    // hue-only test also caught the pale blue-tinted white walls and the
    // dark window-frame trim, both of which lean blue too, just less
    // saturated/bright) so this checks both saturation and brightness.
    float windowMask = step(sampledDiffuseColor.r, sampledDiffuseColor.b * 0.65) * step(0.35, sampledDiffuseColor.b);
    totalEmissiveRadiance += uGlowColor * uGlowIntensity * windowMask;
#endif`
            );
        material.userData.shader = shader;
    };
    material.needsUpdate = true;
}

function GlowModel({ url, isPowered, subtype, timeOfDay }) {
    const { scene } = useGLTF(url);
    const clone = useMemo(() => {
        const cloned = scene.clone();
        cloned.traverse((obj) => {
            if (obj.isMesh) {
                obj.material = obj.material.clone();
                installWindowGlowShader(obj.material);
            }
        });
        return cloned;
    }, [scene]);

    const targetColor = useMemo(() => new Color(), []);

    useFrame(() => {
        let intensity = 0;
        if (isPowered) {
            const multiplier = getDemandMultiplier(subtype, timeOfDay);
            const clamped = Math.min(Math.max(multiplier, BRIGHTNESS_MIN_MULTIPLIER), BRIGHTNESS_MAX_MULTIPLIER);
            const t = (clamped - BRIGHTNESS_MIN_MULTIPLIER) / (BRIGHTNESS_MAX_MULTIPLIER - BRIGHTNESS_MIN_MULTIPLIER);
            targetColor.set(lerpColor(WINDOW_DIM_COLOR, WINDOW_BRIGHT_COLOR, t));
            intensity = MIN_EMISSIVE_INTENSITY + t * (MAX_EMISSIVE_INTENSITY - MIN_EMISSIVE_INTENSITY);
        }
        clone.traverse((obj) => {
            const shader = obj.isMesh && obj.material.userData.shader;
            if (shader) {
                shader.uniforms.uGlowIntensity.value = intensity;
                shader.uniforms.uGlowColor.value.copy(targetColor);
            }
        });
    });

    return <primitive object={clone} />;
}

const FILL_BASE_COLOR = 0x2ecc71; // green, well under capacity
const FILL_WARN_START = 0.8;
const FILL_MAX_HEIGHT = 1.2;

// A transformer's own throughput is the real-world bottleneck (its kVA
// rating), shown as a bottom-up fill gauge next to its model — same idea as
// the 2D version's in-body fill, just external since the GLTF stand-in
// doesn't have a hollow casing to fill.
function TransformerFill({ load, capacity }) {
    if (!capacity) return null;
    const fraction = Math.min(load / capacity, 1);
    if (fraction <= 0) return null;
    const height = FILL_MAX_HEIGHT * fraction;
    const color = `#${getLoadColor(load, capacity, { baseColor: FILL_BASE_COLOR, warnStart: FILL_WARN_START })
        .toString(16)
        .padStart(6, '0')}`;

    return (
        <mesh position={[0.7, height / 2, 0]}>
            <boxGeometry args={[0.12, height, 0.12]} />
            <meshStandardMaterial color={color} />
        </mesh>
    );
}

function PlantModel() {
    const { scene: base } = useGLTF(PLANT_BASE_URL);
    const { scene: chimney } = useGLTF(PLANT_CHIMNEY_URL);
    return (
        <group>
            <primitive object={base.clone()} />
            <primitive object={chimney.clone()} position={[0.6, 0, 0.4]} />
        </group>
    );
}

export function BuildingModel({ building, isSelected, load = 0, capacity = 0, isPowered = false, timeOfDay = 12 }) {
    const center = footprintCenter(building.cellX, building.cellY, building.footprint);
    const rotationY = (-building.rotation * Math.PI) / 180;
    const movable = isPlayerEditable(building);
    const [isHovered, setIsHovered] = useState(false);

    function handleClick(event) {
        event.stopPropagation();
        gameState.selectedEntity = { kind: 'building', id: building.id };
        notifyStateChange();
    }

    function handlePointerDown(event) {
        if (!event.ctrlKey || !movable) return;
        event.stopPropagation();
        startBuildingMove(building);
    }

    return (
        <>
            <group
                position={[center.x, 0, center.y]}
                rotation={[0, rotationY, 0]}
                onClick={handleClick}
                onPointerDown={handlePointerDown}
            >
                {/* Invisible, covers the whole footprint — the GLTF model's
                    own geometry can have gaps (eaves, hollow porches) that
                    would otherwise make hover feel unreliable near the
                    edges of the building. This is what reveals the node
                    dots, matching the 2D version's full-footprint hit area
                    for a "center" node. Hover handlers must live directly on
                    the raycast target itself, not a parent group — R3F only
                    considers a mesh for hover raycasting if it has its own
                    onPointerOver/Out (unlike click, which bubbles to any
                    ancestor regardless of where the handler is attached). */}
                <mesh
                    visible={false}
                    // No stopPropagation here — this must not block the move
                    // event from continuing on to the ground plane behind
                    // it, which is what tracks an in-progress ctrl+drag.
                    onPointerOver={() => setIsHovered(true)}
                    onPointerOut={() => setIsHovered(false)}
                >
                    <boxGeometry args={[building.footprint.w, 1.6, building.footprint.h]} />
                    <meshBasicMaterial />
                </mesh>
                {building.subtype === 'power-plant' ? (
                    <PlantModel />
                ) : building.type === 'consumer' ? (
                    <GlowModel
                        url={pickModelUrl(building)}
                        isPowered={isPowered}
                        subtype={building.subtype}
                        timeOfDay={timeOfDay}
                    />
                ) : (
                    <SingleModel url={pickModelUrl(building)} />
                )}
                {building.type === 'transformer' && <TransformerFill load={load} capacity={capacity} />}
                {isSelected && (
                    <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                        <ringGeometry
                            args={[
                                Math.max(building.footprint.w, building.footprint.h) * 0.55,
                                Math.max(building.footprint.w, building.footprint.h) * 0.62,
                                32,
                            ]}
                        />
                        <meshBasicMaterial color="#ffe066" />
                    </mesh>
                )}
            </group>
            {building.nodes.map((node) => {
                const pos = getConnectionPointWorldPosition(gameState, node.id);
                return (
                    <ConnectionPointMarker
                        key={node.id}
                        point={node}
                        position={[pos.x, 0.12, pos.y]}
                        isVisible={isHovered}
                        onSelect={() => {
                            gameState.selectedEntity = { kind: 'building', id: building.id };
                            notifyStateChange();
                        }}
                        onMoveStart={movable ? () => startBuildingMove(building) : undefined}
                    />
                );
            })}
        </>
    );
}

useGLTF.preload('/models/industrial/building-d.glb');
useGLTF.preload('/models/industrial/chimney-large.glb');
useGLTF.preload('/models/industrial/detail-tank.glb');
for (const set of Object.values(MODEL_SETS)) {
    for (const url of set) useGLTF.preload(url);
}
