// SwiftOS UI Controller — Dark Minimalist Cockpit + Toybox + Unified K12B Health/OBD
import {
  state,
  PAINT_PRESETS,
  WRAP_OPTIONS,
  TIRE_OPTIONS,
  RIM_STYLE_OPTIONS,
  RIM_OPTIONS,
  INTERIOR_OPTIONS,
  GLASS_OPTIONS,
  GLASS_TINT_OPTIONS,
  HEADLIGHT_TONES,
  FOG_TONES,
  savePersisted,
  notify,
  computeK12BHealth,
  logFuelUp,
  adjustOdometerAndCalibrate,
  resetTrip,
  exportBackupJson,
  importBackupJson
} from './state.js';

const SENS_LABELS = { 1: 'Muy Baja', 2: 'Baja', 3: 'Media', 4: 'Alta', 5: 'Muy Alta' };

export class UIController {
  constructor({ scene3d, sensors, obd, ambientMap }) {
    this.scene3d = scene3d;
    this.sensors = sensors;
    this.obd = obd;
    this.ambientMap = ambientMap;
    this.toastTimer = null;

    this.cacheDom();
    this.buildToyboxControls();
    this.bindEvents();
    this.startClock();
    this.renderAll();
    this.refreshMapCacheStatus();
  }

  cacheDom() {
    this.el = {
      app: document.getElementById('app'),
      clock: document.getElementById('clock-display'),
      obdDot: document.getElementById('obd-dot'),
      obdChipText: document.getElementById('obd-chip-text'),
      btnObdStatus: document.getElementById('btn-obd-status'),
      gpsDot: document.getElementById('gps-dot'),
      gpsChipText: document.getElementById('gps-chip-text'),
      btnSimToggle: document.getElementById('btn-sim-toggle'),
      simChipIcon: document.getElementById('sim-chip-icon'),
      simChipText: document.getElementById('sim-chip-text'),
      demoHorizonBadge: document.getElementById('demo-horizon-badge'),
      btnTogglePanel: document.getElementById('btn-toggle-panel'),
      panelToggleText: document.getElementById('panel-toggle-text'),
      btnParkToggle: document.getElementById('btn-park-toggle'),
      btnToggleMap: document.getElementById('btn-toggle-map'),
      btnMapZoomIn: document.getElementById('btn-map-zoom-in'),
      btnMapZoomOut: document.getElementById('btn-map-zoom-out'),
      btnFullscreen: document.getElementById('btn-fullscreen'),

      hudSpeedBlock: document.getElementById('hud-speed-block'),
      hudSpeedVal: document.getElementById('hud-speed-val'),
      hudGearBadge: document.getElementById('hud-gear-badge'),
      hudGearVal: document.getElementById('hud-gear-val'),
      btnToggleTrips: document.getElementById('btn-toggle-trips'),
      btnToggleLights: document.getElementById('btn-toggle-lights'),
      btnResetCam: document.getElementById('btn-reset-cam'),

      tripCard: document.getElementById('trip-card'),
      tripCurKm: document.getElementById('trip-cur-km'),
      tripCurTime: document.getElementById('trip-cur-time'),
      tripFuelKm: document.getElementById('trip-fuel-km'),
      tripFuelEff: document.getElementById('trip-fuel-eff'),
      tripBKm: document.getElementById('trip-b-km'),
      tripFuelGal: document.getElementById('trip-fuel-gal'),
      tripOdoKm: document.getElementById('trip-odo-km'),

      tripModalBackdrop: document.getElementById('trip-modal-backdrop'),
      btnCloseTripModal: document.getElementById('btn-close-trip-modal'),
      modalFuelOdo: document.getElementById('modal-fuel-odo'),
      modalFuelGal: document.getElementById('modal-fuel-gal'),
      btnSaveFuel: document.getElementById('btn-save-fuel'),
      modalOdoAdjust: document.getElementById('modal-odo-adjust'),
      btnSaveOdo: document.getElementById('btn-save-odo'),
      btnResetCurrentDrive: document.getElementById('btn-reset-current-drive'),
      btnResetTripB: document.getElementById('btn-reset-trip-b'),

      viewDriving: document.getElementById('view-driving'),
      viewStudio: document.getElementById('view-studio'),
      btnUnlockMenu: document.getElementById('btn-unlock-menu'),

      drvAltitude: document.getElementById('drv-altitude'),
      drvSlope: document.getElementById('drv-slope'),
      drvSlopeLine: document.getElementById('drv-slope-line'),
      drvSlopeText: document.getElementById('drv-slope-text'),
      drvHealthBadge: document.getElementById('drv-health-badge'),
      drvObdGrid: document.getElementById('drv-obd-grid'),
      drvObdPlaceholder: document.getElementById('drv-obd-placeholder'),
      btnDrvSim: document.getElementById('btn-drv-sim'),
      drvCoolant: document.getElementById('drv-coolant'),
      drvVoltage: document.getElementById('drv-voltage'),
      drvRpm: document.getElementById('drv-rpm'),
      drvLtft: document.getElementById('drv-ltft'),
      drvAlertBanner: document.getElementById('drv-alert-banner'),
      drvNextServiceKm: document.getElementById('drv-next-service-km'),
      drvNextServiceName: document.getElementById('drv-next-service-name'),
      drvNextServiceBar: document.getElementById('drv-next-service-bar'),

      paintPresets: document.getElementById('paint-presets'),
      customColorInput: document.getElementById('custom-color-input'),
      customColorHex: document.getElementById('custom-color-hex'),
      finishBtns: document.querySelectorAll('[data-finish-type]'),
      wrapOptions: document.getElementById('wrap-options'),
      btnBlackMirrors: document.getElementById('btn-black-mirrors'),
      btnBlackHandles: document.getElementById('btn-black-handles'),
      tireOptions: document.getElementById('tire-options'),
      rimStyleOptions: document.getElementById('rim-style-options'),
      rimOptions: document.getElementById('rim-options'),
      interiorOptions: document.getElementById('interior-options'),
      glassOptions: document.getElementById('glass-options'),
      glassTintOptions: document.getElementById('glass-tint-options'),
      headlightToneOptions: document.getElementById('headlight-tone-options'),
      fogToneOptions: document.getElementById('fog-tone-options'),
      plateInput: document.getElementById('plate-input'),

      healthOverallBadge: document.getElementById('health-overall-badge'),
      obdStatusDesc: document.getElementById('obd-status-desc'),
      btnObdConnect: document.getElementById('btn-obd-connect'),
      obdCoolant: document.getElementById('obd-coolant'),
      obdVoltage: document.getElementById('obd-voltage'),
      obdRpmGear: document.getElementById('obd-rpm-gear'),
      obdTrims: document.getElementById('obd-trims'),
      obdLoad: document.getElementById('obd-load'),
      obdThrottle: document.getElementById('obd-throttle'),
      obdDtcs: document.getElementById('obd-dtcs'),
      btnReadDtc: document.getElementById('btn-read-dtc'),
      healthSmartAlerts: document.getElementById('health-smart-alerts'),
      odoInput: document.getElementById('odo-input'),
      maintenanceList: document.getElementById('maintenance-list'),

      btnCalibrate: document.getElementById('btn-calibrate'),
      sysPitch: document.getElementById('sys-pitch'),
      sysAccel: document.getElementById('sys-accel'),
      sysGpsAcc: document.getElementById('sys-gps-acc'),
      brakeSensSlider: document.getElementById('brake-sens-slider'),
      brakeSensVal: document.getElementById('brake-sens-val'),
      odoCalSlider: document.getElementById('odo-cal-slider'),
      odoCalVal: document.getElementById('odo-cal-val'),
      toggleSpeed: document.getElementById('toggle-speed'),
      toggleAutoSimplify: document.getElementById('toggle-autosimplify'),
      wakelockBadge: document.getElementById('wakelock-badge'),
      mapCacheStatus: document.getElementById('map-cache-status'),
      btnDownloadMap: document.getElementById('btn-download-map'),
      btnExportData: document.getElementById('btn-export-data'),
      importDataInput: document.getElementById('import-data-input'),

      healthSubBtns: document.querySelectorAll('[data-health-sub]'),
      healthSubObd: document.getElementById('health-sub-obd'),
      healthSubMaint: document.getElementById('health-sub-maint'),
      dockBtns: document.querySelectorAll('.dock-btn'),
      tabContents: document.querySelectorAll('.tab-content'),
      toast: document.getElementById('toast')
    };
  }

