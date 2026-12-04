import * as THREE from 'three';
import type { InfrastructureAsset } from './types';

export interface SceneAssetHandle {
  assetId: number;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  focusPoint: THREE.Vector3;
  cameraOffset: THREE.Vector3;
  isCritical: boolean;
}

export interface BuiltVillageScene {
  root: THREE.Group;
  clickTargets: THREE.Object3D[];
  handles: Map<number, SceneAssetHandle>;
  streetLampMaterials: THREE.MeshStandardMaterial[];
  windowMaterials: THREE.MeshStandardMaterial[];
  disposables: Array<{ dispose: () => void }>;
}

const CONDITION_HEX: Record<string, number> = {
  Optimal: 0x14b8a6,
  Good: 0x06b6d4,
  Moderate: 0xf59e0b,
  Critical: 0xef4444,
};

function makeGroundTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#253932';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle terrain micro-variation and organic patches
  for (let i = 0; i < 600; i++) {
    const x = (i * 97) % 512;
    const y = (i * 151) % 512;
    const r = 10 + (i % 24);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(46, 74, 62, 0.25)' : 'rgba(28, 46, 40, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle GIS survey grid lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1;
  for (let p = 0; p <= 512; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = maxAniso;
  return tex;
}

function makeRoadTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2b3443';
  ctx.fillRect(0, 0, 256, 256);

  // Asphalt grain
  for (let i = 0; i < 900; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }
  // Edge lines
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(10, 0, 4, 256);
  ctx.fillRect(242, 0, 4, 256);

  // Center dashed line
  ctx.fillStyle = '#fbbf24';
  for (let y = 12; y < 256; y += 44) {
    ctx.fillRect(125, y, 6, 24);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  tex.anisotropy = maxAniso;
  return tex;
}

function makeSolarTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c2344';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeFieldTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2d5a34';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 14) {
    ctx.fillStyle = y % 28 === 0 ? '#3c7a40' : '#254a2b';
    ctx.fillRect(0, y, 256, 7);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAniso;
  return tex;
}

function makeWaterTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#0e4f6e');
  grad.addColorStop(0.5, '#0c7091');
  grad.addColorStop(1, '#09435e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(186, 230, 253, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 18; y < 256; y += 26) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(64, y - 6, 192, y + 6, 256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAniso;
  return tex;
}

function tagInteractive(
  group: THREE.Group,
  assetId: number,
  clickTargets: THREE.Object3D[],
): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.userData.assetId = assetId;
      obj.castShadow = true;
      obj.receiveShadow = true;
      clickTargets.push(obj);
    }
  });
}

function buildStatusRing(
  radius: number,
  colorHex: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Mesh {
  const geo = new THREE.RingGeometry(radius, radius + 0.45, 36);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(geo, mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.08;
  return mesh;
}

function buildWaterTankModel(
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.85,
    metalness: 0.05,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.35,
    metalness: 0.75,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.45,
    metalness: 0.2,
  });
  disposables.push(concreteMat, steelMat, accentMat);

  // Foundation plinth
  const plinthGeo = new THREE.CylinderGeometry(3.1, 3.5, 0.7, 20);
  disposables.push(plinthGeo);
  const plinth = new THREE.Mesh(plinthGeo, concreteMat);
  plinth.position.y = 0.35;
  g.add(plinth);

  // 4 perimeter legs + central riser pipe
  const legGeo = new THREE.CylinderGeometry(0.28, 0.36, 7.6, 12);
  const riserGeo = new THREE.CylinderGeometry(0.45, 0.45, 7.8, 12);
  const braceGeo = new THREE.TorusGeometry(1.9, 0.12, 8, 24);
  braceGeo.rotateX(Math.PI / 2);
  disposables.push(legGeo, riserGeo, braceGeo);

  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const leg = new THREE.Mesh(legGeo, concreteMat);
    leg.position.set(Math.cos(angle) * 1.9, 4.4, Math.sin(angle) * 1.9);
    g.add(leg);
  }
  const riser = new THREE.Mesh(riserGeo, steelMat);
  riser.position.y = 4.4;
  g.add(riser);

  const brace1 = new THREE.Mesh(braceGeo, steelMat);
  brace1.position.y = 3.2;
  const brace2 = new THREE.Mesh(braceGeo, steelMat);
  brace2.position.y = 5.8;
  g.add(brace1, brace2);

  // Elevated water drum
  const drumGeo = new THREE.CylinderGeometry(3.2, 2.9, 3.4, 24);
  const bandGeo = new THREE.CylinderGeometry(3.26, 3.26, 0.45, 24);
  const domeGeo = new THREE.ConeGeometry(3.4, 1.35, 24);
  disposables.push(drumGeo, bandGeo, domeGeo);

  const drum = new THREE.Mesh(drumGeo, concreteMat);
  drum.position.y = 9.7;
  const band = new THREE.Mesh(bandGeo, accentMat);
  band.position.y = 9.7;
  const dome = new THREE.Mesh(domeGeo, steelMat);
  dome.position.y = 12.05;
  g.add(drum, band, dome);

  return g;
}

