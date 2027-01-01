// Shared low -> yellow -> red load indicator. Stays at the base color until
// close to capacity so a merely-busy line/transformer doesn't look
// alarming — only the warn band (default 90-100%) ramps to yellow, and
// anything at or past capacity is solid red. Caller picks the base color
// and where the warn band starts (lines: grey from 90%; transformer fill
// gauge: green from 80%).
const YELLOW = 0xf1c40f;
const RED = 0xe74c3c;

export function lerpColor(colorA, colorB, t) {
    const ar = (colorA >> 16) & 0xff;
    const ag = (colorA >> 8) & 0xff;
    const ab = colorA & 0xff;
    const br = (colorB >> 16) & 0xff;
    const bg = (colorB >> 8) & 0xff;
    const bb = colorB & 0xff;
    const r = Math.round(ar + (br - ar) * t);
    const g = Math.round(ag + (bg - ag) * t);
    const b = Math.round(ab + (bb - ab) * t);
    return (r << 16) | (g << 8) | b;
}

export function getLoadColor(load, capacity, { baseColor = 0x7d8590, warnStart = 0.9 } = {}) {
    const fraction = capacity > 0 ? load / capacity : 0;
    if (fraction >= 1) return RED;
    if (fraction >= warnStart) {
        return lerpColor(baseColor, YELLOW, (fraction - warnStart) / (1 - warnStart));
    }
    return baseColor;
}
