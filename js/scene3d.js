// SwiftOS 3D Engine — Procedural 2015 Suzuki Swift (ZC72S) + Toybox Paint/Wraps + Model 3 Lane
import { state, RIM_OPTIONS } from './state.js';

let THREE = null;

export class SwiftScene3D {
  constructor(container) {
    this.container = container;
    this.ready = false;
    this.disposed = false;

    // Camera orbit angles (radians)
    this.targetAzimuth = -0.58; // Rear 3/4 showcase angle
    this.targetPolar = 1.24;
    this.targetDist = 5.4;

    this.azimuth = this.targetAzimuth;
    this.polar = this.targetPolar;
    this.dist = this.targetDist;

    this.isDragging = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;
    this.velAzimuth = 0;
    this.velPolar = 0;

    this.laneOffset = 0;
    this.wheelAngle = 0;
    this.chameleonPhase = 0;
    this.brakeGlowCurrent = 0;
    this.clockLast = performance.now();

    // Mesh references
    this.carGroup = null;
    this.bodyMesh = null;
    this.roofMesh = null;
    this.mirrorCaps = [];
    this.bodyMaterial = null;
    this.roofMaterial = null;
    this.rimMaterial = null;
    this.brakeLightMaterials = [];
    this.brakeRoadLight = null;
    this.brakeRoadGlowMesh = null;
    this.wheels = [];
    this.laneDashes = [];
    this.plateTexture = null;
    this.plateCanvas = null;
    this.bodyWrapTexture = null;
    this.roofWrapTexture = null;

    this.init();
  }