function buildSchoolModel(
  windowMat: THREE.MeshStandardMaterial,
  solarTex: THREE.CanvasTexture,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xe6dcc8,
    roughness: 0.82,
    metalness: 0.04,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x9a4834,
    roughness: 0.68,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.35,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    map: solarTex,
    color: 0xffffff,
    roughness: 0.2,
    metalness: 0.6,
  });
  disposables.push(wallMat, roofMat, trimMat, solarMat);

  // Podium
  const podiumGeo = new THREE.BoxGeometry(10.6, 0.5, 6.6);
  const mainGeo = new THREE.BoxGeometry(9.6, 3.4, 4.8);
  const wingGeo = new THREE.BoxGeometry(3.4, 2.8, 3.4);
  const roofGeo = new THREE.ConeGeometry(7.2, 1.8, 4);
  roofGeo.rotateY(Math.PI / 4);
  const porchGeo = new THREE.BoxGeometry(3.0, 0.25, 1.6);
  const pillarGeo = new THREE.CylinderGeometry(0.14, 0.14, 2.6, 10);
  const winGeo = new THREE.BoxGeometry(7.8, 1.1, 4.92);
  const solarStripGeo = new THREE.BoxGeometry(4.2, 0.12, 1.4);
  disposables.push(
    podiumGeo,
    mainGeo,
    wingGeo,
    roofGeo,
    porchGeo,
    pillarGeo,
    winGeo,
    solarStripGeo,
  );

  const podium = new THREE.Mesh(podiumGeo, trimMat);
  podium.position.y = 0.25;
  const main = new THREE.Mesh(mainGeo, wallMat);
  main.position.set(0, 2.2, 0);
  const wing = new THREE.Mesh(wingGeo, wallMat);
  wing.position.set(-3.1, 1.9, 2.1);

  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.scale.set(1.05, 1, 0.62);
  roof.position.set(0, 4.8, 0);

  const windows = new THREE.Mesh(winGeo, windowMat);
  windows.position.set(0, 2.35, 0);

  const porch = new THREE.Mesh(porchGeo, roofMat);
  porch.position.set(1.2, 2.9, 2.8);
  const p1 = new THREE.Mesh(pillarGeo, wallMat);
  p1.position.set(0.1, 1.6, 3.4);
  const p2 = new THREE.Mesh(pillarGeo, wallMat);
  p2.position.set(2.3, 1.6, 3.4);

  const solarPanel = new THREE.Mesh(solarStripGeo, solarMat);
  solarPanel.position.set(1.6, 4.45, 0.9);
  solarPanel.rotation.x = 0.35;

  g.add(podium, main, wing, roof, windows, porch, p1, p2, solarPanel);
  return g;
}

