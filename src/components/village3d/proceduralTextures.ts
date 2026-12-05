import * as THREE from 'three';

export interface VillageTextureSet {
  meadowGrass: THREE.CanvasTexture;
  asphaltMain: THREE.CanvasTexture;
  asphaltRes: THREE.CanvasTexture;
  concreteSidewalk: THREE.CanvasTexture;
  terracottaRoof: THREE.CanvasTexture;
  slateRoof: THREE.CanvasTexture;
  solarPanel: THREE.CanvasTexture;
  farmEmerald: THREE.CanvasTexture;
  farmLime: THREE.CanvasTexture;
  farmWheat: THREE.CanvasTexture;
  farmOrchard: THREE.CanvasTexture;
  sportsCourt: THREE.CanvasTexture;
  waterSurface: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  entranceSign: THREE.CanvasTexture;
  hospitalSign: THREE.CanvasTexture;
  schoolSign: THREE.CanvasTexture;
  panchayatSign: THREE.CanvasTexture;
  disposeAll: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function buildMeadowTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#6E9157';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle organic meadow tonal variation (architectural landscape model feel)
  let s = 1337;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = 0; i < 650; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 10 + rand() * 34;
    const shade = rand();
    ctx.fillStyle =
      shade > 0.65
        ? 'rgba(128, 162, 96, 0.22)'
        : shade > 0.3
          ? 'rgba(84, 118, 64, 0.2)'
          : 'rgba(104, 138, 80, 0.18)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fine subtle grass grain
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(20,38,18,0.06)';
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }
  return finalizeTexture(c, anisotropy, 18, 18);
}

