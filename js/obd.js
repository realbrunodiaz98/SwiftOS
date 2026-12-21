// SwiftOS Web Bluetooth (BLE) ELM327 Driver + Suzuki Swift 1.2 K12B (ZC72S 5-MT) Analyzer
import { state, notify } from './state.js';

// Common BLE GATT Service & Characteristic UUIDs used by ELM327 BLE adapters
// (Vgate iCar Pro BLE, Veepeak OBDCheck BLE, Konnwei BLE, LELink, Nordic UART)
const BLE_PROFILES = [
  {
    name: 'Standard FFF0 (Vgate / Veepeak)',
    service: '0000fff0-0000-1000-8000-00805f9b34fb',
    notifyChar: '0000fff1-0000-1000-8000-00805f9b34fb',
    writeChar: '0000fff2-0000-1000-8000-00805f9b34fb'
  },
  {
    name: 'Standard FFE0 (HM-10 / ELM327 BLE)',
    service: '0000ffe0-0000-1000-8000-00805f9b34fb',
    notifyChar: '0000ffe1-0000-1000-8000-00805f9b34fb',
    writeChar: '0000ffe1-0000-1000-8000-00805f9b34fb'
  },
  {
    name: 'Standard 18F0 (Vgate Pro 4.0)',
    service: '000018f0-0000-1000-8000-00805f9b34fb',
    notifyChar: '00002af0-0000-1000-8000-00805f9b34fb',
    writeChar: '00002af1-0000-1000-8000-00805f9b34fb'
  },
  {
    name: 'Nordic UART',
    service: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
    notifyChar: '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
    writeChar: '6e400002-b5a3-f393-e0a9-e50e24dcca9e'
  }
];

/**
 * Exact 5-Speed Manual Gear Estimator for 2015 Suzuki Swift 1.2 K12B (ZC72S)
 * Factory ratios (approx): 1st=3.545, 2nd=1.904, 3rd=1.280, 4th=0.966, 5th=0.783, Final=4.294
 * Tire: 175/65R15 (~1.91m circumference) -> RPM per km/h per gear:
 */
const K12B_RPM_PER_KMH = [
  { gear: '1', ratio: 133.5 },
  { gear: '2', ratio: 71.7 },
  { gear: '3', ratio: 48.2 },
  { gear: '4', ratio: 36.4 },
  { gear: '5', ratio: 29.5 }
];

export function estimateK12BGear(rpm, speedKmh) {
  if (!rpm || rpm < 500 || !speedKmh || speedKmh < 4) return 'N';
  const measured = rpm / speedKmh;
  let best = 'N';
  let bestErr = Infinity;
  for (const g of K12B_RPM_PER_KMH) {
    const relErr = Math.abs(measured - g.ratio) / g.ratio;
    if (relErr < bestErr) {
      bestErr = relErr;
      best = g.gear;
    }
  }
  // If clutch is pressed or coasting in neutral, RPM/speed won't match any gear cleanly
  return bestErr <= 0.16 ? best : 'N';
}

export class OBDBLEController {
  constructor() {
    this.device = null;
    this.server = null;
    this.writeChar = null;
    this.notifyChar = null;
    this.rxBuffer = '';
    this.pendingResolve = null;
    this.pollTimer = null;
    this.pollIndex = 0;
    this.isPolling = false;
    this.decoder = new TextDecoder();
    this.encoder = new TextEncoder();
  }