function buildHospitalModel(
  windowMat: THREE.MeshStandardMaterial,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.78,
    metalness: 0.05,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.65,
    metalness: 0.25,
  });
  const crossMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.35,
    metalness: 0.1,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.45,
  });
  const parapetMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    roughness: 0.45,
    metalness: 0.25,
  });
  disposables.push(wallMat, baseMat, crossMat, parapetMat);

  const baseGeo = new THREE.BoxGeometry(8.8, 0.5, 6.2);
  const bodyGeo = new THREE.BoxGeometry(7.8, 3.6, 4.8);
  const capGeo = new THREE.BoxGeometry(8.1, 0.38, 5.1);
  const porchGeo = new THREE.BoxGeometry(3.4, 0.3, 2.1);
  const winGeo = new THREE.BoxGeometry(6.2, 1.25, 4.92);
  const hvacGeo = new THREE.BoxGeometry(1.8, 0.9, 1.4);
  const crossHGeo = new THREE.BoxGeometry(1.4, 0.36, 0.22);
  const crossVGeo = new THREE.BoxGeometry(0.36, 1.4, 0.22);
  disposables.push(
    baseGeo,
    bodyGeo,
    capGeo,
    porchGeo,
    winGeo,
    hvacGeo,
    crossHGeo,
    crossVGeo,
  );

  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = 0.25;
  const body = new THREE.Mesh(bodyGeo, wallMat);
  body.position.y = 2.3;
  const cap = new THREE.Mesh(capGeo, parapetMat);
  cap.position.y = 4.25;
  const windows = new THREE.Mesh(winGeo, windowMat);
  windows.position.y = 2.4;
  const porch = new THREE.Mesh(porchGeo, parapetMat);
  porch.position.set(0, 2.5, 3.1);
  const hvac = new THREE.Mesh(hvacGeo, baseMat);
  hvac.position.set(-2.1, 4.85, -0.6);

  const crossH = new THREE.Mesh(crossHGeo, crossMat);
  crossH.position.set(0, 4.95, 2.45);
  const crossV = new THREE.Mesh(crossVGeo, crossMat);
  crossV.position.set(0, 4.95, 2.45);

  g.add(base, body, cap, windows, porch, hvac, crossH, crossV);
  return g;
}

function buildSolarArrayModel(
  solarTex: THREE.CanvasTexture,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.3,
    metalness: 0.8,
  });
  const panelMat = new THREE.MeshStandardMaterial({
    map: solarTex,
    color: 0xffffff,
    roughness: 0.18,
    metalness: 0.65,
  });
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.3,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.9,
    metalness: 0.05,
  });
  disposables.push(frameMat, panelMat, cabinMat, padMat);

  const padGeo = new THREE.BoxGeometry(10.5, 0.2, 8.2);
  const panelGeo = new THREE.BoxGeometry(3.8, 0.12, 1.9);
  const postGeo = new THREE.CylinderGeometry(0.09, 0.11, 1.1, 8);
  const cabinGeo = new THREE.BoxGeometry(2.2, 2.0, 2.2);
  disposables.push(padGeo, panelGeo, postGeo, cabinGeo);

  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.y = 0.1;
  g.add(pad);

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 2; col++) {
      const px = -2.3 + col * 4.4;
      const pz = -2.4 + row * 2.4;
      const post = new THREE.Mesh(postGeo, frameMat);
      post.position.set(px, 0.65, pz);
      const panel = new THREE.Mesh(panelGeo, panelMat);
      panel.position.set(px, 1.25, pz);
      panel.rotation.x = 0.42;
      g.add(post, panel);
    }
  }

  const cabin = new THREE.Mesh(cabinGeo, cabinMat);
  cabin.position.set(4.1, 1.1, 2.6);
  g.add(cabin);

  return g;
}

function buildCivicHubModel(
  windowMat: THREE.MeshStandardMaterial,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xd6d3d1,
    roughness: 0.8,
    metalness: 0.05,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x0e7490,
    roughness: 0.35,
    metalness: 0.45,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.85,
  });
  disposables.push(stoneMat, roofMat, metalMat);

  const baseGeo = new THREE.CylinderGeometry(4.2, 4.6, 0.6, 8);
  const hallGeo = new THREE.CylinderGeometry(3.4, 3.6, 3.2, 8);
  const winBandGeo = new THREE.CylinderGeometry(3.52, 3.52, 1.1, 8);
  const canopyGeo = new THREE.ConeGeometry(4.3, 1.5, 8);
  const mastGeo = new THREE.CylinderGeometry(0.08, 0.14, 3.2, 8);
  const dishGeo = new THREE.SphereGeometry(0.55, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  disposables.push(baseGeo, hallGeo, winBandGeo, canopyGeo, mastGeo, dishGeo);

  const base = new THREE.Mesh(baseGeo, stoneMat);
  base.position.y = 0.3;
  const hall = new THREE.Mesh(hallGeo, stoneMat);
  hall.position.y = 2.2;
  const winBand = new THREE.Mesh(winBandGeo, windowMat);
  winBand.position.y = 2.4;
  const canopy = new THREE.Mesh(canopyGeo, roofMat);
  canopy.position.y = 4.55;
  const mast = new THREE.Mesh(mastGeo, metalMat);
  mast.position.y = 6.2;
  const dish = new THREE.Mesh(dishGeo, metalMat);
  dish.position.set(0.35, 6.8, 0);
  dish.rotation.z = -Math.PI / 3;

  g.add(base, hall, winBand, canopy, mast, dish);
  return g;
}

