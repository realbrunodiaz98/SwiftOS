// SwiftOS Centralized Reactive State + localStorage Persistence

const STORAGE_KEY = 'swiftos_state_v1';

export const PAINT_PRESETS = [
  { id: 'factory_grey', name: 'Gris Agencia', color: '#6b7482', finish: 'gloss' },
  { id: 'liquid_chrome', name: 'Cromo Líquido', color: '#c4cddb', finish: 'chrome' },
  { id: 'chameleon', name: 'Camaleón', color: '#3b6dff', finish: 'chameleon' },
  { id: 'stealth_matte', name: 'Negro Mate', color: '#181b21', finish: 'matte' },
  { id: 'pearl_white', name: 'Blanco Perla', color: '#e6eaf2', finish: 'gloss' },
  { id: 'suzuki_red', name: 'Rojo Sport', color: '#d41324', finish: 'gloss' },
  { id: 'electric_blue', name: 'Azul Eléctrico', color: '#1658e8', finish: 'gloss' },
  { id: 'champion_yellow', name: 'Amarillo Rally', color: '#e5b206', finish: 'gloss' },
  { id: 'emerald_green', name: 'Verde Esmeralda', color: '#0d7a54', finish: 'gloss' },
  { id: 'sunset_orange', name: 'Naranja Sunset', color: '#f05a1a', finish: 'gloss' },
  { id: 'midnight_purple', name: 'Morado Midnight', color: '#6d28d9', finish: 'gloss' },
  { id: 'sakura_pink', name: 'Rosa Neón', color: '#ec4899', finish: 'gloss' }
];

export const WRAP_OPTIONS = [
  { id: 'none', name: 'Limpio' },
  { id: 'contrast_roof', name: 'Techo Negro' },
  { id: 'cruisin', name: "Cruisin' 95" },
  { id: 'comic_gti', name: 'Cómic GTI' }
];

export const TIRE_OPTIONS = [
  { id: 'black', name: 'Negras' },
  { id: 'whiteline', name: 'Línea Blanca' },
  { id: 'whitewall', name: 'Cara Blanca' }
];

export const INTERIOR_OPTIONS = [
  { id: 'black', name: 'Negro', color: '#1a1e26', seatColor: '#14171e', roughness: 0.64 },
  { id: 'white', name: 'Blanco', color: '#f1f4fa', seatColor: '#eceff6', roughness: 0.54 },
  { id: 'tan', name: 'Camel', color: '#b87338', seatColor: '#b06a32', roughness: 0.54 },
  { id: 'red', name: 'Rojo', color: '#b51727', seatColor: '#a81523', roughness: 0.56 },
  { id: 'navy', name: 'Azul', color: '#21427a', seatColor: '#1b386b', roughness: 0.58 },
  { id: 'cream', name: 'Crema', color: '#dfd2bc', seatColor: '#ddd0ba', roughness: 0.56 }
];

export const GLASS_OPTIONS = [
  { id: 'clear', name: 'Cristal' },
  { id: 'tinted', name: 'Polarizado' }
];

export const GLASS_TINT_OPTIONS = [
  { id: 'dark', name: 'Negro', swatch: '#181c26', color: '#0a0f18', opacity: 0.78 },
  { id: 'red', name: 'Rojo', swatch: '#c81e30', color: '#7a121d', opacity: 0.72 },
  { id: 'blue', name: 'Azul', swatch: '#2563eb', color: '#113478', opacity: 0.72 },
  { id: 'green', name: 'Verde', swatch: '#0d9488', color: '#0c4a46', opacity: 0.72 },
  { id: 'purple', name: 'Morado', swatch: '#9333ea', color: '#4a1675', opacity: 0.72 },
  { id: 'gold', name: 'Ámbar', swatch: '#d97706', color: '#6b3e08', opacity: 0.70 }
];

export const HEADLIGHT_TONES = [
  { id: 'ice', name: 'Blanco Hielo', swatch: '#eef6ff', color: '#eef6ff', emissive: '#dceeff', beam: '#dcecff' },
  { id: 'warm', name: 'Cálido', swatch: '#ffe7ad', color: '#fff1cc', emissive: '#ffe099', beam: '#ffe4a8' },
  { id: 'xenon', name: 'Azul Xenón', swatch: '#60b4ff', color: '#7cc4ff', emissive: '#4da8ff', beam: '#5eb4ff' },
  { id: 'jdm', name: 'Amarillo JDM', swatch: '#ffd426', color: '#ffd83b', emissive: '#ffc400', beam: '#ffd024' },
  { id: 'purple', name: 'Violeta', swatch: '#c084fc', color: '#c88cff', emissive: '#a855f7', beam: '#b874ff' }
];

