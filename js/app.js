// SwiftOS Entry Point
import { subscribe } from './state.js';
import { SwiftScene3D } from './scene3d.js';
import { AmbientMapController } from './map.js';
import { SensorController } from './sensors.js';
import { OBDBLEController } from './obd.js';
import { UIController } from './ui.js';

function registerServiceWorker() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('[SwiftOS] SW registration skipped:', err);
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  registerServiceWorker();

  const canvasContainer = document.getElementById('canvas-container');
  const scene3d = new SwiftScene3D(canvasContainer);
  const ambientMap = new AmbientMapController(
    document.getElementById('ambient-map-wrap'),
    document.getElementById('ambient-map-canvas'),
    document.getElementById('map-overlay-controls'),
    document.getElementById('compass-needle'),
    document.getElementById('compass-dir')
  );
  const sensors = new SensorController();
  const obd = new OBDBLEController();
  const ui = new UIController({ scene3d, sensors, obd, ambientMap });

  subscribe((topic) => {
    if (topic === 'all') {
      ui.renderAll();
      ambientMap.syncVisibility();
      ambientMap.onLocationUpdate();
    } else if (topic === 'mode') {
      ui.renderMode();
      ui.renderLive();
      ambientMap.syncVisibility();
    } else if (topic === 'live') {
      ui.renderLive();
      ambientMap.onLocationUpdate();
    } else if (topic === 'trips') {
      ui.renderTrips();
    } else if (topic === 'new_trip') {
      ui.renderTrips();
      ui.showToast('Nuevo viaje detectado automáticamente');
    } else if (topic === 'obd') {
      ui.renderLive();
      ui.renderHealthAndMaintenance();
    } else if (topic === 'system') {
      ui.renderSystem();
      ambientMap.syncVisibility();
    }
  });

  ambientMap.syncVisibility();
  sensors.start();
});