function buildPondAndFilterModel(
  waterTex: THREE.CanvasTexture,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const bankMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.88,
    metalness: 0.05,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    color: 0xffffff,
    roughness: 0.12,
    metalness: 0.35,
  });
  const pumpMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.72,
    metalness: 0.15,
  });
  disposables.push(bankMat, waterMat, pumpMat);

  const bankGeo = new THREE.CylinderGeometry(4.8, 5.4, 0.55, 18);
  const pondGeo = new THREE.CylinderGeometry(4.1, 4.1, 0.18, 18);
  const filterBasinGeo = new THREE.BoxGeometry(3.2, 1.3, 2.4);
  const pumpHouseGeo = new THREE.BoxGeometry(2.2, 2.2, 2.2);
  const pumpRoofGeo = new THREE.ConeGeometry(1.9, 0.8, 4);
  pumpRoofGeo.rotateY(Math.PI / 4);
  disposables.push(bankGeo, pondGeo, filterBasinGeo, pumpHouseGeo, pumpRoofGeo);

  const bank = new THREE.Mesh(bankGeo, bankMat);
  bank.position.y = 0.28;
  const pond = new THREE.Mesh(pondGeo, waterMat);
  pond.position.y = 0.52;
  const basin = new THREE.Mesh(filterBasinGeo, bankMat);
  basin.position.set(-4.2, 0.65, 2.6);
  const house = new THREE.Mesh(pumpHouseGeo, pumpMat);
  house.position.set(-4.2, 1.1, -1.8);
  const roof = new THREE.Mesh(pumpRoofGeo, bankMat);
  roof.position.set(-4.2, 2.6, -1.8);

  g.add(bank, pond, basin, house, roof);
  return g;
}

function buildHouseUnit(
  wallColor: number,
  roofColor: number,
  windowMat: THREE.MeshStandardMaterial,
  hasSolarRooftop: boolean,
  solarTex: THREE.CanvasTexture,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.84 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.62 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.72 });
  disposables.push(plinthMat, wallMat, roofMat, doorMat);

  const plinthGeo = new THREE.BoxGeometry(3.4, 0.3, 2.9);
  const bodyGeo = new THREE.BoxGeometry(3.0, 2.1, 2.5);
  const roofGeo = new THREE.ConeGeometry(2.55, 1.25, 4);
  roofGeo.rotateY(Math.PI / 4);
  const doorGeo = new THREE.BoxGeometry(0.65, 1.2, 0.12);
  const winGeo = new THREE.BoxGeometry(0.75, 0.55, 0.12);
  disposables.push(plinthGeo, bodyGeo, roofGeo, doorGeo, winGeo);

  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = 0.15;
  const body = new THREE.Mesh(bodyGeo, wallMat);
  body.position.y = 1.35;
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 3.02;
  const door = new THREE.Mesh(doorGeo, doorMat);
  door.position.set(-0.55, 0.9, 1.26);
  const win = new THREE.Mesh(winGeo, windowMat);
  win.position.set(0.65, 1.45, 1.26);
  g.add(plinth, body, roof, door, win);

  if (hasSolarRooftop) {
    const pvMat = new THREE.MeshStandardMaterial({
      map: solarTex,
      color: 0xffffff,
      roughness: 0.2,
      metalness: 0.55,
    });
    const pvGeo = new THREE.BoxGeometry(1.3, 0.08, 0.8);
    disposables.push(pvMat, pvGeo);
    const pv = new THREE.Mesh(pvGeo, pvMat);
    pv.position.set(0, 3.12, 0.55);
    pv.rotation.x = 0.52;
    g.add(pv);
  }

  return g;
}