  async init() {
    try {
      THREE = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
    } catch (err) {
      console.warn('[SwiftOS 3D] Three.js unavailable, showing clean fallback:', err);
      this.renderOfflineFallback();
      return;
    }

    const width = this.container.clientWidth || 720;
    const height = this.container.clientHeight || 540;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07090d);
    this.scene.fog = new THREE.FogExp2(0x07090d, 0.042);

    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 120);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = false; // Fast & crisp on tablet GPU

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // Procedural Studio Environment Map for authentic Liquid Chrome & Chameleon reflections
    this.buildStudioEnvironment();
    this.buildLighting();
    this.buildHighway();
    this.buildSuzukiSwift();

    this.updateAppearance();
    this.attachPointerControls();

    window.addEventListener('resize', () => this.onResize());
    this.ready = true;
    this.animate();
  }

  renderOfflineFallback() {
    this.container.innerHTML = `
      <div class="fallback-stage">
        <div class="fallback-badge">MODO SIN CONEXIÓN INICIAL</div>
        <div class="fallback-title">Abre SwiftOS una vez con Wi-Fi para guardar el motor 3D offline</div>
        <div class="fallback-sub">Todos tus sensores, GPS, OBD-II BLE y panel de salud siguen funcionando.</div>
      </div>
    `;
  }

  buildStudioEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0a0d14);

    // Overhead softbox strips (Tesla studio look — gives crisp chrome reflections!)
    const stripMatBright = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const stripMatCool = new THREE.MeshBasicMaterial({ color: 0x8eb8ff });
    const stripMatWarm = new THREE.MeshBasicMaterial({ color: 0xffe4c4 });

    const topStrip1 = new THREE.Mesh(new THREE.PlaneGeometry(18, 2.2), stripMatBright);
    topStrip1.position.set(0, 9, 0);
    topStrip1.rotation.x = Math.PI / 2;
    envScene.add(topStrip1);

    const sideStripL = new THREE.Mesh(new THREE.PlaneGeometry(16, 1.4), stripMatCool);
    sideStripL.position.set(-10, 4.2, 0);
    sideStripL.rotation.y = Math.PI / 2;
    envScene.add(sideStripL);

    const sideStripR = new THREE.Mesh(new THREE.PlaneGeometry(16, 1.4), stripMatWarm);
    sideStripR.position.set(10, 4.2, 0);
    sideStripR.rotation.y = -Math.PI / 2;
    envScene.add(sideStripR);

    const horizonRing = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 16, 1.2, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x263147, side: THREE.BackSide })
    );
    horizonRing.position.y = 0.8;
    envScene.add(horizonRing);

    const rt = pmrem.fromScene(envScene, 0.03);
    this.scene.environment = rt.texture;
    pmrem.dispose();
  }

  buildLighting() {
    const hemi = new THREE.HemisphereLight(0xdce8ff, 0x111520, 0.9);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(5, 8, 6);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x7aa7ff, 1.25);
    rim.position.set(-6, 5, -6);
    this.scene.add(rim);

    // Red glow cast onto road behind the Swift when braking
    this.brakeRoadLight = new THREE.PointLight(0xff1e32, 0, 5.5, 2);
    this.brakeRoadLight.position.set(0, 0.72, -2.25);
    this.scene.add(this.brakeRoadLight);
  }

  buildHighway() {
    // Dark minimal asphalt plane
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x0b0e14,
      roughness: 0.82,
      metalness: 0.15
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(40, 120), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0;
    this.scene.add(road);

    // Subtle Tesla-style solid lane boundary lines (left & right of Swift)
    const laneLineMat = new THREE.MeshBasicMaterial({
      color: 0x3b485e,
      transparent: true,
      opacity: 0.58
    });
    const laneGeo = new THREE.PlaneGeometry(0.065, 90);

    const leftLane = new THREE.Mesh(laneGeo, laneLineMat);
    leftLane.rotation.x = -Math.PI / 2;
    leftLane.position.set(-1.55, 0.005, 0);
    this.scene.add(leftLane);

    const rightLane = new THREE.Mesh(laneGeo, laneLineMat);
    rightLane.rotation.x = -Math.PI / 2;
    rightLane.position.set(1.55, 0.005, 0);
    this.scene.add(rightLane);

    // Outer dashed adjacent lane markers (scroll with speed!)
    const dashGeo = new THREE.PlaneGeometry(0.055, 2.2);
    const dashMat = new THREE.MeshBasicMaterial({
      color: 0x2a3447,
      transparent: true,
      opacity: 0.52
    });
    this.laneDashes = [];
    for (let i = -8; i <= 12; i++) {
      const z = i * 5.2;
      const dL = new THREE.Mesh(dashGeo, dashMat);
      dL.rotation.x = -Math.PI / 2;
      dL.position.set(-4.3, 0.004, z);
      this.scene.add(dL);

      const dR = new THREE.Mesh(dashGeo, dashMat);
      dR.rotation.x = -Math.PI / 2;
      dR.position.set(4.3, 0.004, z);
      this.scene.add(dR);

      // Subtle center lane guide ticks (faint)
      const dC = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 1.3), new THREE.MeshBasicMaterial({
        color: 0x253042,
        transparent: true,
        opacity: 0.25
      }));
      dC.rotation.x = -Math.PI / 2;
      dC.position.set(0, 0.004, z);
      this.scene.add(dC);

      this.laneDashes.push(dL, dR, dC);
    }

    // Soft radial brake reflection glow on asphalt behind car
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 256;
    glowCanvas.height = 256;
    const gctx = glowCanvas.getContext('2d');
    const grad = gctx.createRadialGradient(128, 128, 8, 128, 128, 124);
    grad.addColorStop(0, 'rgba(255, 34, 54, 0.72)');
    grad.addColorStop(0.45, 'rgba(255, 20, 40, 0.22)');
    grad.addColorStop(1, 'rgba(255, 20, 40, 0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 256, 256);

    const glowTex = new THREE.CanvasTexture(glowCanvas);
    this.brakeRoadGlowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.2),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.brakeRoadGlowMesh.rotation.x = -Math.PI / 2;
    this.brakeRoadGlowMesh.position.set(0, 0.008, -2.55);
    this.scene.add(this.brakeRoadGlowMesh);
  }

  buildSuzukiSwift() {
    // Suzuki Swift 2015 ZC72S proportions (scaled cleanly: ~3.85m long, ~1.70m wide, ~1.51m tall)
    // Forward direction = +Z, Rear = -Z
    this.carGroup = new THREE.Group();
    this.scene.add(this.carGroup);

    // Soft contact shadow directly under the car
    const shCanvas = document.createElement('canvas');
    shCanvas.width = 256;
    shCanvas.height = 256;
    const sctx = shCanvas.getContext('2d');
    const sgrad = sctx.createRadialGradient(128, 128, 30, 128, 128, 126);
    sgrad.addColorStop(0, 'rgba(0,0,0,0.88)');
    sgrad.addColorStop(0.65, 'rgba(0,0,0,0.45)');
    sgrad.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = sgrad;
    sctx.fillRect(0, 0, 256, 256);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.45, 4.55),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shCanvas), transparent: true, depthWrite: false })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, 0.006, 0);
    this.carGroup.add(shadowPlane);

    // Core Materials
    this.bodyMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x7b8491,
      metalness: 0.72,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.5
    });

    this.roofMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x7b8491,
      metalness: 0.72,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.5
    });

    const glossBlackMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c0e13,
      metalness: 0.25,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08
    });

    const darkGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x090d14,
      metalness: 0.15,
      roughness: 0.06,
      clearcoat: 1.0,
      reflectivity: 1.0,
      envMapIntensity: 1.8
    });

    const mattePlasticMat = new THREE.MeshStandardMaterial({
      color: 0x161920,
      roughness: 0.78,
      metalness: 0.1
    });

    // --- 1. LOWER SCULPTED HATCHBACK BODY (Extruded side profile of Swift ZC72S) ---
    // Profile in X (Z-axis of car: -1.92 rear to +1.92 front) and Y (height)
    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(-1.82, 0.26); // rear lower bumper
    bodyShape.lineTo(1.80, 0.25);  // front lower chin
    bodyShape.quadraticCurveTo(1.94, 0.32, 1.92, 0.56); // front bumper curve
    bodyShape.quadraticCurveTo(1.88, 0.78, 1.62, 0.84); // hood nose
    bodyShape.lineTo(0.86, 0.94);  // base of windshield (short sporty Swift hood)
    bodyShape.lineTo(-1.58, 0.96); // beltline rising slightly toward rear (signature Swift wedge!)
    bodyShape.quadraticCurveTo(-1.84, 0.90, -1.90, 0.64); // rear hatch curve
    bodyShape.quadraticCurveTo(-1.92, 0.36, -1.82, 0.26); // rear bumper bottom

    const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 1.54,
      bevelEnabled: true,
      bevelThickness: 0.11,
      bevelSize: 0.075,
      bevelSegments: 5,
      curveSegments: 16
    });
    // Center along X (width), orient so shape's X becomes car's +Z (front)
    bodyGeo.translate(0, 0, -0.77);
    bodyGeo.rotateY(-Math.PI / 2);
    this.normalizePlanarUVs(bodyGeo, 1.72, 3.88);

    this.bodyMesh = new THREE.Mesh(bodyGeo, this.bodyMaterial);
    this.carGroup.add(this.bodyMesh);

    // --- 2. ICONIC WRAP-AROUND BLACK GREENHOUSE (Swift's signature floating-roof visor) ---
    const cabinShape = new THREE.Shape();
    cabinShape.moveTo(-1.46, 0.90);
    cabinShape.lineTo(0.88, 0.89);
    cabinShape.lineTo(0.28, 1.43);  // steeply raked Swift windshield
    cabinShape.quadraticCurveTo(-0.35, 1.48, -1.14, 1.41); // flat-ish sporty Swift roof arch
    cabinShape.lineTo(-1.56, 0.96); // crisp hatchback rear window angle
    cabinShape.closePath();

    const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
      depth: 1.24,
      bevelEnabled: true,
      bevelThickness: 0.10,
      bevelSize: 0.055,
      bevelSegments: 4,
      curveSegments: 12
    });
    cabinGeo.translate(0, 0, -0.62);
    cabinGeo.rotateY(-Math.PI / 2);

    const cabinMesh = new THREE.Mesh(cabinGeo, darkGlassMat);
    this.carGroup.add(cabinMesh);

    // --- 3. PAINTED ROOF CAP + INTEGRATED HATCHBACK SPOILER ---
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-1.26, 1.40);
    roofShape.quadraticCurveTo(-0.40, 1.51, 0.30, 1.44);
    roofShape.lineTo(0.24, 1.38);
    roofShape.quadraticCurveTo(-0.42, 1.43, -1.16, 1.35);
    roofShape.lineTo(-1.38, 1.37); // subtle roof spoiler overhang at rear!
    roofShape.closePath();

    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: 1.22,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.04,
      bevelSegments: 4
    });
    roofGeo.translate(0, 0, -0.61);
    roofGeo.rotateY(-Math.PI / 2);
    this.normalizePlanarUVs(roofGeo, 1.38, 1.75);

    this.roofMesh = new THREE.Mesh(roofGeo, this.roofMaterial);
    this.carGroup.add(this.roofMesh);

    // Painted C-Pillars (body-colored rear pillars connecting roof to rear fenders, very Swift!)
    const cPillarGeo = new THREE.BoxGeometry(0.14, 0.52, 0.30);
    [-0.67, 0.67].forEach((x) => {
      const cp = new THREE.Mesh(cPillarGeo, this.bodyMaterial);
      cp.position.set(x, 1.15, -1.27);
      cp.rotation.x = 0.52;
      cp.rotation.z = x > 0 ? 0.14 : -0.14;
      this.carGroup.add(cp);
    });

    // Gloss-Black A-Pillars (Swift signature!)
    const aPillarGeo = new THREE.BoxGeometry(0.06, 0.64, 0.08);
    [-0.66, 0.66].forEach((x) => {
      const ap = new THREE.Mesh(aPillarGeo, glossBlackMat);
      ap.position.set(x, 1.16, 0.56);
      ap.rotation.x = -0.82;
      ap.rotation.z = x > 0 ? 0.12 : -0.12;
      this.carGroup.add(ap);
    });

    // --- 4. SIDE MIRRORS ---
    this.mirrorCaps = [];
    [-0.86, 0.86].forEach((x) => {
      const mGroup = new THREE.Group();
      mGroup.position.set(x, 0.95, 0.54);
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.06), mattePlasticMat);
      stalk.position.x = x > 0 ? -0.05 : 0.05;
      mGroup.add(stalk);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.13), this.roofMaterial);
      cap.position.x = x > 0 ? 0.05 : -0.05;
      mGroup.add(cap);
      this.mirrorCaps.push(cap);
      this.carGroup.add(mGroup);
    });

    // --- 5. FRONT FASCIA (Swift trapezoidal grille + swept headlights + fog lamps) ---
    const upperGrille = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.06), mattePlasticMat);
    upperGrille.position.set(0, 0.64, 1.94);
    this.carGroup.add(upperGrille);

    const lowerGrille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 0.06), mattePlasticMat);
    lowerGrille.position.set(0, 0.40, 1.94);
    this.carGroup.add(lowerGrille);

    // Chrome Suzuki "S" minimal badge front & rear
    const chromeBadgeMat = new THREE.MeshStandardMaterial({ color: 0xeaf0f8, metalness: 0.95, roughness: 0.12 });
    const frontBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), chromeBadgeMat);
    frontBadge.scale.set(1.1, 1.1, 0.3);
    frontBadge.position.set(0, 0.65, 1.98);
    this.carGroup.add(frontBadge);

    const rearBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), chromeBadgeMat);
    rearBadge.scale.set(1.1, 1.1, 0.3);
    rearBadge.position.set(0, 0.80, -1.96);
    this.carGroup.add(rearBadge);

    // Swept Headlights (warm-white LED DRL look)
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xdcecff,
      emissiveIntensity: 1.5,
      roughness: 0.1
    });
    [-0.64, 0.64].forEach((x) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.34), headlightMat);
      hl.position.set(x, 0.72, 1.72);
      hl.rotation.y = x > 0 ? 0.32 : -0.32;
      hl.rotation.x = 0.22;
      this.carGroup.add(hl);

      // Fog light accent
      const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 16), headlightMat);
      fog.rotation.x = Math.PI / 2;
      fog.position.set(x * 1.06, 0.38, 1.92);
      this.carGroup.add(fog);
    });

    // --- 6. SIGNATURE SWIFT REAR TAIL LIGHTS + 3RD BRAKE LIGHT (DYNAMIC!) ---
    this.brakeLightMaterials = [];
    const createTailMat = () => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xaa1120,
        emissive: 0xff1628,
        emissiveIntensity: 0.65,
        roughness: 0.12,
        metalness: 0.1
      });
      this.brakeLightMaterials.push(mat);
      return mat;
    };

    // High-mounted vertical-swept ZC72S tail lights (left & right)
    [-0.71, 0.71].forEach((x) => {
      const tlMain = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.20), createTailMat());
      tlMain.position.set(x, 0.87, -1.80);
      tlMain.rotation.y = x > 0 ? -0.28 : 0.28;
      tlMain.rotation.x = -0.18;
      this.carGroup.add(tlMain);

      // Lower red bumper reflectors
      const refl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.04), createTailMat());
      refl.position.set(x * 0.94, 0.38, -1.94);
      this.carGroup.add(refl);
    });

    // Roof Spoiler LED 3rd Brake Light Strip (iconic in rear 3/4 view!)
    const thirdBrakeMat = new THREE.MeshStandardMaterial({
      color: 0x660a12,
      emissive: 0xff1428,
      emissiveIntensity: 0.15,
      roughness: 0.1
    });
    this.brakeLightMaterials.push(thirdBrakeMat);
    const thirdBrake = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.05), thirdBrakeMat);
    thirdBrake.position.set(0, 1.375, -1.42);
    this.carGroup.add(thirdBrake);

    // Rear lower diffuser + exhaust tip + rear wiper
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 0.12), mattePlasticMat);
    diffuser.position.set(0, 0.27, -1.91);
    this.carGroup.add(diffuser);

    const exhaust = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.16, 16),
      chromeBadgeMat
    );
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.48, 0.24, -1.96);
    this.carGroup.add(exhaust);

    // Rear wiper blade
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.02), mattePlasticMat);
    wiper.position.set(0.08, 1.03, -1.66);
    wiper.rotation.z = 0.08;
    this.carGroup.add(wiper);

    // Customizable Rear License Plate
    this.plateCanvas = document.createElement('canvas');
    this.plateCanvas.width = 256;
    this.plateCanvas.height = 128;
    this.plateTexture = new THREE.CanvasTexture(this.plateCanvas);
    const plateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.19),
      new THREE.MeshBasicMaterial({ map: this.plateTexture })
    );
    plateMesh.position.set(0, 0.50, -1.965);
    plateMesh.rotation.y = Math.PI; // facing rear (-Z)
    this.carGroup.add(plateMesh);
    this.updatePlateTexture(state.toybox.plate);

    // --- 7. FOUR SPINNING WHEELS WITH ALLOY RIMS & BRAKE CALIPERS ---
    this.rimMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x17191f,
      metalness: 0.6,
      roughness: 0.28,
      clearcoat: 0.8
    });

    const tireMat = new THREE.MeshStandardMaterial({ color: 0x121418, roughness: 0.88, metalness: 0.06 });
    const rotorMat = new THREE.MeshStandardMaterial({ color: 0x7a8391, metalness: 0.85, roughness: 0.35 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xd92638, metalness: 0.4, roughness: 0.35 });

    const wheelPositions = [
      { x: -0.78, y: 0.32, z: 1.18, side: -1 },  // Front Left
      { x: 0.78, y: 0.32, z: 1.18, side: 1 },    // Front Right
      { x: -0.78, y: 0.32, z: -1.16, side: -1 }, // Rear Left
      { x: 0.78, y: 0.32, z: -1.16, side: 1 }    // Rear Right
    ];

    this.wheels = [];
    for (const wp of wheelPositions) {
      const wheelPivot = new THREE.Group();
      wheelPivot.position.set(wp.x, wp.y, wp.z);

      // Dark wheel well arch housing
      const well = new THREE.Mesh(
        new THREE.CylinderGeometry(0.355, 0.355, 0.26, 20),
        new THREE.MeshBasicMaterial({ color: 0x050608 })
      );
      well.rotation.z = Math.PI / 2;
      well.position.x = -wp.side * 0.04;
      wheelPivot.add(well);

      // Spinning wheel sub-group
      const spinGroup = new THREE.Group();

      // Tire
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 28), tireMat);
      tire.rotation.z = Math.PI / 2;
      spinGroup.add(tire);

      // Alloy rim barrel
      const rimBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.226, 24), this.rimMaterial);
      rimBarrel.rotation.z = Math.PI / 2;
      spinGroup.add(rimBarrel);

      // Brake disc inside
      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 20), rotorMat);
      rotor.rotation.z = Math.PI / 2;
      rotor.position.x = wp.side * 0.06;
      spinGroup.add(rotor);

      // 5 Sporty Spokes
      for (let s = 0; s < 5; s++) {
        const angle = (s / 5) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.41, 0.048), this.rimMaterial);
        spoke.position.x = wp.side * 0.105;
        spoke.rotation.x = angle;
        spinGroup.add(spoke);
      }

      // Center cap
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.236, 16), chromeBadgeMat);
      cap.rotation.z = Math.PI / 2;
      spinGroup.add(cap);

      wheelPivot.add(spinGroup);

      // Non-spinning sporty red brake caliper
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.07), caliperMat);
      caliper.position.set(wp.side * 0.06, 0.04, -0.10);
      wheelPivot.add(caliper);

      this.carGroup.add(wheelPivot);
      this.wheels.push(spinGroup);
    }
  }

  normalizePlanarUVs(geometry, widthSpan, lengthSpan) {
    // Top-down planar UV mapping so racing stripes, camo, and stickers project cleanly across hood/roof/tailgate!
    geometry.computeBoundingBox();
    const pos = geometry.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      uvs[i * 2] = (x / widthSpan) + 0.5;
      uvs[i * 2 + 1] = (z / lengthSpan) + 0.5;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }

  createWrapTexture(baseColorHex, wrapId, isRoof = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Fill base color
    ctx.fillStyle = (isRoof && wrapId === 'contrast_roof') ? '#0d1016' : baseColorHex;
    ctx.fillRect(0, 0, 512, 512);

    if (wrapId === 'stripes') {
      ctx.fillStyle = '#0c0f15';
      ctx.fillRect(212, 0, 34, 512);
      ctx.fillRect(266, 0, 34, 512);
      // Thin white accent pinstripes
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(204, 0, 4, 512);
      ctx.fillRect(304, 0, 4, 512);
    } else if (wrapId === 'jdm_sport') {
      // Suzuki Sport diagonal red/white/charcoal graphic
      ctx.save();
      ctx.translate(256, 256);
      ctx.rotate(-0.45);
      ctx.fillStyle = '#d91f32';
      ctx.fillRect(-400, -56, 800, 44);
      ctx.fillStyle = '#f2f5fa';
      ctx.fillRect(-400, -4, 800, 14);
      ctx.fillStyle = '#11151d';
      ctx.fillRect(-400, 18, 800, 36);
      ctx.restore();
    } else if (wrapId === 'camo') {
      // Geometric stealth urban camo polygons
      const tones = ['rgba(15,19,27,0.68)', 'rgba(235,242,255,0.30)', 'rgba(42,50,66,0.58)', 'rgba(110,125,148,0.38)'];
      const shapes = [
        [20, 30, 150, 70, 90, 170],
        [280, 10, 460, 60, 390, 180, 260, 130],
        [60, 220, 230, 190, 270, 320, 110, 340],
        [310, 230, 500, 210, 470, 370, 340, 330],
        [10, 370, 200, 360, 170, 490, 30, 480],
        [240, 380, 430, 390, 490, 500, 270, 495],
        [150, 80, 310, 120, 260, 220, 140, 180]
      ];
      shapes.forEach((pts, idx) => {
        ctx.fillStyle = tones[idx % tones.length];
        ctx.beginPath();
        ctx.moveTo(pts[0], pts[1]);
        for (let p = 2; p < pts.length; p += 2) ctx.lineTo(pts[p], pts[p + 1]);
        ctx.closePath();
        ctx.fill();
      });
    } else if (wrapId === 'stickers') {
      // Tesla Toybox-style playful colorful decals & racing checks!
      // Checkered band near rear
      for (let x = 0; x < 512; x += 24) {
        for (let y = 20; y < 68; y += 24) {
          ctx.fillStyle = ((x / 24 + y / 24) % 2 === 0) ? '#ffffff' : '#101319';
          ctx.fillRect(x, y, 24, 24);
        }
      }
      // Neon lightning bolts & geometric stickers
      const stickers = [
        { x: 110, y: 150, c: '#ff3864', r: 34, type: 'star' },
        { x: 390, y: 170, c: '#00e5ff', r: 30, type: 'bolt' },
        { x: 140, y: 360, c: '#ffd60a', r: 36, type: 'bolt' },
        { x: 380, y: 350, c: '#a855f7', r: 32, type: 'star' },
        { x: 256, y: 256, c: '#22c55e', r: 40, type: 'ring' }
      ];
      stickers.forEach((st) => {
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.fillStyle = st.c;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        if (st.type === 'ring') {
          ctx.beginPath();
          ctx.arc(0, 0, st.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 26px system-ui';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('SWIFT', 0, 0);
        } else if (st.type === 'bolt') {
          ctx.beginPath();
          ctx.moveTo(6, -st.r);
          ctx.lineTo(-16, 4);
          ctx.lineTo(2, 4);
          ctx.lineTo(-8, st.r);
          ctx.lineTo(18, -4);
          ctx.lineTo(0, -4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const rad = i % 2 === 0 ? st.r : st.r * 0.45;
            const a = (i * Math.PI) / 5 - Math.PI / 2;
            if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      });
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  updatePlateTexture(text) {
    if (!this.plateCanvas || !this.plateTexture) return;
    const ctx = this.plateCanvas.getContext('2d');
    ctx.fillStyle = '#edf1f7';
    ctx.fillRect(0, 0, 256, 128);

    // Subtle Guatemalan sky-blue top header accent
    ctx.fillStyle = '#2b82c9';
    ctx.fillRect(0, 0, 256, 26);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GUATEMALA', 128, 18);

    ctx.strokeStyle = '#1d2430';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 120);

    ctx.fillStyle = '#0f131a';
    ctx.font = 'bold 48px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((text || 'P-SWIFT').toUpperCase().slice(0, 9), 128, 78);

    this.plateTexture.needsUpdate = true;
  }

  updateAppearance() {
    if (!this.ready && !this.bodyMaterial) return;

    const { color, finish, wrap, rimId, plate } = state.toybox;

    // Dispose old dynamic textures
    if (this.bodyWrapTexture) this.bodyWrapTexture.dispose();
    if (this.roofWrapTexture) this.roofWrapTexture.dispose();

    const useBodyTexture = wrap && wrap !== 'none' && wrap !== 'contrast_roof';
    if (useBodyTexture) {
      this.bodyWrapTexture = this.createWrapTexture(color, wrap, false);
      this.roofWrapTexture = this.createWrapTexture(color, wrap, true);
      this.bodyMaterial.map = this.bodyWrapTexture;
      this.roofMaterial.map = this.roofWrapTexture;
      this.bodyMaterial.color.set('#ffffff');
      this.roofMaterial.color.set('#ffffff');
    } else {
      this.bodyMaterial.map = null;
      this.roofMaterial.map = null;
      this.bodyMaterial.color.set(color);
      this.roofMaterial.color.set(wrap === 'contrast_roof' ? '#0d1016' : color);
    }

    // Apply physical finish parameters
    const applyFinish = (mat, isBlackRoof = false) => {
      if (isBlackRoof) {
        mat.metalness = 0.25;
        mat.roughness = 0.14;
        mat.clearcoat = 1.0;
        mat.iridescence = 0.0;
        mat.envMapIntensity = 1.5;
        return;
      }
      if (finish === 'chrome') {
        mat.metalness = 1.0;
        mat.roughness = 0.05;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.04;
        mat.iridescence = 0.0;
        mat.envMapIntensity = 2.1;
      } else if (finish === 'chameleon') {
        mat.metalness = 0.85;
        mat.roughness = 0.14;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.06;
        mat.iridescence = 1.0;
        mat.iridescenceIOR = 1.85;
        mat.iridescenceThicknessRange = [180, 620];
        mat.envMapIntensity = 1.9;
      } else if (finish === 'matte') {
        mat.metalness = 0.16;
        mat.roughness = 0.72;
        mat.clearcoat = 0.0;
        mat.iridescence = 0.0;
        mat.envMapIntensity = 0.85;
      } else {
        // gloss metallic
        mat.metalness = 0.65;
        mat.roughness = 0.20;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.08;
        mat.iridescence = 0.0;
        mat.envMapIntensity = 1.5;
      }
      mat.needsUpdate = true;
    };

    applyFinish(this.bodyMaterial, false);
    applyFinish(this.roofMaterial, wrap === 'contrast_roof');

    // Rims
    const rim = RIM_OPTIONS.find((r) => r.id === rimId) || RIM_OPTIONS[0];
    if (this.rimMaterial) {
      this.rimMaterial.color.set(rim.color);
      this.rimMaterial.metalness = rim.metalness;
      this.rimMaterial.roughness = rim.roughness;
      this.rimMaterial.needsUpdate = true;
    }

    this.updatePlateTexture(plate);
  }

  resetCamera() {
    if (state.live.driving) {
      this.targetAzimuth = -0.30;
      this.targetPolar = 1.27;
      this.targetDist = 5.1;
    } else {
      this.targetAzimuth = -0.62;
      this.targetPolar = 1.24;
      this.targetDist = 5.35;
    }
    this.velAzimuth = 0;
    this.velPolar = 0;
  }

  attachPointerControls() {
    const dom = this.renderer.domElement;

    const onDown = (e) => {
      if (state.live.driving) return; // Locked to Model 3 chase angle while driving!
      this.isDragging = true;
      const pt = e.touches ? e.touches[0] : e;
      this.lastPointerX = pt.clientX;
      this.lastPointerY = pt.clientY;
      this.velAzimuth = 0;
      this.velPolar = 0;
    };

    const onMove = (e) => {
      if (!this.isDragging || state.live.driving) return;
      const pt = e.touches ? e.touches[0] : e;
      const dx = pt.clientX - this.lastPointerX;
      const dy = pt.clientY - this.lastPointerY;
      this.lastPointerX = pt.clientX;
      this.lastPointerY = pt.clientY;

      this.velAzimuth = -dx * 0.0085;
      this.velPolar = -dy * 0.0055;
      this.targetAzimuth += this.velAzimuth;
      this.targetPolar = Math.max(0.52, Math.min(1.44, this.targetPolar + this.velPolar));
    };

    const onUp = () => {
      this.isDragging = false;
    };

    dom.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);

    dom.addEventListener('touchstart', onDown, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onUp);
  }

  onResize() {
    if (!this.renderer || !this.camera) return;
    const w = this.container.clientWidth || 720;
    const h = this.container.clientHeight || 540;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  animate() {
    if (this.disposed) return;
    requestAnimationFrame(() => this.animate());

    if (document.hidden) return;

    const now = performance.now();
    const dt = Math.min(0.05, (now - this.clockLast) / 1000);
    this.clockLast = now;

    const speedMs = (state.live.speedKmh || 0) / 3.6;
    const isDriving = state.live.driving;
    const isBraking = state.live.braking || state.live.manualBrakeTest;

    // 1. Scroll highway lane dashes proportional to speed
    if (speedMs > 0.1) {
      const moveZ = speedMs * dt;
      for (const dash of this.laneDashes) {
        dash.position.z -= moveZ;
        if (dash.position.z < -42) {
          dash.position.z += 109.2;
        }
      }
      // Spin wheels accurately (radius ~0.32m)
      const dTheta = moveZ / 0.32;
      for (const w of this.wheels) {
        w.rotation.x += dTheta;
      }
    }

    // 2. Subtle chassis reaction to slope & braking
    if (this.carGroup) {
      const slopeRad = Math.max(-0.14, Math.min(0.14, (state.live.slopePct || 0) * 0.008));
      const brakeDive = isBraking ? 0.025 : 0;
      const targetPitch = -slopeRad + brakeDive;
      this.carGroup.rotation.x += (targetPitch - this.carGroup.rotation.x) * Math.min(1, dt * 6);
    }

    // 3. Dynamic Brake Lights + Road Reflection Glow
    const targetBrake = isBraking ? 1.0 : 0.0;
    this.brakeGlowCurrent += (targetBrake - this.brakeGlowCurrent) * Math.min(1, dt * 16);

    for (let i = 0; i < this.brakeLightMaterials.length; i++) {
      const isThird = i === this.brakeLightMaterials.length - 1;
      const baseIntensity = isThird ? 0.12 : 0.65;
      const maxIntensity = isThird ? 4.2 : 3.6;
      this.brakeLightMaterials[i].emissiveIntensity =
        baseIntensity + (maxIntensity - baseIntensity) * this.brakeGlowCurrent;
    }
    if (this.brakeRoadLight) {
      this.brakeRoadLight.intensity = this.brakeGlowCurrent * 3.8;
    }
    if (this.brakeRoadGlowMesh) {
      this.brakeRoadGlowMesh.material.opacity = this.brakeGlowCurrent * 0.85;
    }

    // 4. Subtle animated chameleon shimmer (works cleanly with Limpio & Techo Negro)
    if (state.toybox.finish === 'chameleon' && this.bodyMaterial && (state.toybox.wrap === 'none' || state.toybox.wrap === 'contrast_roof')) {
      this.chameleonPhase += dt * 0.35;
      const hue = (0.58 + Math.sin(this.chameleonPhase) * 0.18 + 1) % 1;
      this.bodyMaterial.color.setHSL(hue, 0.72, 0.44);
      if (state.toybox.wrap !== 'contrast_roof') {
        this.roofMaterial.color.setHSL(hue, 0.72, 0.44);
      }
    }

    // 5. Camera Choreography: Free 360° orbit when STOPPED ↔ Rear 3/4 Model 3 Chase when DRIVING
    if (isDriving) {
      // Smoothly glide behind & slightly left-rear 3/4 of the Swift (Model 3 highway perspective)
      const chaseAzimuth = -0.28;
      const chasePolar = 1.28;
      const chaseDist = 5.05 + Math.min(0.45, speedMs * 0.015);
      // Shortest angular interpolation
      let diff = ((chaseAzimuth - this.azimuth + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      this.azimuth += diff * Math.min(1, dt * 3.2);
      this.polar += (chasePolar - this.polar) * Math.min(1, dt * 3.2);
      this.dist += (chaseDist - this.dist) * Math.min(1, dt * 3.2);
      this.targetAzimuth = this.azimuth;
      this.targetPolar = this.polar;
      this.targetDist = this.dist;
    } else {
      // Stopped: apply silky inertia after finger drag
      if (!this.isDragging) {
        this.targetAzimuth += this.velAzimuth;
        this.targetPolar = Math.max(0.52, Math.min(1.44, this.targetPolar + this.velPolar));
        this.velAzimuth *= 0.92;
        this.velPolar *= 0.92;
      }
      this.azimuth += (this.targetAzimuth - this.azimuth) * Math.min(1, dt * 10);
      this.polar += (this.targetPolar - this.polar) * Math.min(1, dt * 10);
      this.dist += (this.targetDist - this.dist) * Math.min(1, dt * 10);
    }

    // Position camera looking slightly ahead of the car when driving
    const lookTargetZ = isDriving ? 0.55 : 0.0;
    const lookTargetY = 0.72;

    const sinP = Math.sin(this.polar);
    const camX = Math.sin(this.azimuth) * sinP * this.dist;
    const camY = Math.cos(this.polar) * this.dist + lookTargetY;
    const camZ = -Math.cos(this.azimuth) * sinP * this.dist + (isDriving ? -0.3 : 0);

    this.camera.position.set(camX, Math.max(0.35, camY), camZ);
    this.camera.lookAt(0, lookTargetY, lookTargetZ);

    this.renderer.render(this.scene, this.camera);
  }
}
