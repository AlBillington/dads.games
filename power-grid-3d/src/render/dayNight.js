import { lerpColor } from './loadColor.js';

// Same sun simulation as the 2D version's GridLayer: full brightness at
// noon, darkening toward a dark navy tint at midnight, easing through
// dawn/dusk. Reused here to drive scene lighting instead of a terrain tint.
const NIGHT_TINT = 0x1c2440;
const MAX_DARKEN = 0.85;
// The navy tint itself already carries most of the "darker at night" effect
// (it's a much lower-value color than white) — stacking a big intensity cut
// on top of that made midnight render almost fully black. Keep this mild.
const MIN_INTENSITY_FACTOR = 0.7;

export function getDayNightFactors(hour) {
    const darkness = (1 + Math.cos((hour / 24) * Math.PI * 2)) / 2; // 1 at midnight, 0 at noon
    const color = lerpColor(0xffffff, NIGHT_TINT, darkness * MAX_DARKEN);
    const intensityFactor = 1 - darkness * (1 - MIN_INTENSITY_FACTOR);
    return {
        color: `#${color.toString(16).padStart(6, '0')}`,
        intensityFactor,
    };
}
