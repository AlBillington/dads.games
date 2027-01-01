export const gameState = {
    buildings: [],
    interconnects: [],
    lines: [],
    selectedTool: 'select', // 'select' | 'place-plant' | 'place-transformer'
    selectedEntity: null, // { kind: 'building' | 'line' | 'interconnect', id } | null
    timeOfDay: 12, // hours, 0-24, fractional — drives demand curves + day/night terrain tint
};