  isSupported() {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  async connect() {
    if (!this.isSupported()) {
      state.obd.status = 'error';
      state.obd.lastError = 'Web Bluetooth requiere Chrome en Android o Desktop sobre HTTPS.';
      notify('obd');
      throw new Error(state.obd.lastError);
    }

    if (state.live.simulating) {
      state.live.simulating = false;
    }

    state.obd.status = 'connecting';
    state.obd.lastError = '';
    notify('obd');

    try {
      const optionalServices = BLE_PROFILES.map((p) => p.service);
      this.device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices
      });

      this.device.addEventListener('gattserverdisconnected', () => {
        this.handleDisconnect();
      });

      this.server = await this.device.gatt.connect();

      // Find matching ELM327 BLE GATT service
      let matched = false;
      for (const profile of BLE_PROFILES) {
        try {
          const svc = await this.server.getPrimaryService(profile.service);
          this.notifyChar = await svc.getCharacteristic(profile.notifyChar);
          this.writeChar = await svc.getCharacteristic(profile.writeChar);
          matched = true;
          break;
        } catch {
          // Try next profile
        }
      }

      if (!matched) {
        throw new Error('No se encontró un servicio OBD-II BLE compatible en este dispositivo.');
      }

      await this.notifyChar.startNotifications();
      this.notifyChar.addEventListener('characteristicvaluechanged', (e) => {
        this.onNotify(e);
      });

      // Initialize ELM327 cleanly
      await this.sendCommand('ATZ', 1800);
      await this.sendCommand('ATE0', 600);
      await this.sendCommand('ATL0', 600);
      await this.sendCommand('ATS0', 600);
      await this.sendCommand('ATH0', 600);
      await this.sendCommand('ATSP0', 800);

      state.obd.status = 'connected';
      state.obd.deviceName = this.device.name || 'OBD-II BLE';
      notify('obd');

      this.startPolling();
    } catch (err) {
      this.disconnect();
      state.obd.status = 'error';
      state.obd.lastError = err.message || 'No se pudo conectar al adaptador BLE.';
      notify('obd');
      throw err;
    }
  }

  disconnect() {
    this.stopPolling();
    if (this.device && this.device.gatt?.connected) {
      try {
        this.device.gatt.disconnect();
      } catch {}
    }
    this.handleDisconnect();
  }

  handleDisconnect() {
    this.stopPolling();
    this.server = null;
    this.writeChar = null;
    this.notifyChar = null;
    if (state.obd.status !== 'simulated') {
      state.obd.status = 'disconnected';
      state.obd.deviceName = '';
      notify('obd');
    }
  }

  onNotify(event) {
    const chunk = this.decoder.decode(event.target.value);
    this.rxBuffer += chunk;
    if (this.rxBuffer.includes('>')) {
      const response = this.rxBuffer.replace(/>/g, '').trim();
      this.rxBuffer = '';
      if (this.pendingResolve) {
        const res = this.pendingResolve;
        this.pendingResolve = null;
        res(response);
      }
    }
  }

  sendCommand(cmd, timeoutMs = 1200) {
    return new Promise(async (resolve) => {
      if (!this.writeChar) return resolve('');
      this.rxBuffer = '';
      let done = false;

      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          this.pendingResolve = null;
          resolve(this.rxBuffer.trim());
        }
      }, timeoutMs);

      this.pendingResolve = (val) => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve(val);
        }
      };

      try {
        const bytes = this.encoder.encode(cmd + '\r');
        if (this.writeChar.properties.writeWithoutResponse) {
          await this.writeChar.writeValueWithoutResponse(bytes);
        } else {
          await this.writeChar.writeValue(bytes);
        }
      } catch (err) {
        clearTimeout(timer);
        this.pendingResolve = null;
        resolve('');
      }
    });
  }

  startPolling() {
    this.stopPolling();
    const pids = ['010C', '010D', '0105', '0142', '0106', '0107', '0111', '0104'];

    const step = async () => {
      if (state.obd.status !== 'connected' || this.isPolling) return;
      this.isPolling = true;
      try {
        const pid = pids[this.pollIndex % pids.length];
        this.pollIndex++;
        const resp = await this.sendCommand(pid, 900);
        this.parseMode01(pid, resp);
        notify('obd');
      } finally {
        this.isPolling = false;
      }
    };

    this.pollTimer = setInterval(step, 260);
  }

  stopPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.isPolling = false;
  }

  parseMode01(pid, raw) {
    if (!raw || raw.includes('NODATA') || raw.includes('ERROR')) return;
    const clean = raw.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
    const header = '41' + pid.slice(2);
    const idx = clean.indexOf(header);
    if (idx === -1) return;

    const dataHex = clean.slice(idx + 4);
    const A = parseInt(dataHex.slice(0, 2), 16);
    const B = parseInt(dataHex.slice(2, 4), 16);
    if (Number.isNaN(A)) return;

    switch (pid) {
      case '010C': // RPM
        if (!Number.isNaN(B)) {
          state.obd.rpm = Math.round(((A * 256) + B) / 4);
          state.obd.gear = estimateK12BGear(state.obd.rpm, state.obd.ecuSpeedKmh ?? state.live.speedKmh);
        }
        break;
      case '010D': // Vehicle Speed (km/h)
        state.obd.ecuSpeedKmh = A;
        state.live.speedKmh = A;
        state.obd.gear = estimateK12BGear(state.obd.rpm, A);
        break;
      case '0105': // Coolant Temp (°C)
        state.obd.coolantC = A - 40;
        break;
      case '0142': // Control Module Voltage (V)
        if (!Number.isNaN(B)) {
          state.obd.voltageV = Number((((A * 256) + B) / 1000).toFixed(2));
        }
        break;
      case '0106': // Short Term Fuel Trim (%)
        state.obd.stftPct = Number((((A - 128) * 100) / 128).toFixed(1));
        break;
      case '0107': // Long Term Fuel Trim (%)
        state.obd.ltftPct = Number((((A - 128) * 100) / 128).toFixed(1));
        break;
      case '0111': // Throttle Position (%)
        state.obd.throttlePct = Math.round((A * 100) / 255);
        break;
      case '0104': // Calculated Engine Load (%)
        state.obd.engineLoadPct = Math.round((A * 100) / 255);
        break;
    }
  }

  async readDTCs() {
    if (state.obd.status === 'simulated') {
      state.obd.dtcs = [];
      notify('obd');
      return [];
    }
    if (state.obd.status !== 'connected') return null;

    this.stopPolling();
    const raw = await this.sendCommand('03', 1800);
    const dtcs = this.decodeDTCResponse(raw);
    state.obd.dtcs = dtcs;
    notify('obd');
    this.startPolling();
    return dtcs;
  }

  decodeDTCResponse(raw) {
    if (!raw || raw.includes('NODATA')) return [];
    const clean = raw.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
    const idx = clean.indexOf('43');
    if (idx === -1) return [];
    const payload = clean.slice(idx + 2);
    const prefixes = ['P', 'C', 'B', 'U'];
    const codes = [];

    for (let i = 0; i + 3 < payload.length; i += 4) {
      const chunk = payload.slice(i, i + 4);
      if (chunk === '0000') continue;
      const firstNibble = parseInt(chunk[0], 16);
      const prefix = prefixes[(firstNibble >> 2) & 0x03];
      const secondDigit = firstNibble & 0x03;
      codes.push(`${prefix}${secondDigit}${chunk.slice(1)}`);
    }
    return [...new Set(codes)];
  }
}