  buildToyboxControls() {
    // Minimalist color dots only (no text clutter!)
    this.el.paintPresets.innerHTML = PAINT_PRESETS.map((p) => {
      const orbClass = p.finish === 'chrome' ? 'chrome' : p.finish === 'chameleon' ? 'chameleon' : '';
      return `
        <button class="paint-swatch" data-preset="${p.id}" title="${p.name}" aria-label="${p.name}">
          <span class="swatch-orb ${orbClass}" style="background:${p.color}"></span>
        </button>
      `;
    }).join('');

    // Wrap Options
    this.el.wrapOptions.innerHTML = WRAP_OPTIONS.map((w) => `
      <button class="option-chip" data-wrap="${w.id}">${w.name}</button>
    `).join('');

    // Tire Sidewall Options (Negras / Línea Blanca / Cara Blanca)
    this.el.tireOptions.innerHTML = TIRE_OPTIONS.map((t) => `
      <button class="option-chip" data-tire="${t.id}">${t.name}</button>
    `).join('');

    // Rim Styles (3D geometry)
    this.el.rimStyleOptions.innerHTML = RIM_STYLE_OPTIONS.map((rs) => `
      <button class="option-chip" data-rim-style="${rs.id}">${rs.name}</button>
    `).join('');

    // Rim Color Dots (compact metallic swatches beside RINES 3D label!)
    this.el.rimOptions.innerHTML = RIM_OPTIONS.map((r) => {
      const bg = r.id === 'chrome'
        ? 'linear-gradient(135deg, #ffffff 0%, #94a3b8 45%, #f8fafc 75%, #475569 100%)'
        : r.color;
      return `
        <button class="rim-dot" data-rim="${r.id}" title="Rines: ${r.name}" aria-label="${r.name}">
          <span class="rim-dot-core" style="background:${bg}"></span>
        </button>
      `;
    }).join('');

    // Interior Color Dots (6 upholstery tones inline beside INTERIOR!)
    this.el.interiorOptions.innerHTML = INTERIOR_OPTIONS.map((opt) => `
      <button class="rim-dot" data-interior="${opt.id}" title="Interior: ${opt.name}" aria-label="${opt.name}">
        <span class="rim-dot-core" style="background:${opt.color}"></span>
      </button>
    `).join('');

    // Glass Mode Chips (Cristal | Polarizado)
    this.el.glassOptions.innerHTML = GLASS_OPTIONS.map((g) => `
      <button class="option-chip" data-glass="${g.id}">${g.name}</button>
    `).join('');

    // Glass Tint Color Dots (6 tint shades below VIDRIOS!)
    this.el.glassTintOptions.innerHTML = GLASS_TINT_OPTIONS.map((t) => `
      <button class="rim-dot" data-glass-tint="${t.id}" title="Polarizado: ${t.name}" aria-label="${t.name}">
        <span class="rim-dot-core" style="background:${t.swatch}"></span>
      </button>
    `).join('');

    // Headlight LED Tone Dots (SILVINES)
    this.el.headlightToneOptions.innerHTML = HEADLIGHT_TONES.map((t) => `
      <button class="rim-dot" data-head-tone="${t.id}" title="Silvines: ${t.name}" aria-label="${t.name}">
        <span class="rim-dot-core" style="background:${t.swatch}"></span>
      </button>
    `).join('');

    // Fog Lamp Tone Dots (NEBLINERAS)
    this.el.fogToneOptions.innerHTML = FOG_TONES.map((t) => `
      <button class="rim-dot" data-fog-tone="${t.id}" title="Neblineras: ${t.name}" aria-label="${t.name}">
        <span class="rim-dot-core" style="background:${t.swatch}"></span>
      </button>
    `).join('');
  }