function buildResidentialCluster(
  windowMat: THREE.MeshStandardMaterial,
  solarTex: THREE.CanvasTexture,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const specs: Array<[number, number, number, number, number, boolean]> = [
    [-3.2, -2.5, 0.08, 0xe8dcc8, 0xa84c32, true],
    [1.8, -2.2, -0.05, 0xdce3ec, 0x3b667d, false],
    [-2.8, 2.4, 0.12, 0xe5d6c3, 0x9b5538, true],
    [2.2, 2.6, -0.08, 0xd9e5df, 0x2e6f68, true],
  ];
  for (const [x, z, rot, wc, rc, solar] of specs) {
    const h = buildHouseUnit(wc, rc, windowMat, solar, solarTex, disposables);
    h.position.set(x, 0, z);
    h.rotation.y = rot;
    g.add(h);
  }
  return g;
}

function buildAgriculturalFieldsModel(
  fieldTex: THREE.CanvasTexture,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const cropMat = new THREE.MeshStandardMaterial({
    map: fieldTex,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
  });
  const bundMat = new THREE.MeshStandardMaterial({ color: 0x5c4b37, roughness: 0.95 });
  const shedMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65 });
  disposables.push(cropMat, bundMat, shedMat);

  const plotGeo = new THREE.BoxGeometry(11.5, 0.16, 5.2);
  const shedGeo = new THREE.BoxGeometry(2.0, 1.7, 1.8);
  const roofGeo = new THREE.BoxGeometry(2.3, 0.15, 2.1);
  disposables.push(plotGeo, shedGeo, roofGeo);

  const plot1 = new THREE.Mesh(plotGeo, cropMat);
  plot1.position.set(-4.2, 0.08, 0);
  const plot2 = new THREE.Mesh(plotGeo, cropMat);
  plot2.position.set(8.2, 0.08, 0);
  const canal = new THREE.Mesh(new THREE.BoxGeometry(24, 0.12, 0.8), bundMat);
  canal.position.set(2, 0.09, 3.1);
  disposables.push(canal.geometry);

  const shed = new THREE.Mesh(shedGeo, shedMat);
  shed.position.set(2.0, 0.85, -1.6);
  const roof = new THREE.Mesh(roofGeo, bundMat);
  roof.position.set(2.0, 1.78, -1.6);

  g.add(plot1, plot2, canal, shed, roof);
  return g;
}

function buildGenericFacilityModel(
  windowMat: THREE.MeshStandardMaterial,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.38, metalness: 0.4 });
  disposables.push(bodyMat, roofMat);

  const baseGeo = new THREE.BoxGeometry(4.2, 0.35, 3.6);
  const bodyGeo = new THREE.BoxGeometry(3.6, 2.4, 3.0);
  const roofGeo = new THREE.BoxGeometry(4.0, 0.32, 3.4);
  const winGeo = new THREE.BoxGeometry(2.6, 0.9, 3.08);
  disposables.push(baseGeo, bodyGeo, roofGeo, winGeo);

  const base = new THREE.Mesh(baseGeo, roofMat);
  base.position.y = 0.18;
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 1.55;
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 2.9;
  const win = new THREE.Mesh(winGeo, windowMat);
  win.position.y = 1.65;
  g.add(base, body, roof, win);
  return g;
}

