// Validates (and resolves the tier for) a candidate connection between two
// connection points — either building nodes or free-standing interconnects.
// An interconnect's tier is null until its first connection; tier-matching
// against null is always allowed since it will simply adopt the other side's
// tier (PowerLine.createPowerLine does the adopting).
export function canConnect(pointA, pointB) {
    if (!pointA || !pointB) return { ok: false, reason: 'missing-point' };
    if (pointA.id === pointB.id) return { ok: false, reason: 'same-point' };

    const ownerA = pointA.buildingId || pointA.id;
    const ownerB = pointB.buildingId || pointB.id;
    if (ownerA === ownerB) return { ok: false, reason: 'same-owner' };

    if (pointA.tier == null && pointB.tier == null) {
        return { ok: false, reason: 'ambiguous-tier' };
    }
    if (pointA.tier != null && pointB.tier != null && pointA.tier !== pointB.tier) {
        return { ok: false, reason: 'tier-mismatch' };
    }

    if (pointA.connections.length >= pointA.capacity) return { ok: false, reason: 'occupied' };
    if (pointB.connections.length >= pointB.capacity) return { ok: false, reason: 'occupied' };

    return { ok: true, tier: pointA.tier ?? pointB.tier };
}