  bindEvents() {
    // Dock tabs
    this.el.dockBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.ui.activeTab = btn.dataset.tab;
        this.renderTabs();
      });
    });

    // Health sub-tabs (Motor OBD-II | Servicios K12B)
    this.el.healthSubBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = btn.dataset.healthSub;
        this.el.healthSubBtns.forEach((b) => b.classList.toggle('active', b === btn));
        this.el.healthSubObd.classList.toggle('active', sub === 'obd');
        this.el.healthSubMaint.classList.toggle('active', sub === 'maint');
      });
    });

    // Top bar OBD chip -> open panel & jump to Health tab
    this.el.btnObdStatus.addEventListener('click', () => {
      state.ui.panelCollapsed = false;
      state.live.menuUnlockedWhileDriving = true;
      state.ui.activeTab = 'health';
      this.renderMode();
      this.renderTabs();
    });

    // Collapse / Expand side panel (centers the Swift on stage!)
    this.el.btnTogglePanel.addEventListener('click', () => {
      state.ui.panelCollapsed = !state.ui.panelCollapsed;
      this.renderMode();
      if (this.ambientMap) this.ambientMap.syncVisibility();
    });

    // Manual "P" (Parking) button — locks parked view & returns smoothly to original 360° camera until > 5 km/h
    this.el.btnParkToggle.addEventListener('click', () => {
      const nowParked = this.sensors.togglePark();
      if (nowParked) {
        this.scene3d.resetCamera();
      }
      this.showToast(
        nowParked
          ? 'En Parking (P) · Retomará al superar 5 km/h'
          : 'Parking (P) liberado'
      );
    });

    // Discreet ambient map toggle button
    this.el.btnToggleMap.addEventListener('click', () => {
      state.settings.showAmbientMap = !state.settings.showAmbientMap;
      savePersisted();
      this.renderMode();
      if (this.ambientMap) this.ambientMap.syncVisibility();
      if (state.settings.showAmbientMap && !state.ui.panelCollapsed) {
        this.showToast('Mapa encendido (visible al ocultar el menú)');
      } else {
        this.showToast(state.settings.showAmbientMap ? 'Mapa encendido' : 'Mapa oculto');
      }
    });

    // Offline Map Zoom +/- buttons (2 ultra-sharp Retina 2x levels: Lejos z15 / Cerca z16)
    const updateZoomBtns = () => {
      const z = (state.settings.mapZoomLevel ?? 1) <= 0 ? 0 : 1;
      if (this.el.btnMapZoomIn) this.el.btnMapZoomIn.disabled = z >= 1;
      if (this.el.btnMapZoomOut) this.el.btnMapZoomOut.disabled = z <= 0;
    };
    const changeMapZoom = (delta) => {
      if (!this.ambientMap) return;
      const cur = (state.settings.mapZoomLevel ?? 1) <= 0 ? 0 : 1;
      const next = this.ambientMap.setZoomLevel(cur + delta);
      savePersisted();
      updateZoomBtns();
      const labels = ['Zoom: Lejos (carretera)', 'Zoom: Cerca (ciudad)'];
      this.showToast(labels[next]);
    };
    this.el.btnMapZoomIn.addEventListener('click', () => changeMapZoom(1));
    this.el.btnMapZoomOut.addEventListener('click', () => changeMapZoom(-1));
    this.updateZoomBtns = updateZoomBtns;

    // Download offline map zone (Wi-Fi)
    this.el.btnDownloadMap.addEventListener('click', async () => {
      if (!this.ambientMap) return;
      if (!navigator.onLine) {
        this.showToast('Conectá la tablet a Wi-Fi para descargar el mapa offline');
        return;
      }
      this.el.btnDownloadMap.disabled = true;
      this.el.btnDownloadMap.textContent = '0%';
      const res = await this.ambientMap.downloadOfflineZone((done, total) => {
        const pct = Math.round((done / total) * 100);
        this.el.btnDownloadMap.textContent = `${pct}%`;
        this.el.mapCacheStatus.textContent = `Descargando calles oscuras: ${done} / ${total}...`;
      });
      this.el.btnDownloadMap.disabled = false;
      this.el.btnDownloadMap.textContent = 'Actualizar zona';
      await this.refreshMapCacheStatus();
      if (res.ok) {
        this.showToast(`Mapa offline listo (${res.saved} cuadros guardados)`);
      } else {
        this.showToast('No se pudo completar la descarga del mapa');
      }
    });

    // Toggle Tesla Trips secondary card visibility
    this.el.btnToggleTrips.addEventListener('click', () => {
      state.trips.showCard = !state.trips.showCard;
      savePersisted();
      this.renderTrips();
    });

    // Open / Close Trips & Fuel editor modal
    const openTripModal = () => {
      const odoRounded = Math.round(state.maintenance.odometerKm || 0);
      this.el.modalFuelOdo.value = odoRounded;
      this.el.modalOdoAdjust.value = odoRounded;
      this.el.modalFuelGal.value = state.trips.lastFuelGallons || '';
      this.el.tripModalBackdrop.classList.remove('hidden');
    };
    const closeTripModal = () => {
      this.el.tripModalBackdrop.classList.add('hidden');
    };
    this.el.tripCard.addEventListener('click', openTripModal);
    this.el.btnCloseTripModal.addEventListener('click', closeTripModal);
    this.el.tripModalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.el.tripModalBackdrop) closeTripModal();
    });

    this.el.btnSaveFuel.addEventListener('click', () => {
      const ok = logFuelUp(this.el.modalFuelOdo.value, this.el.modalFuelGal.value);
      if (!ok) {
        this.showToast('Ingresa odómetro y galones válidos');
        return;
      }
      closeTripModal();
      this.showToast(`Guardado · ${state.trips.lastFuelKmPerGal} km/gal`);
    });

    this.el.btnSaveOdo.addEventListener('click', () => {
      const res = adjustOdometerAndCalibrate(this.el.modalOdoAdjust.value);
      if (!res.ok) {
        this.showToast('Odómetro inválido');
        return;
      }
      closeTripModal();
      const calNote = res.calibratedPct !== null
        ? ` · GPS calibrado (${res.calibratedPct > 0 ? '+' : ''}${res.calibratedPct.toFixed(1)}%)`
        : '';
      this.showToast(`Odómetro: ${state.maintenance.odometerKm.toLocaleString('es-GT')} km${calNote}`);
    });

    this.el.btnResetCurrentDrive.addEventListener('click', () => {
      resetTrip('current');
      this.showToast('Viaje Actual reiniciado a 0.0 km');
    });

    this.el.btnResetTripB.addEventListener('click', () => {
      resetTrip('b');
      this.showToast('Viaje B reiniciado a 0.0 km');
    });

    // Simulation toggles
    const toggleSim = () => {
      this.sensors.toggleSimulation();
      this.showToast(state.live.simulating ? 'Simulación de ruta + K12B activa' : 'Simulación detenida');
    };
    this.el.btnSimToggle.addEventListener('click', toggleSim);
    this.el.btnDrvSim.addEventListener('click', toggleSim);

    // Fullscreen
    this.el.btnFullscreen.addEventListener('click', async () => {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch {
        this.showToast('Instala SwiftOS como app para pantalla completa permanente');
      }
    });

    // Unlock menu temporarily while driving (e.g., passenger wants to change Toybox colors)
    this.el.btnUnlockMenu.addEventListener('click', () => {
      state.live.menuUnlockedWhileDriving = true;
      this.renderMode();
    });

    // Toggle modern LED headlights
    this.el.btnToggleLights.addEventListener('click', () => {
      state.toybox.headlightsOn = !state.toybox.headlightsOn;
      savePersisted();
      this.scene3d.updateAppearance();
      this.renderToyboxState();
    });

    this.el.btnResetCam.addEventListener('click', () => this.scene3d.resetCamera());

    // Toybox: Paint presets
    this.el.paintPresets.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-preset]');
      if (!btn) return;
      const preset = PAINT_PRESETS.find((p) => p.id === btn.dataset.preset);
      if (!preset) return;
      state.toybox.presetId = preset.id;
      state.toybox.color = preset.color;
      state.toybox.finish = preset.finish;
      savePersisted();
      this.scene3d.updateAppearance();
      this.renderToyboxState();
    });

    // Toybox: Custom color picker
    this.el.customColorInput.addEventListener('input', (e) => {
      state.toybox.presetId = 'custom';
      state.toybox.color = e.target.value;
      savePersisted();
      this.scene3d.updateAppearance();
      this.renderToyboxState();
    });

    // Toybox: Finish pills
    this.el.finishBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.toybox.finish = btn.dataset.finishType;
        savePersisted();
        this.scene3d.updateAppearance();
        this.renderToyboxState();
      });
    });

    // Toybox: Style (Limpio / Techo Negro / Cruisin' 95 / Cómic GTI!)
    this.el.wrapOptions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-wrap]');
      if (!btn) return;
      const chosen = btn.dataset.wrap;
      state.toybox.wrap = chosen;
      if (chosen === 'contrast_roof') {
        state.toybox.blackMirrors = true;
        state.toybox.blackHandles = true;
      } else if (chosen === 'cruisin') {
        // Complete Radiator Springs Cruisin' look: Candy Pearl Red + Whitewall Tires + Classic Red/Chrome Rims!
        state.toybox.presetId = 'suzuki_red';
        state.toybox.color = '#b80c1c';
        state.toybox.finish = 'gloss';
        state.toybox.tireId = 'whitewall';
        state.toybox.rimStyleId = 'classic';
        state.toybox.rimId = 'red';
        state.toybox.blackMirrors = false;
        state.toybox.blackHandles = false;
      } else if (chosen === 'comic_gti') {
        state.toybox.finish = 'matte';
        if (state.toybox.presetId === 'liquid_chrome' || state.toybox.presetId === 'chameleon') {
          state.toybox.presetId = 'suzuki_red';
          state.toybox.color = '#d41324';
        }
      }
      savePersisted();
      this.scene3d.updateAppearance();
      this.renderToyboxState();
    });

    // Toybox: Black Mirrors & Black Door Handles toggles
    this.el.btnBlackMirrors.addEventListener('click', () => {
      state.toybox.blackMirrors = !state.toybox.blackMirrors;
      savePersisted();
      this.scene3d.updateAppearance();
      this.renderToyboxState();
    });

    this.el.btnBlackHandles.addEventListener('click', () => {
      state.toybox.blackHandles = !state.toybox.blackHandles;
      savePersisted();
      this.scene3d.updateAppearance();
      this.renderToyboxState();
    });

    // Toybox: Tires (Negras / Línea Blanca / Cara Blanca)
    this.el.tireOptions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tire]');
      if (!btn) return;
      state.toybox.tireId = btn.dataset.tire;
      savePersisted();
      this.scene3d.updateAppearance();
      this.renderToyboxState();
    });

    // Toybox: Rim 3D Style
    this.el.rimStyleOptions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rim-style]');
      if (!btn) return;
      state.toybox.rimStyleId = btn.dataset.rimStyle;
      savePersisted();
      this.scene3d.updateAppearance();
      this.renderToyboxState();
    });

    // Toybox: Rims Color
    this.el.rimOptions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rim]');
      if (!btn) return;
      state.toybox.rimId = btn.dataset.rim;
      savePersisted();
      this.scene3d.updateAppearance();
      this.renderToyboxState();
    });

    // Toybox: Interior Color Dots
    this.el.interiorOptions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-interior]');
      if (!btn) return;
      state.toybox.interiorId = btn.dataset.interior;
      savePersisted();
      this.scene3d.updateAppearance();
      this.renderToyboxState();
    });

    // Toybox: Glass Mode (Cristal | Polarizado)
    this.el.glassOptions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-glass]');
      if (!btn) return;
      state.toybox.glassId = btn.dataset.glass;
      savePersisted();
      this.scene3d.updateAppearance();
      this.renderToyboxState();
    });

    // Toybox: Glass Tint Color Dots (auto-switches to Polarizado on tap!)
    this.el.glassTintOptions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-glass-tint]');
      if (!btn) return;
      state.toybox.glassId = 'tinted';
      state.toybox.glassTintId = btn.dataset.glassTint;
      savePersisted();
      this.scene3d.updateAppearance();
      this.renderToyboxState();
    });

    // Toybox: Headlight Tone Dots (auto-turns LEDs ON!)
    this.el.headlightToneOptions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-head-tone]');
      if (!btn) return;
      state.toybox.headlightToneId = btn.dataset.headTone;
      state.toybox.headlightsOn = true;
      savePersisted();
      this.scene3d.updateAppearance();
      this.renderToyboxState();
    });

    // Toybox: Fog Lamp Tone Dots (auto-turns LEDs ON!)
    this.el.fogToneOptions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-fog-tone]');
      if (!btn) return;
      state.toybox.fogToneId = btn.dataset.fogTone;
      state.toybox.headlightsOn = true;
      savePersisted();
      this.scene3d.updateAppearance();
      this.renderToyboxState();
    });

    // Toybox: Plate
    this.el.plateInput.addEventListener('input', (e) => {
      state.toybox.plate = e.target.value.toUpperCase();
      savePersisted();
      this.scene3d.updatePlateTexture(state.toybox.plate);
    });

    // OBD-II BLE Connect / Disconnect
    this.el.btnObdConnect.addEventListener('click', async () => {
      if (state.obd.status === 'connected') {
        this.obd.disconnect();
        this.showToast('OBD-II BLE desconectado');
        return;
      }
      try {
        await this.obd.connect();
        this.showToast(`Conectado a ${state.obd.deviceName}`);
      } catch (err) {
        this.showToast(err.message || 'Conexión BLE cancelada');
      }
    });

    // Read DTCs
    this.el.btnReadDtc.addEventListener('click', async () => {
      if (state.obd.status !== 'connected' && state.obd.status !== 'simulated') {
        this.showToast('Conecta un OBD-II BLE o activa DEMO primero');
        return;
      }
      this.showToast('Escaneando códigos DTC...');
      const codes = await this.obd.readDTCs();
      this.showToast(codes && codes.length ? `Códigos encontrados: ${codes.join(', ')}` : '0 códigos de falla activos');
    });

    // Odometer update
    this.el.odoInput.addEventListener('change', (e) => {
      const val = parseInt(e.target.value, 10);
      if (!Number.isNaN(val) && val >= 0) {
        state.maintenance.odometerKm = val;
        savePersisted();
        this.renderTrips();
        this.renderHealthAndMaintenance();
        this.showToast(`Odómetro actualizado: ${val.toLocaleString()} km`);
      }
    });

    // Maintenance "Hecho hoy" buttons
    this.el.maintenanceList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-done-id]');
      if (!btn) return;
      const item = state.maintenance.items.find((i) => i.id === btn.dataset.doneId);
      if (!item) return;
      item.lastDoneKm = state.maintenance.odometerKm;
      savePersisted();
      this.renderHealthAndMaintenance();
      this.showToast(`Registrado: ${item.name} a ${item.lastDoneKm.toLocaleString()} km`);
    });

    // Sensors: Calibrate mount
    this.el.btnCalibrate.addEventListener('click', () => {
      this.sensors.calibrateMount();
      this.showToast('Soporte nivelado: ángulo actual fijado en 0%');
    });

    // Brake sensitivity slider
    this.el.brakeSensSlider.addEventListener('input', (e) => {
      state.settings.brakeSensitivity = parseInt(e.target.value, 10);
      savePersisted();
      this.renderSystem();
    });

    // Odometer GPS calibration slider (-8% .. +8%)
    this.el.odoCalSlider.addEventListener('input', (e) => {
      state.settings.odoCalibrationPct = parseFloat(e.target.value);
      savePersisted();
      this.renderSystem();
    });

    // Settings toggles
    this.el.toggleSpeed.addEventListener('change', (e) => {
      state.settings.showSpeedometer = e.target.checked;
      savePersisted();
      this.renderLive();
    });

    this.el.toggleAutoSimplify.addEventListener('change', (e) => {
      state.settings.autoSimplify = e.target.checked;
      savePersisted();
      this.renderMode();
    });

    // Export / Import Backup
    this.el.btnExportData.addEventListener('click', () => {
      const blob = new Blob([exportBackupJson()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `swiftos-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.showToast('Respaldo JSON descargado');
    });

    this.el.importDataInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        importBackupJson(text);
        this.scene3d.updateAppearance();
        this.renderAll();
        this.showToast('Respaldo restaurado correctamente');
      } catch {
        this.showToast('No se pudo leer el archivo de respaldo');
      }
      e.target.value = '';
    });
  }

  startClock() {
    const update = () => {
      const now = new Date();
      this.el.clock.textContent = now.toLocaleTimeString('es-GT', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    };
    update();
    setInterval(update, 10000);
  }

  showToast(msg) {
    this.el.toast.textContent = msg;
    this.el.toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toast.classList.add('hidden');
    }, 2800);
  }

  async refreshMapCacheStatus() {
    if (!this.ambientMap || !this.el.mapCacheStatus) return;
    const count = await this.ambientMap.getCachedTileCount();
    if (count > 0) {
      this.el.mapCacheStatus.textContent = `✓ ${count} cuadros guardados offline`;
      this.el.btnDownloadMap.textContent = 'Actualizar';
    } else {
      this.el.mapCacheStatus.textContent = 'Descargá tu zona con Wi-Fi (~26×26 km)';
      this.el.btnDownloadMap.textContent = 'Descargar';
    }
  }

  renderAll() {
    this.renderMode();
    this.renderTabs();
    this.renderToyboxState();
    this.renderLive();
    this.renderTrips();
    this.renderHealthAndMaintenance();
    this.renderSystem();
  }

  renderTrips() {
    const t = state.trips;
    const show = t.showCard !== false;
    this.el.tripCard.classList.toggle('hidden', !show);
    this.el.app.classList.toggle('trips-visible', show);
    this.el.btnToggleTrips.classList.toggle('active', show);

    const curKm = (t.currentDriveKm || 0).toFixed(1);
    const totalMin = Math.floor((t.currentDriveSec || 0) / 60);
    const hrs = Math.floor(totalMin / 60);
    const mins = totalMin % 60;
    const timeStr = hrs > 0 ? `${hrs}:${String(mins).padStart(2, '0')} hr` : `${mins} min`;

    const odo = state.maintenance.odometerKm || 0;
    const sinceFuelKm = Math.max(0, odo - (t.lastFuelOdoKm ?? odo));

    this.el.tripCurKm.textContent = `${curKm} km`;
    this.el.tripCurTime.textContent = timeStr;
    this.el.tripFuelKm.textContent = `${sinceFuelKm.toFixed(1)} km`;
    this.el.tripFuelEff.textContent = t.lastFuelKmPerGal ? `${t.lastFuelKmPerGal} km/gal` : '-- km/gal';
    this.el.tripBKm.textContent = `${(t.tripBKm || 0).toFixed(1)} km`;
    this.el.tripFuelGal.textContent = t.lastFuelGallons ? `Últ: ${t.lastFuelGallons} gal` : 'Sin registro';
    this.el.tripOdoKm.textContent = `${Math.round(odo).toLocaleString('es-GT')} km`;
  }

  renderTabs() {
    this.el.dockBtns.forEach((b) => b.classList.toggle('active', b.dataset.tab === state.ui.activeTab));
    this.el.tabContents.forEach((c) => c.classList.toggle('active', c.id === `tab-${state.ui.activeTab}`));
  }

  renderMode() {
    const driving = state.live.driving;
    const simplify = driving && state.settings.autoSimplify && !state.live.menuUnlockedWhileDriving;
    const collapsed = !!state.ui.panelCollapsed;
    const mapOn = state.settings.showAmbientMap !== false;

    this.el.app.classList.toggle('mode-driving', driving);
    this.el.app.classList.toggle('mode-stopped', !driving);
    this.el.app.classList.toggle('panel-collapsed', collapsed);
    this.el.app.classList.toggle('map-active', mapOn);

    this.el.btnTogglePanel.classList.toggle('active', collapsed);
    this.el.panelToggleText.textContent = collapsed ? '☰ Menú' : '✕ Menú';
    this.el.btnParkToggle.classList.toggle('active', !!state.live.parkedHold);
    this.el.btnToggleMap.classList.toggle('active', mapOn);
    if (this.updateZoomBtns) this.updateZoomBtns();

    this.el.viewDriving.classList.toggle('hidden', !simplify);
    this.el.viewStudio.classList.toggle('hidden', simplify);
  }

  renderToyboxState() {
    this.el.paintPresets.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === state.toybox.presetId);
    });
    this.el.customColorInput.value = state.toybox.color;
    this.el.customColorHex.textContent = state.toybox.color.toUpperCase();

    this.el.finishBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.finishType === state.toybox.finish);
    });
    this.el.wrapOptions.querySelectorAll('[data-wrap]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.wrap === state.toybox.wrap);
    });
    this.el.btnBlackMirrors.classList.toggle('active', !!state.toybox.blackMirrors);
    this.el.btnBlackHandles.classList.toggle('active', !!state.toybox.blackHandles);
    this.el.tireOptions.querySelectorAll('[data-tire]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tire === (state.toybox.tireId || 'black'));
    });
    this.el.rimStyleOptions.querySelectorAll('[data-rim-style]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.rimStyle === (state.toybox.rimStyleId || 'ysport'));
    });
    this.el.rimOptions.querySelectorAll('[data-rim]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.rim === state.toybox.rimId);
    });
    this.el.interiorOptions.querySelectorAll('[data-interior]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.interior === (state.toybox.interiorId || 'white'));
    });
    const isTinted = (state.toybox.glassId || 'tinted') === 'tinted';
    this.el.glassOptions.querySelectorAll('[data-glass]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.glass === (state.toybox.glassId || 'tinted'));
    });
    this.el.glassTintOptions.classList.toggle('muted', !isTinted);
    this.el.glassTintOptions.querySelectorAll('[data-glass-tint]').forEach((btn) => {
      btn.classList.toggle('active', isTinted && btn.dataset.glassTint === (state.toybox.glassTintId || 'dark'));
    });
    this.el.headlightToneOptions.querySelectorAll('[data-head-tone]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.headTone === (state.toybox.headlightToneId || 'ice'));
    });
    this.el.fogToneOptions.querySelectorAll('[data-fog-tone]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.fogTone === (state.toybox.fogToneId || 'white'));
    });
    this.el.btnToggleLights.classList.toggle('active', state.toybox.headlightsOn !== false);
    if (document.activeElement !== this.el.plateInput) {
      this.el.plateInput.value = state.toybox.plate;
    }
  }

  renderLive() {
    const { speedKmh, altitudeM, slopePct, braking, manualBrakeTest, gpsActive, pitchDeg, accelLonG, gpsAccuracyM, simulating } = state.live;
    const obdActive = state.obd.status === 'connected' || state.obd.status === 'simulated';

    // Optional Speedometer
    this.el.hudSpeedBlock.classList.toggle('hidden', !state.settings.showSpeedometer);
    this.el.hudSpeedVal.textContent = Math.round(speedKmh || 0);

    // Gear badge (only when OBD/Sim provides real RPM/speed)
    this.el.hudGearBadge.classList.toggle('hidden', !obdActive);
    this.el.hudGearVal.textContent = state.obd.gear || 'N';

    // GPS & Sim left rail chips (clean dot + "GPS", no redundant "OK"!)
    this.el.gpsDot.className = `chip-dot ${gpsActive ? 'on' : ''}`;
    this.el.gpsChipText.textContent = 'GPS';

    this.el.app.classList.toggle('mode-simulating', simulating);
    this.el.btnSimToggle.classList.toggle('chip-sim', simulating);
    this.el.btnSimToggle.classList.toggle('is-stop-mini', simulating);
    if (this.el.simChipIcon) this.el.simChipIcon.textContent = simulating ? '■' : '▶';
    this.el.simChipText.textContent = 'DEMO';
    if (this.el.demoHorizonBadge) this.el.demoHorizonBadge.classList.toggle('hidden', !simulating);

    // Altitude & Slope
    const altStr = altitudeM !== null ? altitudeM.toLocaleString('es-GT') : '—';
    const slopeFixed = (slopePct || 0).toFixed(1);
    const slopeSign = slopePct > 0.3 ? '+' : '';

    this.el.drvAltitude.textContent = altStr;
    this.el.drvSlope.textContent = `${slopeSign}${slopeFixed}`;

    // Slope visual horizon bar tilt
    const visualDeg = Math.max(-22, Math.min(22, -(slopePct || 0) * 1.8));
    this.el.drvSlopeLine.style.transform = `rotate(${visualDeg}deg)`;
    if (slopePct >= 1.5) this.el.drvSlopeText.textContent = 'Subida';
    else if (slopePct <= -1.5) this.el.drvSlopeText.textContent = 'Bajada';
    else this.el.drvSlopeText.textContent = 'Plano';

    // System diagnostics readout
    this.el.sysPitch.textContent = `${(pitchDeg || 0).toFixed(1)}°`;
    this.el.sysAccel.textContent = `${(accelLonG || 0).toFixed(2)} g`;
    this.el.sysGpsAcc.textContent = gpsAccuracyM !== null ? `${gpsAccuracyM} m` : '-- m';
  }

  renderHealthAndMaintenance() {
    const { status, deviceName, coolantC, voltageV, rpm, gear, stftPct, ltftPct, engineLoadPct, throttlePct, dtcs, lastError } = state.obd;
    const active = status === 'connected' || status === 'simulated';
    const health = computeK12BHealth();

    // Compact 3-letter OBD indicator (always "OBD", dot shows off / sim / connected!)
    this.el.obdDot.className = `chip-dot ${status === 'connected' ? 'on' : status === 'simulated' ? 'sim' : ''}`;
    this.el.obdChipText.textContent = 'OBD';

    // Driving card OBD grid vs placeholder
    this.el.drvObdGrid.classList.toggle('hidden', !active);
    this.el.drvObdPlaceholder.classList.toggle('hidden', active);

    // Health badges
    const badgeClass = health.score >= 90 ? 'pill-ok' : health.score >= 70 ? 'pill-warn' : 'pill-danger';
    const badgeText = health.score >= 90 ? `AL ${health.score}%` : `REVISAR (${health.score}%)`;
    this.el.drvHealthBadge.className = badgeClass;
    this.el.drvHealthBadge.textContent = badgeText;
    this.el.healthOverallBadge.className = badgeClass;
    this.el.healthOverallBadge.textContent = badgeText;

    // Connect button & description
    this.el.btnObdConnect.classList.toggle('connected', status === 'connected');
    this.el.btnObdConnect.textContent =
      status === 'connected' ? 'Desconectar' : status === 'connecting' ? 'Buscando...' : 'Conectar BLE';

    if (status === 'connected') {
      this.el.obdStatusDesc.textContent = `Conectado a ${deviceName} · Lectura en vivo K12B`;
    } else if (status === 'simulated') {
      this.el.obdStatusDesc.textContent = 'Modo Simulación K12B activo (datos de demostración)';
    } else if (status === 'error' && lastError) {
      this.el.obdStatusDesc.textContent = lastError;
    } else {
      this.el.obdStatusDesc.textContent = 'Listo para ELM327 BLE 4.0+ (Vgate iCar Pro / Veepeak BLE)';
    }

    // Live telemetry values
    const fmtCoolant = coolantC !== null ? `${coolantC} °C` : '-- °C';
    const fmtVolt = voltageV !== null ? `${voltageV.toFixed(1)} V` : '-- V';
    const fmtRpm = rpm !== null ? `${rpm}` : '----';
    const fmtLtft = ltftPct !== null ? `${ltftPct > 0 ? '+' : ''}${ltftPct.toFixed(1)}%` : '-- %';
    const fmtStft = stftPct !== null ? `${stftPct > 0 ? '+' : ''}${stftPct.toFixed(1)}` : '--';

    this.el.drvCoolant.textContent = fmtCoolant;
    this.el.drvVoltage.textContent = fmtVolt;
    this.el.drvRpm.textContent = fmtRpm;
    this.el.drvLtft.textContent = fmtLtft;

    this.el.obdCoolant.textContent = fmtCoolant;
    this.el.obdCoolant.className = `pid-v ${coolantC >= 102 ? 'danger' : coolantC >= 97 ? 'warn' : coolantC !== null ? 'ok' : ''}`;

    this.el.obdVoltage.textContent = fmtVolt;
    this.el.obdVoltage.className = `pid-v ${voltageV !== null && rpm > 400 && voltageV < 13.0 ? 'danger' : voltageV !== null ? 'ok' : ''}`;

    this.el.obdRpmGear.textContent = `${fmtRpm} · ${gear || 'N'}`;
    this.el.obdTrims.textContent = `${fmtStft} / ${fmtLtft}`;
    this.el.obdLoad.textContent = engineLoadPct !== null ? `${engineLoadPct} %` : '-- %';
    this.el.obdThrottle.textContent = throttlePct !== null ? `${throttlePct}%` : '--%';
    this.el.obdDtcs.textContent = dtcs.length ? `${dtcs.length} activa(s)` : '0 fallas';
    this.el.obdDtcs.className = `pid-v ${dtcs.length ? 'danger' : 'ok'}`;

    // Alerts in Driving View & Health Tab
    if (health.alerts.length > 0) {
      const top = health.alerts[0];
      this.el.drvAlertBanner.className = `alert-banner ${top.level === 'danger' ? 'danger' : ''}`;
      this.el.drvAlertBanner.textContent = `⚠ ${top.title}`;
    } else {
      this.el.drvAlertBanner.className = 'alert-banner hidden';
    }

    this.el.healthSmartAlerts.innerHTML = health.alerts
      .map((a) => `
        <div class="smart-alert-item ${a.level === 'danger' ? 'danger' : ''}">
          <strong>${a.title}</strong> — ${a.detail}
        </div>
      `)
      .join('');

    // Next Service card (Driving view)
    if (health.nextService) {
      const ns = health.nextService;
      this.el.drvNextServiceName.textContent = ns.name;
      this.el.drvNextServiceKm.textContent =
        ns.remaining <= 0 ? `Vencido (${Math.abs(ns.remaining).toLocaleString()} km)` : `en ${ns.remaining.toLocaleString()} km`;
      this.el.drvNextServiceBar.style.width = `${Math.max(4, ns.pctLeft)}%`;
      this.el.drvNextServiceBar.className = `progress-fill ${ns.remaining <= 0 ? 'danger' : ns.remaining <= 800 ? 'warn' : ''}`;
    }

    // Odometer input
    if (document.activeElement !== this.el.odoInput) {
      this.el.odoInput.value = state.maintenance.odometerKm;
    }

    // Full K12B Maintenance List
    const odo = state.maintenance.odometerKm || 0;
    this.el.maintenanceList.innerHTML = state.maintenance.items
      .map((item) => {
        const used = Math.max(0, odo - (item.lastDoneKm || 0));
        const rem = item.intervalKm - used;
        const pct = Math.max(0, Math.min(100, (rem / item.intervalKm) * 100));
        const barCls = rem <= 0 ? 'danger' : rem <= 800 ? 'warn' : '';
        const remText = rem <= 0
          ? `Vencido por ${Math.abs(rem).toLocaleString()} km`
          : `Faltan ${rem.toLocaleString()} km`;
        return `
          <div class="maint-item">
            <div class="maint-item-top">
              <div>
                <div class="maint-name">${item.name}</div>
                <div class="maint-meta">${remText} · ${item.obdLink}</div>
              </div>
              <button class="maint-done-btn" data-done-id="${item.id}">✓ Hecho</button>
            </div>
            <div class="progress-rail">
              <div class="progress-fill ${barCls}" style="width:${Math.max(3, pct)}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  renderSystem() {
    this.el.brakeSensSlider.value = state.settings.brakeSensitivity;
    this.el.brakeSensVal.textContent = SENS_LABELS[state.settings.brakeSensitivity] || 'Media';
    const calPct = state.settings.odoCalibrationPct || 0;
    this.el.odoCalSlider.value = calPct;
    this.el.odoCalVal.textContent = calPct === 0
      ? '0.0% (GPS directo)'
      : `${calPct > 0 ? '+' : ''}${calPct.toFixed(1)}%`;
    this.el.toggleSpeed.checked = state.settings.showSpeedometer;
    this.el.toggleAutoSimplify.checked = state.settings.autoSimplify;
    this.el.wakelockBadge.textContent = state.live.wakeLockActive ? 'Pantalla ON' : 'En espera';
    this.el.wakelockBadge.className = state.live.wakeLockActive ? 'pill-ok' : 'pill-muted';
  }
}
