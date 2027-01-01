const TOOLS = [
    { id: 'select', label: 'Select / Delete' },
    { id: 'place-plant', label: 'Place Power Plant' },
    { id: 'place-transformer', label: 'Place Transformer' },
];

export function initToolbar(toolbarEl, state, { onChange, onDelete }) {
    const buttons = new Map();

    function selectTool(toolId) {
        state.selectedTool = toolId;
        state.selectedEntity = null;
        for (const [id, btn] of buttons) {
            btn.classList.toggle('active', id === toolId);
        }
        onChange();
    }

    for (const tool of TOOLS) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'tool-button';
        button.textContent = tool.label;
        button.addEventListener('click', () => selectTool(tool.id));
        toolbarEl.appendChild(button);
        buttons.set(tool.id, button);
    }

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'tool-button';
    deleteButton.style.marginTop = '16px';
    deleteButton.textContent = 'Delete Selected (Del)';
    deleteButton.addEventListener('click', () => onDelete());
    toolbarEl.appendChild(deleteButton);

    buttons.get(state.selectedTool)?.classList.add('active');

    return { selectTool };
}
