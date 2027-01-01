function formatTime(hour) {
    const h = Math.floor(hour) % 24;
    const m = Math.round((hour - Math.floor(hour)) * 60) % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function initTimeControl(containerEl, state, { onChange }) {
    const wrapper = document.createElement('div');
    wrapper.style.marginBottom = '16px';

    const label = document.createElement('div');
    label.style.fontSize = '0.85em';
    label.style.marginBottom = '6px';

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '24';
    slider.step = '0.25';
    slider.value = String(state.timeOfDay);
    slider.style.width = '100%';

    function refreshLabel() {
        label.textContent = `Time of day: ${formatTime(state.timeOfDay)}`;
    }

    slider.addEventListener('input', () => {
        state.timeOfDay = parseFloat(slider.value);
        refreshLabel();
        onChange();
    });

    refreshLabel();
    wrapper.appendChild(label);
    wrapper.appendChild(slider);
    containerEl.appendChild(wrapper);
}
