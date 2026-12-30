// SwiftOS Tablet Sensors (GPS, Accelerometer Braking & Gravity+GPS Slope %, Wake Lock) + Driving Simulator
import { state, notify, savePersisted, addDrivenDistanceKm, autoCheckNewDrive } from './state.js';
import { estimateK12BGear } from './obd.js';

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function computeBearingDeg(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export class SensorController {
  constructor() {
    this.geoWatchId = null;
    this.wakeLock = null;
    this.simTimer = null;
    this.simElapsed = 0;

    // Low-pass filtered sensor values
    this.rawPitchDeg = 0;
    this.autoZeroPitchDeg = null;
    this.hasGravitySensor = false;
    this.hasLinearAccel = false;
    this.baselineGz = null;
    this.rawAccelLonG = 0;
    this.smoothSlopePct = 0;
    this.smoothGpsSlopePct = 0;
    this.hasGpsSlope = false;
    this.smoothAccelG = 0;

    // Hysteresis timers for STOPPED <-> DRIVING transitions
    this.movingSince = null;
    this.stoppedSince = null;
    this.lastGpsSpeed = 0;
    this.lastGpsTime = 0;
    this.gpsAccelerating = false;
    this.wasRollingBeforeStop = false;

    // Dedicated distance anchor (counts real driving + slow traffic, blocks indoor GPS drift!)
    this.anchorLat = null;
    this.anchorLon = null;
    this.anchorAlt = null;
    this.anchorTime = 0;

    // Pre-rollout position so the initial 0->5 km/h acceleration meters aren't lost
    this.preMoveLat = null;
    this.preMoveLon = null;
    this.preMoveAlt = null;
    this.preMoveTime = 0;

    // GPS altitude slope reference (works even on tablets without gyro or before calibration!)
    this.slopeRefAlt = null;
    this.slopeRefDistM = 0;

    this.lastPersistTime = 0;
    this.brakeHoldUntil = 0;
    this.tripClockTimer = null;
    this.lastClockTickMs = 0;
  }

  start() {
    this.initGPS();
    this.initMotionAndOrientation();
    this.requestWakeLock();

    // Increment Current Drive elapsed timer ONLY while actively driving (never ticks on desk or in Park!)
    this.lastClockTickMs = Date.now();
    this.tripClockTimer = setInterval(() => {
      const nowMs = Date.now();
      const dtSec = Math.min(10, Math.max(0, (nowMs - this.lastClockTickMs) / 1000));
      this.lastClockTickMs = nowMs;

      if (state.live.simulating || !state.live.driving || state.live.parkedHold) return;
      if (dtSec > 0) {
        state.trips.currentDriveSec = (state.trips.currentDriveSec || 0) + dtSec;
        notify('trips');
      }
    }, 2000);

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        this.requestWakeLock();
      }
    });
  }

  // Manual "P" (Parking) button — forces parked mode immediately until speed cleanly exceeds 5 km/h
  togglePark() {
    if (state.live.simulating) {
      this.stopSimulation();
    }

    if (state.live.driving || !state.live.parkedHold) {
      state.live.parkedHold = true;
      state.live.driving = false;
      state.live.speedKmh = 0;
      state.live.braking = false;
      state.live.menuUnlockedWhileDriving = false;
      this.wasRollingBeforeStop = false;
      this.movingSince = null;
      this.stoppedSince = null;
      this.brakeHoldUntil = 0;
      this.anchorLat = null;
      this.anchorLon = null;
      this.anchorAlt = null;
      savePersisted();
      notify('mode');
      notify('live');
      return true; // now in P
    } else {
      state.live.parkedHold = false;
      notify('mode');
      return false; // P released
    }
  }

  async requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      this.wakeLock = await navigator.wakeLock.request('screen');
      state.live.wakeLockActive = true;
      this.wakeLock.addEventListener('release', () => {
        state.live.wakeLockActive = false;
        notify('system');
      });
      notify('system');
    } catch (err) {
      state.live.wakeLockActive = false;
      notify('system');
    }
  }

  initGPS() {
    if (!('geolocation' in navigator)) return;

    this.geoWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (state.live.simulating) return;

        const now = performance.now();
        const nowWall = Date.now();
        const coords = pos.coords;
        const acc = coords.accuracy && !Number.isNaN(coords.accuracy) ? coords.accuracy : 20;
        state.live.gpsActive = true;
        state.live.gpsAccuracyM = Math.round(acc);

        const hasAlt = coords.altitude !== null && !Number.isNaN(coords.altitude);
        if (hasAlt) {
          state.live.altitudeM = Math.round(coords.altitude);
        }

        // Update live GPS coordinates for the ambient corner map (ignore coarse Wi-Fi/IP jumps > 150m if we already have a position)
        if (coords.latitude !== null && coords.longitude !== null) {
          const alreadyHasFix = state.live.lat !== null && state.live.lon !== null;
          if (!alreadyHasFix || acc <= 150) {
            const prevLat = state.live.lat;
            const prevLon = state.live.lon;
            state.live.lat = coords.latitude;
            state.live.lon = coords.longitude;
            this.realLat = coords.latitude;
            this.realLon = coords.longitude;
            if (acc <= 50) {
              state.settings.lastLat = Number(coords.latitude.toFixed(5));
              state.settings.lastLon = Number(coords.longitude.toFixed(5));
            }
            // Prefer chip GPS heading when moving; fallback to bearing between consecutive clean points
            const rawSpd = coords.speed !== null && coords.speed >= 0 ? coords.speed * 3.6 : 0;
            if (rawSpd >= 4 && coords.heading !== null && !Number.isNaN(coords.heading)) {
              state.live.headingDeg = coords.heading;
            } else if (prevLat !== null && prevLon !== null && rawSpd >= 4) {
              const stepM = haversineKm(prevLat, prevLon, coords.latitude, coords.longitude) * 1000;
              if (stepM >= 4) {
                state.live.headingDeg = computeBearingDeg(prevLat, prevLon, coords.latitude, coords.longitude);
              }
            }
          }
        }

        // Raw Doppler speed from GPS chip (m/s -> km/h). Suppress stationary drift (< 2.0 km/h).
        const hasDopplerSpeed = coords.speed !== null && !Number.isNaN(coords.speed) && coords.speed >= 0;
        let speedKmh = hasDopplerSpeed ? coords.speed * 3.6 : 0;
        if (speedKmh < 2.0) speedKmh = 0;

        // If GPS accuracy is poor (e.g. indoors > 35m), reject low-speed phantom spikes
        if (acc > 35 && speedKmh < 12) {
          speedKmh = 0;
        }

        // Update STOPPED/PARKED <-> DRIVING state FIRST (requires >= 5 km/h sustained for 1.2s to start!)
        const wasDriving = state.live.driving;
        this.updateDrivingState(speedKmh, acc, now);

        // If we just transitioned into EN MARCHA, check for auto-new-drive & anchor cleanly
        if (!wasDriving && state.live.driving) {
          const startedNew = autoCheckNewDrive(nowWall);
          if (startedNew) {
            savePersisted();
            notify('new_trip');
          }
          // Anchor from pre-move fix if recent & accurate so rollout meters aren't lost
          if (this.preMoveLat !== null && (now - this.preMoveTime) < 6000 && acc <= 25) {
            this.anchorLat = this.preMoveLat;
            this.anchorLon = this.preMoveLon;
            this.anchorAlt = this.preMoveAlt;
            this.anchorTime = this.preMoveTime;
          } else {
            this.anchorLat = coords.latitude;
            this.anchorLon = coords.longitude;
            this.anchorAlt = hasAlt ? coords.altitude : null;
            this.anchorTime = now;
          }
        }

        // Save pre-move fix while parked so when we cross 5 km/h we have a clean starting point
        if (!state.live.driving) {
          if (acc <= 25 && speedKmh < 3) {
            this.preMoveLat = coords.latitude;
            this.preMoveLon = coords.longitude;
            this.preMoveAlt = hasAlt ? coords.altitude : null;
            this.preMoveTime = now;
          }
          // Parked / indoor guard: NEVER accumulate distance or phantom speed below 5 km/h while stopped/in P!
          const shownSpeed = state.live.parkedHold ? 0 : (speedKmh >= 5 ? Math.round(speedKmh) : 0);
          state.live.speedKmh = (state.obd.status === 'connected' && state.obd.ecuSpeedKmh !== null)
            ? state.obd.ecuSpeedKmh
            : shownSpeed;
          this.lastGpsSpeed = speedKmh;
          this.lastGpsTime = now;
          this.refreshBrakeState(now);
          notify('live');
          return;
        }

        // === ACTIVE DRIVING MODE: High-Precision 3D + Doppler-Verified Odometry ===
        let steppedDistM = 0;
        if (this.anchorLat === null || this.anchorLon === null) {
          if (acc <= 35) {
            this.anchorLat = coords.latitude;
            this.anchorLon = coords.longitude;
            this.anchorAlt = hasAlt ? coords.altitude : null;
            this.anchorTime = now;
          }
        } else {
          const dtAnchorSec = Math.max(0.2, (now - this.anchorTime) / 1000);
          if (dtAnchorSec > 45) {
            if (acc <= 35) {
              this.anchorLat = coords.latitude;
              this.anchorLon = coords.longitude;
              this.anchorAlt = hasAlt ? coords.altitude : null;
              this.anchorTime = now;
            }
          } else if (acc <= 35) {
            const dist2DKm = haversineKm(this.anchorLat, this.anchorLon, coords.latitude, coords.longitude);
            const dist2DM = dist2DKm * 1000;

            // 3D slope-corrected distance (accounts for steep Guatemalan hills like San Cristóbal!)
            let dAlt = 0;
            if (hasAlt && this.anchorAlt !== null) {
              const rawDAlt = coords.altitude - this.anchorAlt;
              if (Math.abs(rawDAlt) < 25) dAlt = rawDAlt;
            }
            let dist3DM = Math.hypot(dist2DM, dAlt);

            // Adaptive noise gate: tight when rolling, strict when Doppler reads 0 (traffic creep)
            const minMoveM = speedKmh >= 3.0 ? 3.0 : Math.max(8.0, acc * 0.65);

            // Sanity cap (< 65 m/s) to reject GPS teleport glitches
            if (dist3DM >= minMoveM && dist3DM < dtAnchorSec * 65) {
              // Cross-check against Doppler velocity when rolling cleanly to suppress lateral GPS zigzag inflation
              if (hasDopplerSpeed && speedKmh >= 5 && dtAnchorSec <= 4.0) {
                const avgSpeedMs = ((speedKmh + Math.max(speedKmh * 0.5, this.lastGpsSpeed)) / 2) / 3.6;
                const dopplerM = avgSpeedMs * dtAnchorSec;
                // If position jumped noticeably farther than Doppler velocity allows, blend toward Doppler
                if (dopplerM > 2 && dist3DM > dopplerM * 1.28 + 3) {
                  dist3DM = dopplerM * 0.75 + dist3DM * 0.25;
                }
              }

              steppedDistM = dist3DM;
              if (speedKmh < 2.0 && acc <= 22) {
                const inferredKmh = (dist3DM / dtAnchorSec) * 3.6;
                if (inferredKmh >= 2.0 && inferredKmh <= 22) {
                  speedKmh = inferredKmh;
                }
              }

              state.trips.lastMovementTs = nowWall;
              addDrivenDistanceKm(dist3DM / 1000, 0, true);

              this.anchorLat = coords.latitude;
              this.anchorLon = coords.longitude;
              this.anchorAlt = hasAlt ? coords.altitude : null;
              this.anchorTime = now;

              if (now - this.lastPersistTime > 6000) {
                savePersisted();
                this.lastPersistTime = now;
              }
              notify('trips');
            }
          }
        }

        if (speedKmh >= 2.5) {
          state.trips.lastMovementTs = nowWall;
        }

        // GPS Altitude-based Road Slope (%) — works even without gyroscope or manual mount calibration!
        if (hasAlt && steppedDistM > 0) {
          if (this.slopeRefAlt === null) {
            this.slopeRefAlt = coords.altitude;
            this.slopeRefDistM = 0;
          } else {
            this.slopeRefDistM += steppedDistM;
            if (this.slopeRefDistM >= 35) {
              const dAlt = coords.altitude - this.slopeRefAlt;
              const rawGpsSlope = Math.max(-22, Math.min(22, (dAlt / this.slopeRefDistM) * 100));
              this.smoothGpsSlopePct = this.hasGpsSlope
                ? this.smoothGpsSlopePct * 0.55 + rawGpsSlope * 0.45
                : rawGpsSlope;
              this.hasGpsSlope = true;
              this.slopeRefAlt = coords.altitude;
              this.slopeRefDistM = 0;

              // Use GPS slope automatically if tablet lacks gravity sensor OR hasn't been calibrated yet
              if (!this.hasGravitySensor || !state.settings.mountCalibrated) {
                state.live.slopePct = Math.abs(this.smoothGpsSlopePct) < 0.4 ? 0 : this.smoothGpsSlopePct;
                state.live.pitchDeg = (Math.atan(state.live.slopePct / 100) * 180) / Math.PI;
              }
            }
          }
        }

        // GPS deceleration & traffic-stop brake detection (works reliably even on tablets without gyroscope!)
        const sens = state.settings.brakeSensitivity || 3; // 1 (strict) .. 5 (very sensitive)
        const gpsDecelThreshold = 0.13 - sens * 0.015; // sens=3 -> 0.085g (~3 km/h drop in 1s)

        if (this.lastGpsTime > 0 && now - this.lastGpsTime < 3000) {
          const dtSec = (now - this.lastGpsTime) / 1000;
          const dvKmh = speedKmh - this.lastGpsSpeed;
          const gpsDecelG = (dvKmh / 3.6) / (9.81 * Math.max(0.25, dtSec));

          this.gpsAccelerating = dvKmh > 2.0;

          if (gpsDecelG < -gpsDecelThreshold && this.lastGpsSpeed >= 4) {
            this.brakeHoldUntil = Math.max(this.brakeHoldUntil, now + 1300);
          }
        }

        if (speedKmh >= 4) {
          this.wasRollingBeforeStop = true;
        }
        // Clear brake hold immediately once accelerating cleanly away from a stop
        if (speedKmh >= 3 && this.gpsAccelerating) {
          this.brakeHoldUntil = 0;
        }

        this.lastGpsSpeed = speedKmh;
        this.lastGpsTime = now;

        // If OBD-II is connected and providing ECU speed, prefer ECU speed; otherwise GPS
        if (state.obd.status === 'connected' && state.obd.ecuSpeedKmh !== null) {
          state.live.speedKmh = state.obd.ecuSpeedKmh;
        } else {
          state.live.speedKmh = Math.round(speedKmh);
        }

        this.refreshBrakeState(now);
        notify('live');
      },
      (err) => {
        console.warn('[SwiftOS GPS]', err.message);
        state.live.gpsActive = false;
        notify('live');
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 10000
      }
    );
  }

  initMotionAndOrientation() {
    // DeviceMotion: works on 100% of Android tablets using the 3-axis accelerometer (NO gyroscope required!)
    // Reads BOTH real-time road slope (%) from gravity vector AND braking G-force -> 3D Swift brake lights
    window.addEventListener('devicemotion', (e) => {
      if (state.live.simulating) return;

      // 1) Gravity-vector Pitch / Road Slope (%)
      const ag = e.accelerationIncludingGravity;
      if (ag && (ag.x || ag.y || ag.z)) {
        const gx = ag.x || 0;
        const gy = ag.y || 0;
        const gz = ag.z || 0;
        const gMag = Math.hypot(gx, gy, gz);
        if (gMag > 4.0) {
          this.hasGravitySensor = true;
          // Tablet mounted facing the driver (+Z points toward driver/rear).
          // Climbing uphill pitches car nose UP -> screen tilts slightly down -> gz becomes more negative -> -gz > 0 (+% uphill).
          const pitchDeg = (Math.atan2(-gz, Math.hypot(gx, gy)) * 180) / Math.PI;
          this.rawPitchDeg = pitchDeg;

          if (this.autoZeroPitchDeg === null) {
            this.autoZeroPitchDeg = pitchDeg;
          }

          const refZero = state.settings.mountCalibrated
            ? (state.settings.pitchOffsetDeg || 0)
            : this.autoZeroPitchDeg;
          const calibratedPitch = pitchDeg - refZero;
          const rawSlope = Math.tan((calibratedPitch * Math.PI) / 180) * 100;
          const clampedSlope = Math.max(-25, Math.min(25, rawSlope));

          // Smooth low-pass filter so bumps & potholes don't bounce the readout
          this.smoothSlopePct = this.smoothSlopePct * 0.90 + clampedSlope * 0.10;

          // If mount is calibrated, OR if GPS altitude slope isn't available yet, display live accelerometer slope
          if (state.settings.mountCalibrated || !this.hasGpsSlope) {
            state.live.pitchDeg = calibratedPitch;
            state.live.slopePct = Math.abs(this.smoothSlopePct) < 0.4 ? 0 : this.smoothSlopePct;
            notify('live');
          }
        }
      }

      // 2) Braking Detection -> 3D Swift Stops!
      // Works on tablets WITH linear acceleration AND tablets WITHOUT gyroscope (high-pass filter on gravity Z!)
      const acc = e.acceleration;
      const hasRealLinear = acc && (Math.abs(acc.x || 0) > 0.001 || Math.abs(acc.y || 0) > 0.001 || Math.abs(acc.z || 0) > 0.001);
      if (hasRealLinear) this.hasLinearAccel = true;

      let lonG = null;
      if (this.hasLinearAccel && acc && acc.z !== null) {
        lonG = (acc.z || 0) / 9.81;
      } else if (ag && ag.z !== null) {
        // High-pass filter separates fast braking impulse from slow gravity/hill tilt!
        const gz = ag.z || 0;
        if (this.baselineGz === null) this.baselineGz = gz;
        this.baselineGz = this.baselineGz * 0.95 + gz * 0.05;
        lonG = (gz - this.baselineGz) / 9.81;
      }

      if (lonG !== null) {
        this.rawAccelLonG = lonG;
        const calibratedG = this.hasLinearAccel ? lonG - (state.settings.accelLonOffset || 0) : lonG;
        this.smoothAccelG = this.smoothAccelG * 0.65 + calibratedG * 0.35;
        state.live.accelLonG = this.smoothAccelG;

        // Sensitivity 1 (strict: 0.16g) -> 3 (normal: 0.10g) -> 5 (very sensitive: 0.055g)
        const thresholdG = 0.185 - (state.settings.brakeSensitivity || 3) * 0.026;
        const now = performance.now();

        // Trigger brake lights when decelerating while rolling (suppressed if GPS confirms we are accelerating)
        if (state.live.speedKmh >= 3 && !this.gpsAccelerating && this.smoothAccelG > thresholdG) {
          this.brakeHoldUntil = Math.max(this.brakeHoldUntil, now + 1150);
        }

        this.refreshBrakeState(now);
      }
    });

    // Secondary DeviceOrientation fallback (only if devicemotion gravity never fires)
    window.addEventListener('deviceorientation', (e) => {
      if (state.live.simulating || this.hasGravitySensor) return;
      if (e.beta === null && e.gamma === null) return;
      const angle = screen.orientation?.angle ?? 0;
      let pitch = 0;
      if (angle === 90) pitch = -(e.gamma || 0);
      else if (angle === 270 || angle === -90) pitch = e.gamma || 0;
      else pitch = e.beta || 0;

      this.rawPitchDeg = pitch;
      if (this.autoZeroPitchDeg === null) this.autoZeroPitchDeg = pitch;
      const refZero = state.settings.mountCalibrated
        ? (state.settings.pitchOffsetDeg || 0)
        : this.autoZeroPitchDeg;
      const calibratedPitch = pitch - refZero;
      const rawSlope = Math.tan((calibratedPitch * Math.PI) / 180) * 100;
      const clampedSlope = Math.max(-25, Math.min(25, rawSlope));
      this.smoothSlopePct = this.smoothSlopePct * 0.88 + clampedSlope * 0.12;

      if (state.settings.mountCalibrated || !this.hasGpsSlope) {
        state.live.pitchDeg = calibratedPitch;
        state.live.slopePct = Math.abs(this.smoothSlopePct) < 0.4 ? 0 : this.smoothSlopePct;
        notify('live');
      }
    });
  }

  refreshBrakeState(now) {
    // Stops stay lit during active deceleration OR while held at a traffic light / stop in EN MARCHA!
    const heldAtTrafficLight = state.live.driving && this.wasRollingBeforeStop && state.live.speedKmh < 2;
    const brakingNow = now < this.brakeHoldUntil || heldAtTrafficLight;
    if (brakingNow !== state.live.braking) {
      state.live.braking = brakingNow;
      notify('live');
    }
  }

  calibrateMount() {
    state.settings.pitchOffsetDeg = this.rawPitchDeg;
    state.settings.accelLonOffset = this.rawAccelLonG;
    state.settings.mountCalibrated = true;
    this.autoZeroPitchDeg = this.rawPitchDeg;
    this.baselineGz = null;
    this.smoothSlopePct = 0;
    this.smoothAccelG = 0;
    state.live.pitchDeg = 0;
    state.live.slopePct = 0;
    state.live.accelLonG = 0;
    savePersisted();
    notify('all');
  }

  updateDrivingState(speedKmh, acc, now) {
    // Enter EN MARCHA cleanly only when truly rolling >= 5 km/h for 1.2s with decent GPS fix
    // (Prevents indoor/desk GPS wander from ever triggering fake driving or phantom km!)
    if (speedKmh >= 5 && acc <= 35) {
      this.stoppedSince = null;
      if (!this.movingSince) this.movingSince = now;
      if (!state.live.driving && now - this.movingSince >= 1200) {
        state.live.driving = true;
        state.live.parkedHold = false;
        state.live.menuUnlockedWhileDriving = false;
        notify('mode');
      }
    } else if (speedKmh < 2.0) {
      this.movingSince = null;
      if (!this.stoppedSince) this.stoppedSince = now;
      // Traffic-friendly grace window: stay in EN MARCHA during traffic/red lights (return to DETENIDO after 45s stopped)
      if (state.live.driving && now - this.stoppedSince >= 45000) {
        state.live.driving = false;
        this.wasRollingBeforeStop = false;
        state.live.menuUnlockedWhileDriving = false;
        savePersisted();
        notify('mode');
      }
    } else {
      // Between 2 and 5 km/h: if already driving (traffic crawl), don't reset stopped timer; if parked, don't start driving!
      if (!state.live.driving) {
        this.movingSince = null;
      } else {
        this.stoppedSince = null;
      }
    }
  }

  // Realistic Guatemala Route + Suzuki Swift 1.2 K12B Simulator (for testing at home!)
  toggleSimulation(forceValue = null) {
    const next = forceValue !== null ? forceValue : !state.live.simulating;
    if (next) {
      this.startSimulation();
    } else {
      this.stopSimulation();
    }
  }

  startSimulation() {
    if (this.simTimer) clearInterval(this.simTimer);
    state.live.simulating = true;
    state.live.parkedHold = false;
    state.live.gpsActive = true;
    state.live.gpsAccuracyM = 4;
    state.obd.status = 'simulated';
    state.obd.deviceName = 'Simulador K12B (Demo)';
    this.simElapsed = 0;
    // Follow actual Calzada Aguilar Batres (straight real highway segment in Guatemala!) during DEMO
    this.simLat = 14.5602;
    this.simLon = -90.5621;
    this.simHeading = 24;

    // Start rolling smoothly into driving mode
    this.simTimer = setInterval(() => {
      this.simElapsed += 0.2;
      const t = this.simElapsed;

      // 36-second scenic loop: accelerate -> climb hill (like San Lucas) -> brake -> cruise -> slow down
      const cycle = t % 36;
      let speed = 0;
      let braking = false;
      let slope = 0;

      if (cycle < 5) {
        // Accelerating out cleanly (0 -> 58 km/h)
        speed = (cycle / 5) * 58;
        slope = 1.5;
      } else if (cycle < 15) {
        // Climbing Guatemalan highway hill (58 -> 76 km/h)
        const p = (cycle - 5) / 10;
        speed = 58 + Math.sin(p * Math.PI) * 18;
        slope = 2.5 + Math.sin(p * Math.PI) * 6.2; // up to +8.7% incline!
      } else if (cycle < 19) {
        // Braking for traffic / curve (62 -> 24 km/h) -> STOPS LIGHT UP!
        const p = (cycle - 15) / 4;
        speed = 62 - p * 38;
        braking = true;
        slope = 1.0 - p * 3.5;
      } else if (cycle < 29) {
        // Descending smooth cruise (24 -> 84 km/h)
        const p = (cycle - 19) / 10;
        speed = 24 + Math.min(1, p * 1.4) * 60;
        slope = -3.8 + Math.cos(p * Math.PI) * 1.6;
      } else if (cycle < 33) {
        // Braking to a red light (84 -> 0 km/h)
        const p = (cycle - 29) / 4;
        speed = Math.max(0, 84 * (1 - p));
        braking = speed > 2;
        slope = -0.5;
      } else {
        // Brief pause at traffic light (0 km/h) -> lets you see STOPPED state too
        speed = 0;
        braking = true;
        slope = 0;
      }

      const prevAlt = state.live.altitudeM ?? 1510;
      const distStepM = (speed / 3.6) * 0.2;
      const newAlt = Math.max(1450, Math.min(2150, prevAlt + distStepM * (slope / 100)));

      // In DEMO mode, advance Current Drive & Trip B live (without corrupting real odometer!)
      if (distStepM > 0.1) {
        addDrivenDistanceKm(distStepM / 1000, 0.2, false);
        // Stay cleanly on real Calzada Aguilar Batres heading NNE (24 deg)
        const hRad = (this.simHeading * Math.PI) / 180;
        const dLatDeg = (distStepM * Math.cos(hRad)) / 111111;
        const dLonDeg = (distStepM * Math.sin(hRad)) / (111111 * Math.cos((this.simLat * Math.PI) / 180));
        this.simLat += dLatDeg;
        this.simLon += dLonDeg;
        if (this.simLat > 14.6020) {
          this.simLat = 14.5602;
          this.simLon = -90.5621;
        }
      }

      state.live.lat = this.simLat;
      state.live.lon = this.simLon;
      state.live.headingDeg = this.simHeading;
      state.live.speedKmh = Math.round(speed);
      state.live.altitudeM = Math.round(newAlt);
      state.live.slopePct = Number(slope.toFixed(1));
      state.live.braking = braking;
      state.live.accelLonG = braking ? 0.24 : speed > 5 ? -0.06 : 0;
      state.live.pitchDeg = Number((Math.atan(slope / 100) * 180 / Math.PI).toFixed(1));

      // Drive/Stopped mode switching during simulation (matches 5 km/h real threshold!)
      const shouldDrive = speed >= 5;
      if (shouldDrive !== state.live.driving) {
        state.live.driving = shouldDrive;
        if (shouldDrive) state.live.menuUnlockedWhileDriving = false;
        notify('mode');
      }

      // Realistic Suzuki Swift 1.2 K12B 5-MT OBD-II telemetry
      let gear = 'N';
      let rpm = 760;
      if (speed > 2) {
        if (speed < 22) gear = '1';
        else if (speed < 42) gear = '2';
        else if (speed < 62) gear = '3';
        else if (speed < 80) gear = '4';
        else gear = '5';

        const gearRatios = { '1': 142, '2': 78, '3': 51, '4': 37.5, '5': 30.8 };
        rpm = Math.round(Math.max(850, speed * gearRatios[gear] + (slope > 4 ? 220 : 0)));
      }

      state.obd.rpm = rpm;
      state.obd.ecuSpeedKmh = state.live.speedKmh;
      state.obd.gear = estimateK12BGear(rpm, state.live.speedKmh);
      state.obd.coolantC = Math.round(89 + (slope > 5 ? 3 : 0) + Math.sin(t * 0.15) * 1.2);
      state.obd.voltageV = Number((14.15 + Math.sin(t * 0.4) * 0.08).toFixed(2));
      state.obd.stftPct = Number((Math.sin(t * 0.7) * 2.1).toFixed(1));
      state.obd.ltftPct = 1.6;
      state.obd.throttlePct = braking ? 12 : Math.min(78, Math.round(14 + speed * 0.45 + Math.max(0, slope * 3)));
      state.obd.engineLoadPct = braking ? 18 : Math.min(88, Math.round(22 + speed * 0.4 + Math.max(0, slope * 4.5)));
      state.obd.dtcs = [];

      notify('live');
      notify('obd');
      notify('trips');
    }, 200);

    notify('all');
  }

  stopSimulation() {
    if (this.simTimer) {
      clearInterval(this.simTimer);
      this.simTimer = null;
    }
    state.live.simulating = false;
    state.live.speedKmh = 0;
    state.live.braking = false;
    state.live.driving = false;
    state.live.menuUnlockedWhileDriving = false;

    // Restore real GPS position immediately on stopping DEMO so map never jumps minutes later!
    state.live.lat = this.realLat ?? state.settings.lastLat ?? null;
    state.live.lon = this.realLon ?? state.settings.lastLon ?? null;
    state.live.headingDeg = 0;

    if (state.obd.status === 'simulated') {
      state.obd.status = 'disconnected';
      state.obd.deviceName = '';
      state.obd.coolantC = null;
      state.obd.voltageV = null;
      state.obd.rpm = null;
      state.obd.ecuSpeedKmh = null;
      state.obd.gear = 'N';
      state.obd.stftPct = null;
      state.obd.ltftPct = null;
      state.obd.throttlePct = null;
      state.obd.engineLoadPct = null;
    }
    notify('all');
  }
}