export const FOG_TONES = [
  { id: 'white', name: 'Blanco LED', swatch: '#f4f9ff', color: '#f4f9ff', halo: '#eef6ff' },
  { id: 'jdm', name: 'Amarillo JDM', swatch: '#ffd426', color: '#ffd82e', halo: '#ffc400' },
  { id: 'amber', name: 'Ámbar', swatch: '#ff8c1a', color: '#ff9426', halo: '#ff7700' },
  { id: 'blue', name: 'Azul Hielo', swatch: '#60b4ff', color: '#78c2ff', halo: '#3b9eff' },
  { id: 'red', name: 'Rojo', swatch: '#ff3b4e', color: '#ff4757', halo: '#ff1e36' }
];

export const RIM_STYLE_OPTIONS = [
  { id: 'ysport', name: 'Y-Sport' },
  { id: 'aero', name: 'Aero M3' },
  { id: 'star5', name: '5-Star' },
  { id: 'mesh', name: 'Mesh' },
  { id: 'classic', name: 'Clásico' }
];

export const RIM_OPTIONS = [
  { id: 'silver', name: 'Plata', color: '#d4dce8', metalness: 0.88, roughness: 0.18 },
  { id: 'black', name: 'Negro', color: '#1e222b', metalness: 0.72, roughness: 0.24 },
  { id: 'bronze', name: 'Bronce', color: '#a87d48', metalness: 0.85, roughness: 0.22 },
  { id: 'chrome', name: 'Cromo', color: '#f0f5ff', metalness: 1.0, roughness: 0.05 },
  { id: 'red', name: 'Rojo', color: '#b51422', metalness: 0.72, roughness: 0.20 }
];

// Default K12B (2015 Suzuki Swift 1.2) Preventive Maintenance Schedule
const DEFAULT_MAINTENANCE = [
  {
    id: 'oil',
    name: 'Aceite de Motor (5W-30 / 0W-20) + Filtro',
    intervalKm: 5000,
    lastDoneKm: 112000,
    obdLink: 'Temperatura y carga del motor',
    note: 'Recomendado cada 5,000 km en tráfico de ciudad'
  },
  {
    id: 'air_filter',
    name: 'Filtro de Aire Motor K12B',
    intervalKm: 15000,
    lastDoneKm: 105000,
    obdLink: 'Afecta mezcla LTFT / consumo',
    note: 'Revisar antes si manejas en terracería o polvo'
  },
  {
    id: 'spark_plugs',
    name: 'Bujías Iridio (NGK KR6AI / IKR6G11)',
    intervalKm: 40000,
    lastDoneKm: 95000,
    obdLink: 'Afecta STFT/LTFT y suavidad de ralentí',
    note: 'Las 4 bujías del K12B mantienen el torque y consumo óptimos'
  },
  {
    id: 'coolant',
    name: 'Refrigerante (Larga Vida Suzuki)',
    intervalKm: 40000,
    lastDoneKm: 90000,
    obdLink: 'Monitoreado en vivo por PID Temp °C',
    note: 'Mantener entre 85°C y 95°C en operación normal'
  },
  {
    id: 'brakes',
    name: 'Pastillas y Fluido de Frenos (DOT 4)',
    intervalKm: 20000,
    lastDoneKm: 102000,
    obdLink: 'Seguridad en pendientes de Guatemala',
    note: 'Purgar fluido cada 2 años por humedad'
  },
  {
    id: 'tires',
    name: 'Rotación y Alineación de Llantas',
    intervalKm: 10000,
    lastDoneKm: 108000,
    obdLink: 'Estabilidad y eficiencia',
    note: 'Presión típica Swift: 33 PSI adelante / 30 PSI atrás'
  },
  {
    id: 'battery',
    name: 'Batería 12V y Alternador',
    intervalKm: 50000,
    lastDoneKm: 88000,
    obdLink: 'Monitoreado en vivo por PID Voltaje (V)',
    note: 'Sano: 12.4V apagado / 13.6V–14.4V encendido'
  }
];

