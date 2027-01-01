import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './components/App.jsx';
import { gameState } from './state.js';
import { generateTown } from './world/townGenerator.js';

// Seeds the full placeholder town, including the plant + transformer in the
// center block — see world/townGenerator.js's BLOCK_PLAN.
generateTown(gameState);

if (import.meta.env.DEV) {
    window.__powerGrid3d = { state: gameState };
}

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>
);
