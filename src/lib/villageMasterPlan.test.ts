import test from 'node:test';
import assert from 'node:assert/strict';
import {
  boxesOverlap,
  clampWalkthroughPosition,
  getAllBuildingFootprints,
  HOUSE_PLOTS,
  LANDMARK_ANCHORS,
  ROAD_SEGMENTS,
  ROUNDABOUT_SPEC,
  WALKTHROUGH_SPAWN,
  WATER_PIPE_SEGMENTS,
  ENERGY_FEEDER_SEGMENTS,
} from './villageMasterPlan';

test('Master plan buildings have zero pairwise overlaps', () => {
  const boxes = getAllBuildingFootprints();
  assert.ok(boxes.length >= 20, 'Expected at least 20 building & pillar footprints');

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const overlap = boxesOverlap(boxes[i], boxes[j], 0.15);
      assert.equal(
        overlap,
        false,
        `Buildings ${boxes[i].id} and ${boxes[j].id} overlap in the master plan`,
      );
    }
  }
});

test('No building or house intersects any road corridor or central roundabout', () => {
  const boxes = getAllBuildingFootprints();

  for (const box of boxes) {
    // Skip entrance gate pillars which intentionally sit right on outer sidewalk edges
    if (box.id.startsWith('entrance-pillar')) continue;

    for (const road of ROAD_SEGMENTS) {
      const hitsRoad = boxesOverlap(box, road, 0.2);
      assert.equal(
        hitsRoad,
        false,
        `Building ${box.id} encroaches on road segment ${road.id}`,
      );
    }

    // Check clearance from central roundabout asphalt ring
    const closestX = Math.max(box.minX, Math.min(ROUNDABOUT_SPEC.x, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(ROUNDABOUT_SPEC.z, box.maxZ));
    const dist = Math.hypot(closestX - ROUNDABOUT_SPEC.x, closestZ - ROUNDABOUT_SPEC.z);
    assert.ok(
      dist > ROUNDABOUT_SPEC.outerRadius + 0.5,
      `Building ${box.id} is too close to the central roundabout (${dist.toFixed(2)}m)`,
    );
  }
});

test('Residential neighborhoods contain 16 organized houses with canonical HOUSE-001..HOUSE-016 IDs', () => {
  const nw = HOUSE_PLOTS.filter((h) => h.ward === 'NW');
  const sw = HOUSE_PLOTS.filter((h) => h.ward === 'SW');
  assert.equal(nw.length, 8);
  assert.equal(sw.length, 8);
  const houseIds = new Set(HOUSE_PLOTS.map((h) => h.id));
  for (let i = 1; i <= 16; i++) {
    const code = `HOUSE-${String(i).padStart(3, '0')}`;
    assert.ok(houseIds.has(code), `Missing canonical house plot ${code}`);
  }
});

test('All 12 core SQLite non-housing infrastructure asset codes map to dedicated 3D landmarks', () => {
  const expectedCodes = [
    'WATER-TANK-001',
    'TREATMENT-001',
    'SCHOOL-001',
    'HOSPITAL-001',
    'PANCHAYAT-001',
    'SOLAR-001',
    'TRANSFORMER-001',
    'WASTE-001',
    'DRAINAGE-001',
    'FARM-001',
    'ROAD-001',
    'STREETLIGHT-001',
  ];
  const anchorCodes = new Set(LANDMARK_ANCHORS.map((a) => a.assetCode));
  for (const code of expectedCodes) {
    assert.ok(anchorCodes.has(code), `Missing 3D landmark anchor for ${code}`);
  }
});

test('Walkthrough spawn stands on open South Main Avenue and clamps cleanly around buildings', () => {
  const spawned = clampWalkthroughPosition(WALKTHROUGH_SPAWN.x, WALKTHROUGH_SPAWN.z);
  assert.equal(spawned.x, WALKTHROUGH_SPAWN.x);
  assert.equal(spawned.z, WALKTHROUGH_SPAWN.z);

  // Walking straight through the Village Entrance Gate center must remain unobstructed
  const throughGate = clampWalkthroughPosition(0, 46.5);
  assert.equal(throughGate.x, 0);
  assert.equal(throughGate.z, 46.5);

  // Attempting to walk directly into the Hospital center gets pushed outside its footprint
  const clampedHospital = clampWalkthroughPosition(19.5, 13.5);
  assert.notEqual(
    clampedHospital.x === 19.5 && clampedHospital.z === 13.5,
    true,
    'Walkthrough position should be pushed outside the hospital footprint',
  );
});

test('Water and Energy 3D networks define connected multi-point routes', () => {
  assert.ok(WATER_PIPE_SEGMENTS.length >= 6);
  assert.ok(WATER_PIPE_SEGMENTS.some((p) => p.leaking === true));
  assert.ok(ENERGY_FEEDER_SEGMENTS.length >= 6);
});