function createDefaultPersisted() {
  return {
    toybox: {
      presetId: 'liquid_chrome',
      color: '#c4cddb',
      finish: 'chrome', // gloss | matte | chrome | chameleon
      wrap: 'contrast_roof',
      rimStyleId: 'ysport', // ysport | aero | star5 | mesh | classic
      rimId: 'black',
      tireId: 'black', // black | whiteline | whitewall
      interiorId: 'white', // black | white | tan | red | navy | cream
      glassId: 'tinted', // clear | tinted
      glassTintId: 'dark', // dark | red | blue | green | purple | gold
      headlightToneId: 'ice', // ice | warm | xenon | jdm | purple
      fogToneId: 'white', // white | jdm | amber | blue | red
      blackMirrors: true,
      blackHandles: true,
      headlightsOn: true,
      plate: 'P-SWIFT'
    },
    settings: {
      showSpeedometer: true,
      autoSimplify: true,
      brakeSensitivity: 3, // 1 (low) to 5 (high)
      pitchOffsetDeg: 0,
      accelLonOffset: 0,
      mountCalibrated: false,
      odoCalibrationPct: 0, // -8% to +8% fine-tuning vs Suzuki Swift cluster
      showAmbientMap: true,
      mapZoomLevel: 1, // 0 = Lejos (z14), 1 = Normal (z15), 2 = Cerca (z15 x1.55)
      lastLat: 14.580,
      lastLon: -90.575
    },
    maintenance: {
      odometerKm: 115200,
      items: DEFAULT_MAINTENANCE
    },
    trips: {
      currentDriveKm: 0,
      currentDriveSec: 0,
      currentDriveStartTs: null,
      lastMovementTs: null,
      tripBKm: 0,
      lastFuelOdoKm: 114950,
      lastFuelGallons: 7.2,
      lastFuelKmPerGal: 48.5,
      showCard: true
    }
  };
}

function loadPersisted() {
  const defaults = createDefaultPersisted();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const mergedToybox = { ...defaults.toybox, ...(parsed.toybox || {}) };
    if (!['none', 'contrast_roof', 'cruisin', 'comic_gti'].includes(mergedToybox.wrap)) {
      mergedToybox.wrap = 'contrast_roof';
    }
    // Migrate legacy glassId === 'red' cleanly to Polarizado + Rojo
    if (mergedToybox.glassId === 'red') {
      mergedToybox.glassId = 'tinted';
      mergedToybox.glassTintId = 'red';
    }
    return {
      toybox: mergedToybox,
      settings: { ...defaults.settings, ...(parsed.settings || {}) },
      maintenance: {
        odometerKm: parsed.maintenance?.odometerKm ?? defaults.maintenance.odometerKm,
        items: Array.isArray(parsed.maintenance?.items) && parsed.maintenance.items.length
          ? parsed.maintenance.items
          : defaults.maintenance.items
      },
      trips: { ...defaults.trips, ...(parsed.trips || {}) }
    };
  } catch {
    return defaults;
  }
}

const persisted = loadPersisted();

export const state = {
  ...persisted,
  // Live runtime state (not persisted)
  live: {
    speedKmh: 0,
    altitudeM: null,
    lat: null,
    lon: null,
    headingDeg: 0,
    slopePct: 0,
    pitchDeg: 0,
    accelLonG: 0,
    gpsAccuracyM: null,
    gpsActive: false,
    braking: false,
    manualBrakeTest: false,
    driving: false,
    parkedHold: false,
    menuUnlockedWhileDriving: false,
    simulating: false,
    wakeLockActive: false
  },
  obd: {
    status: 'disconnected', // disconnected | connecting | connected | simulated | error
    deviceName: '',
    coolantC: null,
    voltageV: null,
    rpm: null,
    ecuSpeedKmh: null,
    gear: 'N',
    stftPct: null,
    ltftPct: null,
    throttlePct: null,
    engineLoadPct: null,
    dtcs: [],
    lastError: ''
  },
  ui: {
    activeTab: 'toybox', // toybox | health | system
    panelCollapsed: true,
    tripModalOpen: false
  }
};

const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify(topic = 'all') {
  for (const fn of listeners) {
    try {
      fn(topic, state);
    } catch (e) {
      console.error('[SwiftOS State Listener Error]', e);
    }
  }
}