export function buildDigitalVillageScene(
  assets: InfrastructureAsset[],
  maxAnisotropy: number,
): BuiltVillageScene {
  const root = new THREE.Group();
  const clickTargets: THREE.Object3D[] = [];
  const handles = new Map<number, SceneAssetHandle>();
  const disposables: Array<{ dispose: () => void }> = [];
  const streetLampMaterials: THREE.MeshStandardMaterial[] = [];
  const windowMaterials: THREE.MeshStandardMaterial[] = [];

  const groundTex = makeGroundTexture(maxAnisotropy);
  const roadTex = makeRoadTexture(maxAnisotropy);
  const solarTex = makeSolarTexture(maxAnisotropy);
  const fieldTex = makeFieldTexture(maxAnisotropy);
  const waterTex = makeWaterTexture(maxAnisotropy);
  disposables.push(groundTex, roadTex, solarTex, fieldTex, waterTex);

  // Extended natural terrain plane (outdoor perimeter with horizon fog, never boxed walls)
  const terrainGeo = new THREE.PlaneGeometry(260, 260, 1, 1);
  terrainGeo.rotateX(-Math.PI / 2);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0.02,
  });
  disposables.push(terrainGeo, terrainMat);
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  root.add(terrain);

  // Shared emissive window & lamp materials (updated by Day/Dusk toggle)
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.16,
    metalness: 0.72,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.45,
  });
  windowMaterials.push(windowMat);
  disposables.push(windowMat);

  // Main Cross-Roads (elevated y = 0.04 to eliminate Z-fighting)
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.06,
  });
  const roadNSGeo = new THREE.BoxGeometry(4.4, 0.08, 68);
  const roadEWGeo = new THREE.BoxGeometry(68, 0.08, 4.4);
  const plazaGeo = new THREE.CylinderGeometry(5.8, 6.0, 0.1, 24);
  const plazaMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 });
  disposables.push(roadMat, roadNSGeo, roadEWGeo, plazaGeo, plazaMat);

  const roadNS = new THREE.Mesh(roadNSGeo, roadMat);
  roadNS.position.set(0, 0.04, 2);
  roadNS.receiveShadow = true;
  const roadEW = new THREE.Mesh(roadEWGeo, roadMat);
  roadEW.position.set(0, 0.05, 4);
  roadEW.receiveShadow = true;
  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.set(0, 0.06, 4);
  plaza.receiveShadow = true;
  root.add(roadNS, roadEW, plaza);

  // Additional neighborhood vernacular houses (background village fabric)
  const bgHouses: Array<[number, number, number, number, number, boolean]> = [
    [-19, -4, 0.0, 0xdcd5c9, 0x8b4a33, false],
    [-23, 2, Math.PI / 2, 0xd8e0e8, 0x375f78, true],
    [12, 16, Math.PI, 0xe7d9c7, 0x9b5038, false],
    [7, 19, Math.PI, 0xdbe3dc, 0x356b64, true],
    [-6, 17, 0.15, 0xe2d5c4, 0x8e4c36, true],
  ];
  for (const [x, z, rot, wc, rc, sol] of bgHouses) {
    const h = buildHouseUnit(wc, rc, windowMat, sol, solarTex, disposables);
    h.position.set(x, 0, z);
    h.rotation.y = rot;
    h.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    root.add(h);
  }

  // Smart Solar Streetlights along main avenues
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.32,
    metalness: 0.82,
  });
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  streetLampMaterials.push(lampHeadMat);
  disposables.push(poleMat, lampHeadMat);

  const poleGeo = new THREE.CylinderGeometry(0.08, 0.13, 4.4, 8);
  const armGeo = new THREE.BoxGeometry(1.1, 0.08, 0.1);
  const bulbGeo = new THREE.BoxGeometry(0.45, 0.1, 0.24);
  disposables.push(poleGeo, armGeo, bulbGeo);

  const lampCoords: Array<[number, number, number]> = [
    [3.0, -18, Math.PI],
    [3.0, -8, Math.PI],
    [-3.0, 12, 0],
    [-3.0, 22, 0],
    [-16, 1.2, Math.PI / 2],
    [14, 1.2, Math.PI / 2],
    [22, 6.8, -Math.PI / 2],
    [-10, 6.8, -Math.PI / 2],
  ];

  const streetlightGroup = new THREE.Group();
  for (const [lx, lz, rotY] of lampCoords) {
    const unit = new THREE.Group();
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 2.2;
    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(0.5, 4.35, 0);
    const bulb = new THREE.Mesh(bulbGeo, lampHeadMat);
    bulb.position.set(0.9, 4.25, 0);
    unit.add(pole, arm, bulb);
    unit.position.set(lx, 0, lz);
    unit.rotation.y = rotY;
    streetlightGroup.add(unit);
  }
  root.add(streetlightGroup);

  // Instanced Perimeter Tree Grove (trunk + layered canopy with scale & tint variation)
  const treePositions: Array<[number, number, number]> = [];
  for (let i = 0; i < 42; i++) {
    const angle = (i / 42) * Math.PI * 2;
    const radius = 34 + ((i * 7) % 16);
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    if (Math.abs(tx) < 4.5 || Math.abs(tz - 4) < 4.5) continue; // Keep road corridors open
    treePositions.push([tx, tz, 0.85 + ((i * 13) % 30) / 100]);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 2.2, 7);
  const canopyGeo = new THREE.DodecahedronGeometry(1.45, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  disposables.push(trunkGeo, canopyGeo, trunkMat, canopyMat);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();
  const leafPalette = [0x26593a, 0x2f6d44, 0x1f4e34, 0x3b7a4a];

  treePositions.forEach(([tx, tz, scale], idx) => {
    dummy.position.set(tx, 1.1 * scale, tz);
    dummy.scale.set(scale, scale, scale);
    dummy.rotation.y = idx * 0.7;
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx, 2.75 * scale, tz);
    dummy.scale.set(scale * 1.05, scale * 1.15, scale * 1.05);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(idx, dummy.matrix);

    tintColor.setHex(leafPalette[idx % leafPalette.length]);
    canopyInst.setColorAt(idx, tintColor);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  root.add(trunkInst, canopyInst);

  // Interactive Village Infrastructure Assets mapped from SQLite records
  for (const asset of assets) {
    let model: THREE.Group;
    let ringRadius = 4.6;
    let camOffset = new THREE.Vector3(14, 12, 16);

    if (asset.code === 'WTR-01' || (asset.category === 'water' && asset.name.toLowerCase().includes('tank'))) {
      model = buildWaterTankModel(disposables);
      ringRadius = 4.2;
      camOffset = new THREE.Vector3(13, 13, 14);
    } else if (asset.code === 'WTR-02' || asset.category === 'water') {
      model = buildPondAndFilterModel(waterTex, disposables);
      ringRadius = 6.2;
      camOffset = new THREE.Vector3(14, 11, 16);
    } else if (asset.category === 'education') {
      model = buildSchoolModel(windowMat, solarTex, disposables);
      ringRadius = 6.2;
      camOffset = new THREE.Vector3(15, 11, 16);
    } else if (asset.category === 'healthcare') {
      model = buildHospitalModel(windowMat, disposables);
      ringRadius = 5.6;
      camOffset = new THREE.Vector3(14, 10, 15);
    } else if (asset.code === 'ENG-01' || (asset.category === 'energy' && asset.name.toLowerCase().includes('solar'))) {
      model = buildSolarArrayModel(solarTex, disposables);
      ringRadius = 6.5;
      camOffset = new THREE.Vector3(15, 10, 16);
    } else if (asset.category === 'civic') {
      model = buildCivicHubModel(windowMat, disposables);
      ringRadius = 5.4;
      camOffset = new THREE.Vector3(13, 10, 15);
    } else if (asset.category === 'housing') {
      model = buildResidentialCluster(windowMat, solarTex, disposables);
      ringRadius = 6.5;
      camOffset = new THREE.Vector3(15, 11, 16);
    } else if (asset.category === 'agriculture') {
      model = buildAgriculturalFieldsModel(fieldTex, disposables);
      ringRadius = 7.4;
      camOffset = new THREE.Vector3(16, 13, 18);
    } else if (asset.category === 'roads' || asset.code === 'ENG-02') {
      // Dedicated roadside inspection kiosk/marker on the corridor
      model = buildGenericFacilityModel(windowMat, disposables);
      model.scale.set(0.75, 0.75, 0.75);
      ringRadius = 3.2;
      camOffset = new THREE.Vector3(11, 9, 13);
    } else {
      model = buildGenericFacilityModel(windowMat, disposables);
      ringRadius = 3.8;
    }

    const holder = new THREE.Group();
    holder.position.set(asset.sceneX, 0, asset.sceneZ);
    holder.add(model);

    const ringColor = CONDITION_HEX[asset.condition] ?? 0x06b6d4;
    const ringMesh = buildStatusRing(ringRadius, ringColor, disposables);
    holder.add(ringMesh);

    tagInteractive(model, asset.id, clickTargets);
    ringMesh.userData.assetId = asset.id;
    clickTargets.push(ringMesh);

    root.add(holder);

    handles.set(asset.id, {
      assetId: asset.id,
      group: holder,
      ringMesh,
      focusPoint: new THREE.Vector3(asset.sceneX, 2.2, asset.sceneZ),
      cameraOffset: camOffset,
      isCritical: asset.condition === 'Critical' || asset.priority === 'Urgent',
    });
  }

  return {
    root,
    clickTargets,
    handles,
    streetLampMaterials,
    windowMaterials,
    disposables,
  };
}
