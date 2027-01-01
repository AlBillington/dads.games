// Per-building base (daily-average) demand and per-tier line capacity, in an
// abstract unit (call it kW). Actual demand at a given moment is the base
// value times a time-of-day curve below — real load profiles, not a flat
// draw all day.
const BUILDING_DEMAND = {
    house: 5,
    business: 8,
    factory: 15,
};

// Transmission carries the aggregate of everything behind it, so it's rated
// much higher than a single distribution feeder.
const LINE_CAPACITY = {
    transmission: 120,
    distribution: 25,
};

// What actually limits a real transformer is its own kVA rating, not how
// many wires are plugged into it (which is why the LV side allows unlimited
// connections — see entities/Node.js).
const TRANSFORMER_CAPACITY = 50;

// Hourly multipliers (24 of them, midnight-first), normalized so each
// curve's own daily average is 1.0 — BUILDING_DEMAND above stays meaningful
// as "the average," with the curve shaping how it swings around that over
// a day. Shapes are the standard real ones:
//  - house: residential double-hump — morning bump getting ready, big
//    evening peak (home, cooking, heating/cooling), trough overnight.
//  - business: single daytime hump during business hours, near-idle
//    overnight.
//  - factory: continuous/base-load — shift-driven operation, so it barely
//    dips at night instead of swinging widely.
function normalize(curve) {
    const avg = curve.reduce((sum, v) => sum + v, 0) / curve.length;
    return curve.map((v) => v / avg);
}

const DEMAND_CURVES = {
    house: normalize([
        0.4, 0.3, 0.3, 0.3, 0.3, 0.4, 0.6, 0.9, 0.8, 0.6, 0.5, 0.5, 0.5, 0.5, 0.5, 0.6, 0.8, 1.1, 1.4,
        1.5, 1.3, 1.0, 0.7, 0.5,
    ]),
    business: normalize([
        0.1, 0.1, 0.1, 0.1, 0.1, 0.15, 0.2, 0.4, 0.8, 1.3, 1.5, 1.6, 1.5, 1.6, 1.6, 1.5, 1.3, 0.9, 0.5,
        0.3, 0.2, 0.15, 0.1, 0.1,
    ]),
    factory: normalize([
        0.8, 0.8, 0.75, 0.75, 0.75, 0.8, 0.9, 1.0, 1.1, 1.15, 1.15, 1.15, 1.1, 1.15, 1.15, 1.15, 1.1,
        1.05, 1.0, 0.95, 0.9, 0.85, 0.8, 0.8,
    ]),
};

function interpolateCurve(curve, hour) {
    const h = ((hour % 24) + 24) % 24;
    const i0 = Math.floor(h);
    const i1 = (i0 + 1) % curve.length;
    const t = h - i0;
    return curve[i0] * (1 - t) + curve[i1] * t;
}

export function getDemandMultiplier(subtype, timeOfDay) {
    const curve = DEMAND_CURVES[subtype];
    return curve ? interpolateCurve(curve, timeOfDay) : 1;
}

export function getBuildingDemand(building, timeOfDay = 12) {
    const base = BUILDING_DEMAND[building.subtype] || 0;
    return base * getDemandMultiplier(building.subtype, timeOfDay);
}

export function getLineCapacity(line) {
    return LINE_CAPACITY[line.tier] || 0;
}

export function getTransformerCapacity() {
    return TRANSFORMER_CAPACITY;
}
