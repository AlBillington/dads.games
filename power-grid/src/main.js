import { gameState } from './state.js';
import { generateTown } from './world/townGenerator.js';
import { Scene } from './render/Scene.js';
import { initToolbar } from './ui/toolbar.js';
import { initInfoPanel } from './ui/infoPanel.js';
import { initTimeControl } from './ui/timeControl.js';
import { attachInteractions, deleteSelected, rotateSelected } from './ui/interactions.js';

async function main() {
    generateTown(gameState);

    const scene = new Scene();
    await scene.init(document.getElementById('canvas-root'));

    const infoPanel = initInfoPanel(document.getElementById('info-panel'), gameState, {
        onRotate: () => rotateSelected(gameState, rerender),
    });

    function rerender() {
        scene.render(gameState);
        infoPanel.render();
    }

    initTimeControl(document.getElementById('toolbar'), gameState, { onChange: rerender });

    const toolbar = initToolbar(document.getElementById('toolbar'), gameState, {
        onChange: rerender,
        onDelete: () => deleteSelected(gameState, rerender),
    });

    attachInteractions(scene, gameState, rerender, {
        onBuildingPlaced: () => toolbar.selectTool('select'),
    });

    rerender();

    if (import.meta.env.DEV) {
        // Dev-only inspection hook, tree-shaken out of production builds.
        window.__powerGrid = { state: gameState, scene };
    }
}

main();
