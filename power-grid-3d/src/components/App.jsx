import { useEffect, useRef } from 'react';
import { MOUSE } from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { MapControls, OrthographicCamera } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { Scene3D } from './Scene3D.jsx';
import { Toolbar } from './Toolbar.jsx';
import { TimeControl } from './TimeControl.jsx';
import { InfoPanel } from './InfoPanel.jsx';
import { gameState } from '../state.js';
import { notifyStateChange } from '../store.js';
import { deleteSelected, rotateSelected } from '../interactions.js';
import '../App.css';

// Dev-only inspection hook. Must live inside <Canvas> and read the camera
// reactively via useThree — Canvas's onCreated fires once with whatever the
// default camera is at that moment (an implicit PerspectiveCamera, before
// <OrthographicCamera makeDefault> has mounted and swapped itself in), so
// capturing camera there yields a permanently stale reference once the real
// camera is swapped in later.
function DevInspectionHook() {
    const camera = useThree((state) => state.camera);
    useEffect(() => {
        if (!import.meta.env.DEV) return;
        window.__powerGrid3d = { ...window.__powerGrid3d, camera };
    }, [camera]);
    return null;
}

export function App() {
    const controlsRef = useRef();

    useEffect(() => {
        function handleKeyDown(event) {
            if (event.key === 'Delete' || event.key === 'Backspace') {
                deleteSelected(gameState, notifyStateChange);
            } else if (event.key === 'r' || event.key === 'R') {
                rotateSelected(gameState, notifyStateChange);
            }
        }
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    return (
        <div id="app">
            <aside id="toolbar">
                <h1>Power Grid 3D</h1>
                <TimeControl />
                <Toolbar />
            </aside>
            <div id="canvas-root">
                <Canvas
                    shadows
                    onCreated={({ gl }) => {
                        if (import.meta.env.DEV) {
                            window.__powerGrid3d = {
                                ...window.__powerGrid3d,
                                domElement: gl.domElement,
                                get controls() {
                                    return controlsRef.current;
                                },
                            };
                        }
                    }}
                >
                    {import.meta.env.DEV && <DevInspectionHook />}
                    <OrthographicCamera makeDefault position={[24, 24, 24]} zoom={26} near={0.1} far={500} />
                    {/* Left button is reserved for game interactions (place,
                        select, drag-to-connect, ctrl+drag move) — camera nav
                        lives on the other two buttons, same reasoning as the
                        2D version dropping click-drag panning entirely. */}
                    <MapControls
                        ref={controlsRef}
                        minPolarAngle={Math.PI / 6}
                        maxPolarAngle={Math.PI / 2.1}
                        minZoom={8}
                        maxZoom={120}
                        enableDamping
                        mouseButtons={{ LEFT: null, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.ROTATE }}
                    />
                    <Scene3D />
                    {/* Lit windows are only a few pixels at normal play zoom
                        — bloom is what makes a tiny bright spot actually
                        read as "glowing" instead of just a faint dot. The
                        high threshold keeps it from blooming ordinary lit
                        surfaces, only the deliberately overdriven window
                        emissive (see BuildingModel's window glow shader). */}
                    <EffectComposer>
                        <Bloom luminanceThreshold={1} luminanceSmoothing={0.3} intensity={1.2} mipmapBlur />
                    </EffectComposer>
                </Canvas>
            </div>
            <aside id="info-panel">
                <InfoPanel />
            </aside>
        </div>
    );
}