function buildAsphaltTexture(anisotropy: number, withCenterLine: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = withCenterLine ? '#393F48' : '#434A54';
  ctx.fillRect(0, 0, 256, 256);

  let s = withCenterLine ? 901 : 407;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = 0; i < 1800; i++) {
    const shade = 44 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 7})`;
    ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }

  if (withCenterLine) {
    // Edge white shoulder lines
    ctx.fillStyle = 'rgba(226, 232, 240, 0.52)';
    ctx.fillRect(10, 0, 4, 256);
    ctx.fillRect(242, 0, 4, 256);

    // Crisp dashed road centerline
    ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
    ctx.fillRect(125, 22, 6, 86);
    ctx.fillRect(125, 150, 6, 86);
  } else {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
    ctx.fillRect(8, 0, 3, 256);
    ctx.fillRect(245, 0, 3, 256);
  }

  const tex = finalizeTexture(c, anisotropy, 1, 1);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildConcreteSidewalkTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#CFCBC1';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(120, 116, 108, 0.35)';
  ctx.lineWidth = 2;
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  const tex = finalizeTexture(c, anisotropy, 1, 1);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildRoofTileTexture(
  anisotropy: number,
  baseColor: string,
  grooveColor: string,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 24) {
    ctx.fillStyle = grooveColor;
    ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, y + 3, 256, 2);
  }
  for (let x = 0; x < 256; x += 22) {
    ctx.fillStyle = 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, 0, 2, 256);
  }
  return finalizeTexture(c, anisotropy, 2.5, 2.5);
}

function buildSolarTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#142C56';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle crystalline cell sheen
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, 'rgba(56, 132, 224, 0.25)');
  grad.addColorStop(0.5, 'rgba(20, 48, 96, 0.05)');
  grad.addColorStop(1, 'rgba(96, 165, 250, 0.2)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Silver photovoltaic grid lines
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }
  for (let j = 0; j <= 256; j += 64) {
    ctx.beginPath();
    ctx.moveTo(0, j);
    ctx.lineTo(256, j);
    ctx.stroke();
  }

  // Aluminum outer frame
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 10;
  ctx.strokeRect(0, 0, 256, 256);

  return finalizeTexture(c, anisotropy, 2, 1);
}

function buildFarmTexture(
  anisotropy: number,
  cropColor: string,
  soilColor: string,
  highlightColor: string,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = soilColor;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = cropColor;
    ctx.fillRect(0, y + 3, 256, 10);
    ctx.fillStyle = highlightColor;
    ctx.fillRect(0, y + 5, 256, 3);
  }
  return finalizeTexture(c, anisotropy, 3, 3);
}

function buildSportsCourtTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // Terracotta apron
  ctx.fillStyle = '#A8624B';
  ctx.fillRect(0, 0, 512, 512);

  // Inner sage-teal sport surface
  ctx.fillStyle = '#3C7A75';
  ctx.fillRect(46, 46, 420, 420);

  // Crisp court markings
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 5;
  ctx.strokeRect(56, 56, 400, 400);

  // Center line & circle
  ctx.beginPath();
  ctx.moveTo(56, 256);
  ctx.lineTo(456, 256);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(256, 256, 46, 0, Math.PI * 2);
  ctx.stroke();

  // Top & Bottom basketball keys
  ctx.fillStyle = '#B86B4B';
  ctx.fillRect(196, 56, 120, 96);
  ctx.strokeRect(196, 56, 120, 96);
  ctx.fillRect(196, 360, 120, 96);
  ctx.strokeRect(196, 360, 120, 96);

  ctx.beginPath();
  ctx.arc(256, 152, 40, 0, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 360, 40, Math.PI, Math.PI * 2);
  ctx.stroke();

  return finalizeTexture(c, anisotropy, 1, 1);
}

function buildWaterSurfaceTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#2B88B8');
  grad.addColorStop(0.5, '#389CC8');
  grad.addColorStop(1, '#2579A6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(224, 242, 254, 0.24)';
  ctx.lineWidth = 2;
  for (let y = 16; y < 256; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(64, y - 6, 192, y + 6, 256, y);
    ctx.stroke();
  }
  return finalizeTexture(c, anisotropy, 2, 2);
}

function buildContactShadowTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.36)');
  grad.addColorStop(0.65, 'rgba(15, 23, 42, 0.18)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return finalizeTexture(c, anisotropy, 1, 1);
}

function buildSignTexture(
  anisotropy: number,
  title: string,
  subtitle: string,
  bgColor: string,
  textColor: string,
  accentColor: string,
  withMedicalCross = false,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 128);

  // Subtle architectural border
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 502, 118);

  if (withMedicalCross) {
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(30, 44, 52, 18);
    ctx.fillRect(47, 27, 18, 52);
  }

  ctx.fillStyle = textColor;
  ctx.textAlign = withMedicalCross ? 'left' : 'center';
  ctx.font = '700 30px "Outfit", "DM Sans", sans-serif';
  ctx.fillText(title, withMedicalCross ? 102 : 256, 62);

  ctx.fillStyle = accentColor;
  ctx.font = '600 18px "DM Sans", sans-serif';
  ctx.fillText(subtitle, withMedicalCross ? 102 : 256, 94);

  return finalizeTexture(c, anisotropy, 1, 1);
}

export function createVillageTextureSet(anisotropy: number): VillageTextureSet {
  const meadowGrass = buildMeadowTexture(anisotropy);
  const asphaltMain = buildAsphaltTexture(anisotropy, true);
  const asphaltRes = buildAsphaltTexture(anisotropy, false);
  const concreteSidewalk = buildConcreteSidewalkTexture(anisotropy);
  const terracottaRoof = buildRoofTileTexture(anisotropy, '#B45A3C', '#8C3F27');
  const slateRoof = buildRoofTileTexture(anisotropy, '#4B5968', '#334155');
  const solarPanel = buildSolarTexture(anisotropy);
  const farmEmerald = buildFarmTexture(anisotropy, '#4F7E42', '#6B583E', '#679B54');
  const farmLime = buildFarmTexture(anisotropy, '#6F9848', '#756244', '#8AB45E');
  const farmWheat = buildFarmTexture(anisotropy, '#B79C52', '#7E6A46', '#D1B86B');
  const farmOrchard = buildFarmTexture(anisotropy, '#436E3F', '#5E6E46', '#56854F');
  const sportsCourt = buildSportsCourtTexture(anisotropy);
  const waterSurface = buildWaterSurfaceTexture(anisotropy);
  const contactShadow = buildContactShadowTexture(anisotropy);
  const entranceSign = buildSignTexture(
    anisotropy,
    'SUNDARPUR SMART VILLAGE',
    'DIGITAL TWIN MASTER PLAN',
    '#1B314A',
    '#F8FAFC',
    '#E2B765',
  );
  const hospitalSign = buildSignTexture(
    anisotropy,
    'PRIMARY HEALTH CENTER',
    '24x7 OPD · TELEMEDICINE · EMERGENCY',
    '#F8FAFC',
    '#0F172A',
    '#0E7490',
    true,
  );
  const schoolSign = buildSignTexture(
    anisotropy,
    'SUNDARPUR SMART SCHOOL',
    'PRIMARY & HIGH SCHOOL CAMPUS',
    '#1E3A5F',
    '#F8FAFC',
    '#93C5FD',
  );
  const panchayatSign = buildSignTexture(
    anisotropy,
    'GRAM PANCHAYAT HUB',
    'CIVIC GOVERNANCE & DIGITAL TWIN',
    '#2C3E50',
    '#F8FAFC',
    '#D9A75A',
  );

  const all: THREE.Texture[] = [
    meadowGrass,
    asphaltMain,
    asphaltRes,
    concreteSidewalk,
    terracottaRoof,
    slateRoof,
    solarPanel,
    farmEmerald,
    farmLime,
    farmWheat,
    farmOrchard,
    sportsCourt,
    waterSurface,
    contactShadow,
    entranceSign,
    hospitalSign,
    schoolSign,
    panchayatSign,
  ];

  return {
    meadowGrass,
    asphaltMain,
    asphaltRes,
    concreteSidewalk,
    terracottaRoof,
    slateRoof,
    solarPanel,
    farmEmerald,
    farmLime,
    farmWheat,
    farmOrchard,
    sportsCourt,
    waterSurface,
    contactShadow,
    entranceSign,
    hospitalSign,
    schoolSign,
    panchayatSign,
    disposeAll: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