export function savePersisted() {
  try {
    const payload = {
      toybox: state.toybox,
      settings: state.settings,
      maintenance: state.maintenance,
      trips: state.trips
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (e) {
    console.warn('[SwiftOS] Failed saving state:', e);
  }
}

export function addDrivenDistanceKm(deltaKm, deltaSec = 0, persistOdometer = true) {
  if (!deltaKm || deltaKm <= 0) return;
  const calFactor = persistOdometer ? (1 + (state.settings.odoCalibrationPct || 0) / 100) : 1;
  const adjKm = deltaKm * calFactor;
  state.trips.currentDriveKm = Number(((state.trips.currentDriveKm || 0) + adjKm).toFixed(3));
  state.trips.tripBKm = Number(((state.trips.tripBKm || 0) + adjKm).toFixed(3));
  if (deltaSec > 0) {
    state.trips.currentDriveSec = (state.trips.currentDriveSec || 0) + deltaSec;
  }
  if (persistOdometer) {
    state.maintenance.odometerKm = Number(((state.maintenance.odometerKm || 0) + adjKm).toFixed(2));
  }
}

export function adjustOdometerAndCalibrate(newOdoKm) {
  const targetOdo = Number(newOdoKm);
  if (Number.isNaN(targetOdo) || targetOdo < 0) return { ok: false };

  const prevOdo = state.maintenance.odometerKm || 0;
  const diffKm = targetOdo - prevOdo;
  const driveKm = state.trips.currentDriveKm || 0;
  let calibratedPct = null;

  // Auto-calibrate GPS-to-cluster factor when correcting a realistic drift (<= 12%) after a real trip (>= 4 km)
  if (driveKm >= 4 && Math.abs(diffKm) >= 0.3 && Math.abs(diffKm) / driveKm <= 0.12) {
    const oldPct = state.settings.odoCalibrationPct || 0;
    const oldFactor = 1 + oldPct / 100;
    const rawGpsKm = driveKm / oldFactor;
    const trueDriveKm = driveKm + diffKm;
    const suggestedPct = ((trueDriveKm / rawGpsKm) - 1) * 100;
    const blended = oldPct === 0 ? suggestedPct : (oldPct * 0.4 + suggestedPct * 0.6);
    const snapped = Math.max(-8, Math.min(8, Math.round(blended * 2) / 2));
    state.settings.odoCalibrationPct = snapped;
    calibratedPct = snapped;
  }

  state.maintenance.odometerKm = Math.round(targetOdo);
  savePersisted();
  notify('all');
  return { ok: true, calibratedPct };
}

export function logFuelUp(odometerKm, gallons) {
  const odo = Number(odometerKm);
  const gal = Number(gallons);
  if (Number.isNaN(odo) || odo < 0 || Number.isNaN(gal) || gal <= 0) return false;

  const prevFuelOdo = state.trips.lastFuelOdoKm ?? odo;
  const distSincePrev = odo - prevFuelOdo;
  if (distSincePrev > 5 && distSincePrev < 1200) {
    state.trips.lastFuelKmPerGal = Number((distSincePrev / gal).toFixed(1));
  }

  state.maintenance.odometerKm = odo;
  state.trips.lastFuelOdoKm = odo;
  state.trips.lastFuelGallons = Number(gal.toFixed(2));
  savePersisted();
  notify('all');
  return true;
}

export function resetTrip(which) {
  if (which === 'current') {
    state.trips.currentDriveKm = 0;
    state.trips.currentDriveSec = 0;
    state.trips.currentDriveStartTs = null;
  } else if (which === 'b') {
    state.trips.tripBKm = 0;
  }
  savePersisted();
  notify('trips');
}

export function autoCheckNewDrive(nowMs = Date.now()) {
  // Automatically start a fresh "Viaje Actual" if parked for > 15 minutes (just like Tesla Current Drive!)
  const NEW_DRIVE_GAP_MS = 15 * 60 * 1000;
  const lastMove = state.trips.lastMovementTs;
  let startedNew = false;

  if (lastMove && (nowMs - lastMove) > NEW_DRIVE_GAP_MS && (state.trips.currentDriveKm > 0.15 || state.trips.currentDriveSec > 60)) {
    state.trips.currentDriveKm = 0;
    state.trips.currentDriveSec = 0;
    state.trips.currentDriveStartTs = nowMs;
    startedNew = true;
  } else if (!state.trips.currentDriveStartTs) {
    state.trips.currentDriveStartTs = nowMs;
  }

  state.trips.lastMovementTs = nowMs;
  return startedNew;
}

export function exportBackupJson() {
  return JSON.stringify(
    {
      app: 'SwiftOS',
      version: 2,
      exportedAt: new Date().toISOString(),
      toybox: state.toybox,
      settings: state.settings,
      maintenance: state.maintenance,
      trips: state.trips
    },
    null,
    2
  );
}

export function importBackupJson(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') throw new Error('Archivo inválido');
  if (parsed.toybox) Object.assign(state.toybox, parsed.toybox);
  if (parsed.settings) Object.assign(state.settings, parsed.settings);
  if (parsed.trips) Object.assign(state.trips, parsed.trips);
  if (parsed.maintenance) {
    if (typeof parsed.maintenance.odometerKm === 'number') {
      state.maintenance.odometerKm = parsed.maintenance.odometerKm;
    }
    if (Array.isArray(parsed.maintenance.items) && parsed.maintenance.items.length) {
      state.maintenance.items = parsed.maintenance.items;
    }
  }
  savePersisted();
  notify('all');
}

export function computeK12BHealth() {
  const alerts = [];
  let score = 100;

  // 1. Live OBD-II diagnostic checks (when connected or simulated)
  const obdActive = state.obd.status === 'connected' || state.obd.status === 'simulated';
  if (obdActive) {
    if (state.obd.coolantC !== null) {
      if (state.obd.coolantC >= 102) {
        score -= 30;
        alerts.push({
          level: 'danger',
          title: `Sobrecalentamiento (${state.obd.coolantC}°C)`,
          detail: 'Detente en lugar seguro. Revisa nivel de refrigerante, ventilador y termostato.'
        });
      } else if (state.obd.coolantC >= 97) {
        score -= 12;
        alerts.push({
          level: 'warn',
          title: `Refrigerante elevado (${state.obd.coolantC}°C)`,
          detail: 'Por encima del rango ideal (85–95°C). Vigila en subidas o tráfico pesado.'
        });
      }
    }

    if (state.obd.voltageV !== null && (state.obd.rpm || 0) > 400) {
      if (state.obd.voltageV < 13.0) {
        score -= 22;
        alerts.push({
          level: 'danger',
          title: `Voltaje bajo con motor encendido (${state.obd.voltageV.toFixed(1)}V)`,
          detail: 'Posible falla de alternador, banda floja o batería agotada.'
        });
      } else if (state.obd.voltageV > 14.9) {
        score -= 15;
        alerts.push({
          level: 'warn',
          title: `Sobrevoltaje del alternador (${state.obd.voltageV.toFixed(1)}V)`,
          detail: 'Revisar regulador de voltaje del alternador.'
        });
      }
    }

    if (state.obd.ltftPct !== null && Math.abs(state.obd.ltftPct) > 10) {
      score -= 12;
      alerts.push({
        level: 'warn',
        title: `Ajuste de mezcla LTFT fuera de rango (${state.obd.ltftPct > 0 ? '+' : ''}${state.obd.ltftPct.toFixed(1)}%)`,
        detail: 'Revisa filtro de aire, bujías K12B, sensor MAF o posible fuga de vacío.'
      });
    }

    if (state.obd.dtcs && state.obd.dtcs.length > 0) {
      score -= 20;
      alerts.push({
        level: 'danger',
        title: `${state.obd.dtcs.length} código(s) DTC activos: ${state.obd.dtcs.join(', ')}`,
        detail: 'Puedes confirmar detalles con tu escáner Foxwell NT301 o SZ Viewer.'
      });
    }
  }

  // 2. Maintenance interval checks
  const odo = state.maintenance.odometerKm || 0;
  let nextService = null;
  let minRemaining = Infinity;

  for (const item of state.maintenance.items) {
    const used = Math.max(0, odo - (item.lastDoneKm || 0));
    const remaining = item.intervalKm - used;
    if (remaining < minRemaining) {
      minRemaining = remaining;
      nextService = { ...item, remaining, pctLeft: Math.max(0, Math.min(100, (remaining / item.intervalKm) * 100)) };
    }
    if (remaining <= 0) {
      score -= 10;
      alerts.push({
        level: 'warn',
        title: `Servicio vencido: ${item.name}`,
        detail: `Excedido por ${Math.abs(remaining).toLocaleString()} km.`
      });
    } else if (remaining <= 600) {
      score -= 4;
    }
  }

  score = Math.max(15, Math.min(100, Math.round(score)));
  return { score, alerts, nextService };
}
