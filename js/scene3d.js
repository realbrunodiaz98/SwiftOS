// SwiftOS 3D Engine — Tesla Model 3 v12 Studio Stage + Real Suzuki Swift (GLB)
import { state, RIM_OPTIONS, INTERIOR_OPTIONS, GLASS_TINT_OPTIONS, HEADLIGHT_TONES, FOG_TONES } from './state.js';

let THREE = null;
let GLTFLoader = null;
let Reflector = null;

export class SwiftScene3D {
  constructor(container) {
    this.container = container;
    this.ready = false;
    this.disposed = false;

    // Camera orbit angles (radians)
    // Default Parked view: Driver-side (LEFT) Front 3/4 LOW at headlight level (Tesla Model 3 v12 stance!)
    this.targetAzimuth = 2.32;
    this.targetPolar = 1.50;
    this.targetDist = 6.95;

    this.azimuth = this.targetAzimuth;
    this.polar = this.targetPolar;
    this.dist = this.targetDist;
    this.wasDriving = false;
    this.viewShiftRatio = 0.16;
    this.viewShiftYRatio = 0.05;
    this.lastAppliedShiftX = null;
    this.lastAppliedShiftY = null;

    this.isDragging = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;
    this.pinchStartDist = null;
    this.pinchStartCamDist = null;
    this.velAzimuth = 0;
    this.velPolar = 0;

    this.chameleonPhase = 0;
    this.brakeGlowCurrent = 0;
    this.laneOpacityCurrent = 0;
    this.clockLast = performance.now();

    // Mesh & material references
    this.carGroup = null;
    this.modelWrapper = null;
    this.bodyMaterial = null;
    this.bodyMesh = null;
    this.glossBlackTrimMat = null;
    this.roofMaterial = null;
    this.rimMaterial = null;
    this.seatMaterial = null;
    this.interiorTrimMaterial = null;
    this.glassMaterial = null;
    this.headlightGlassMat = null;
    this.headlightHaloMats = [];
    this.headlightPoolMat = null;
    this.fogBulbMat = null;
    this.fogHaloMats = [];
    this.rimMaterials = [];
    this.rimStyleGroups = []; // { ysport, aero, star5, mesh, classic } per wheel
    this.tireSidewallGroups = []; // { whiteline, whitewall } per wheel
    this.comicEdgeLines = null;
    this.comicOutlineMesh = null;
    this.flakeNormalMap = null;
    this.tailLightMaterials = [];
    this.brakeHalos = [];
    this.headlightGroup = null;
    this.frontBeamLight = null;
    this.brakeRoadLight = null;
    this.brakeRoadGlowMesh = null;
    this.studioAuraSprite = null;
    this.laneGroup = null;
    this.laneFadeMaterials = [];
    this.roadReflectors = []; // Minimalist highway cat's-eye speed markers outside the clean lane!
    this.wheels = []; // { node, spinDir }
    this.isMobileGPU = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
    this.plateTexture = null;
    this.plateCanvas = null;
    this.bodyWrapTexture = null;
    this.roofWrapTexture = null;

    this.init();
  }

  async init() {
    try {
      THREE = await import('three');
      const loaderMod = await import('three/addons/loaders/GLTFLoader.js');
      GLTFLoader = loaderMod.GLTFLoader;
      try {
        const reflMod = await import('three/addons/objects/Reflector.js');
        Reflector = reflMod.Reflector;
      } catch (e) {
        console.warn('[SwiftOS 3D] Reflector optional fallback:', e);
      }
    } catch (err) {
      console.warn('[SwiftOS 3D] Three.js unavailable:', err);
      this.renderOfflineFallback('Abre SwiftOS una vez con internet para guardar el motor 3D offline.');
      return;
    }

    const width = this.container.clientWidth || 1280;
    const height = this.container.clientHeight || 720;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x15171d);
    this.scene.fog = new THREE.Fog(0x15171d, 14, 36);

    // Tighter near/far planes (0.4..75) quadruple mobile GPU depth-buffer precision -> eliminates flickering!
    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.4, 75);
    this.applyCameraFrameOffset(width, height);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
    // Cap pixelRatio to 1.0 on Android tablets (cuts Mali GPU fill-rate by ~56% while staying crisp!)
    this.renderer.setPixelRatio(this.isMobileGPU ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.35));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.buildStudioEnvironment();
    this.buildLighting();
    this.buildStudioFloorAndLanes();

    this.carGroup = new THREE.Group();
    this.scene.add(this.carGroup);
    this.addGroundContactShadow();
    this.addStudioBackdropAura();

    // Shared Toybox PBR materials
    this.bodyMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x7b8491,
      metalness: 0.72,
      roughness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.6
    });

    this.roofMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x0d1016,
      metalness: 0.3,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.6
    });

    // Use fast MeshStandardMaterial for rims (still metallic & shiny via envMap, 2x faster on mobile GPU!)
    this.rimMaterial = new THREE.MeshStandardMaterial({
      color: 0x1e222b,
      metalness: 0.80,
      roughness: 0.22,
      envMapIntensity: 1.5
    });

    this.seatMaterial = new THREE.MeshStandardMaterial({
      color: 0xeceff6,
      roughness: 0.58,
      metalness: 0.04
    });

    this.interiorTrimMaterial = new THREE.MeshStandardMaterial({
      color: 0x151820,
      roughness: 0.65,
      metalness: 0.08
    });

    this.glassMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x0a0f18,
      metalness: 0.15,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.78,
      envMapIntensity: 2.0
    });

    // Adapt default zoom distance cleanly for tablet vs large desktop monitors
    this.targetDist = 7.15 * this.getTabletDistScale();
    this.dist = this.targetDist;

    await this.loadSwiftGLB();

    this.updateAppearance();
    this.attachPointerControls();

    window.addEventListener('resize', () => this.onResize());
    this.ready = true;
    this.animate();
  }

  renderOfflineFallback(msg) {
    this.container.innerHTML = `
      <div class="fallback-stage">
        <div class="fallback-badge">MOTOR 3D</div>
        <div class="fallback-title">${msg}</div>
        <div class="fallback-sub">Asegúrate de abrir SwiftOS desde un servidor HTTP/HTTPS (GitHub Pages o Netlify) con suzuki_swift.glb en la raíz.</div>
      </div>
    `;
  }

  buildStudioEnvironment() {
    // High-contrast automotive studio HDRI dome (dark studio walls + sharp luminous softboxes)
    // -> Gives deep rich colors (vivid Tesla Red/Blue, deep piano-black roof) + crisp Liquid Chrome!
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x232833);

    const upperDome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x3b4354, side: THREE.BackSide })
    );
    envScene.add(upperDome);

    const lowerDome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 24, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x11141c, side: THREE.BackSide })
    );
    envScene.add(lowerDome);

    // Sharp studio light strips (creates authentic car bodylines & mirror chrome streaks!)
    const bright = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const softWarm = new THREE.MeshBasicMaterial({ color: 0xfff0dc });
    const softCool = new THREE.MeshBasicMaterial({ color: 0xdbe9ff });

    const topStrip = new THREE.Mesh(new THREE.PlaneGeometry(18, 2.4), bright);
    topStrip.position.set(0, 10.5, 0);
    topStrip.rotation.x = Math.PI / 2;
    envScene.add(topStrip);

    const sideStripL = new THREE.Mesh(new THREE.PlaneGeometry(20, 2.0), softCool);
    sideStripL.position.set(-11, 3.8, 0);
    sideStripL.rotation.y = Math.PI / 2;
    envScene.add(sideStripL);

    const sideStripR = new THREE.Mesh(new THREE.PlaneGeometry(20, 2.0), softWarm);
    sideStripR.position.set(11, 3.8, 0);
    sideStripR.rotation.y = -Math.PI / 2;
    envScene.add(sideStripR);

    const horizonAccent = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 16, 0.9, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x8e9bb2, side: THREE.BackSide })
    );
    horizonAccent.position.y = 1.6;
    envScene.add(horizonAccent);

    const rt = pmrem.fromScene(envScene, 0.028);
    this.scene.environment = rt.texture;
    pmrem.dispose();
  }

  buildLighting() {
    // Sculpted Tesla-style studio key + rim lighting so body lines and vivid colors pop!
    const hemi = new THREE.HemisphereLight(0xdce6f8, 0x10131a, 0.34);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.55);
    key.position.set(-5.5, 7.5, 7);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xd0e0ff, 0.85);
    rim.position.set(6, 4.5, -6.5);
    this.scene.add(rim);

    const lowFrontFill = new THREE.DirectionalLight(0xf4f7ff, 0.42);
    lowFrontFill.position.set(2, 1.8, 8);
    this.scene.add(lowFrontFill);

    this.brakeRoadLight = new THREE.PointLight(0xff1a30, 0, 6.0, 2);
    this.brakeRoadLight.position.set(0, 0.82, -2.25);
    this.scene.add(this.brakeRoadLight);
  }

  buildStudioFloorAndLanes() {
    // Clean vertical layer spacing + polygonOffset + strict renderOrder so mobile GPUs (MediaTek/Mali)
    // run fast AND NEVER suffer depth-buffer Z-fighting!
    if (Reflector) {
      const reflRes = this.isMobileGPU ? 160 : 256;
      const mirrorGeo = new THREE.CircleGeometry(6.8, 36);
      const reflector = new Reflector(mirrorGeo, {
        clipBias: 0.005,
        textureWidth: reflRes,
        textureHeight: reflRes,
        color: 0x9aa0ad
      });
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.y = -0.022;
      reflector.renderOrder = 0;
      reflector.material.depthWrite = false;
      this.scene.add(reflector);
    }

    // Pure #15171d alpha-only veil sitting cleanly above reflector with polygonOffset (zero Z-fighting!)
    const veilCanvas = document.createElement('canvas');
    veilCanvas.width = 512;
    veilCanvas.height = 512;
    const vctx = veilCanvas.getContext('2d');
    const vgrad = vctx.createRadialGradient(256, 256, 16, 256, 256, 248);
    vgrad.addColorStop(0.0, 'rgba(21, 23, 29, 0.56)');
    vgrad.addColorStop(0.34, 'rgba(21, 23, 29, 0.78)');
    vgrad.addColorStop(0.62, 'rgba(21, 23, 29, 0.96)');
    vgrad.addColorStop(0.80, 'rgba(21, 23, 29, 1.0)');
    vgrad.addColorStop(1.0, 'rgba(21, 23, 29, 1.0)');
    vctx.fillStyle = vgrad;
    vctx.fillRect(0, 0, 512, 512);

    const veilTex = new THREE.CanvasTexture(veilCanvas);
    veilTex.colorSpace = THREE.SRGBColorSpace;
    const veilMesh = new THREE.Mesh(
      new THREE.CircleGeometry(7.2, 48),
      new THREE.MeshBasicMaterial({
        map: veilTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        toneMapped: false,
        fog: false
      })
    );
    veilMesh.rotation.x = -Math.PI / 2;
    veilMesh.position.y = -0.004;
    veilMesh.renderOrder = 1;
    this.scene.add(veilMesh);

    // 3. Real-width centered highway lane lines (Swift centered inside a proper 3.8m lane!)
    this.laneGroup = new THREE.Group();
    this.scene.add(this.laneGroup);
    this.laneFadeMaterials = [];

    const lineCanvas = document.createElement('canvas');
    lineCanvas.width = 16;
    lineCanvas.height = 512;
    const lctx = lineCanvas.getContext('2d');
    const lgrad = lctx.createLinearGradient(0, 0, 0, 512);
    lgrad.addColorStop(0, 'rgba(210, 222, 242, 0)');
    lgrad.addColorStop(0.24, 'rgba(210, 222, 242, 0.38)');
    lgrad.addColorStop(0.52, 'rgba(238, 244, 255, 0.58)');
    lgrad.addColorStop(0.82, 'rgba(210, 222, 242, 0.25)');
    lgrad.addColorStop(1, 'rgba(210, 222, 242, 0)');
    lctx.fillStyle = lgrad;
    lctx.fillRect(0, 0, 16, 512);

    const laneLineTex = new THREE.CanvasTexture(lineCanvas);
    laneLineTex.colorSpace = THREE.SRGBColorSpace;
    const laneLineMat = new THREE.MeshBasicMaterial({
      map: laneLineTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      toneMapped: false
    });
    this.laneFadeMaterials.push({ mat: laneLineMat, maxOpacity: 0.65 });

    // Clean minimalist single lane: two long continuous white lines extending far ahead!
    const laneGeo = new THREE.PlaneGeometry(0.055, 76);
    const leftLane = new THREE.Mesh(laneGeo, laneLineMat);
    leftLane.rotation.x = -Math.PI / 2;
    leftLane.position.set(-1.85, 0.016, 14.0);
    leftLane.renderOrder = 4;
    this.laneGroup.add(leftLane);

    const rightLane = new THREE.Mesh(laneGeo, laneLineMat);
    rightLane.rotation.x = -Math.PI / 2;
    rightLane.position.set(1.85, 0.016, 14.0);
    rightLane.renderOrder = 4;
    this.laneGroup.add(rightLane);

    // Minimalist Highway Cat's-Eye Reflectors ("Ojos de Gato") cleanly OUTSIDE the 2 continuous lane lines!
    // Leaves the floor & lane 100% clean while giving unmistakable real forward speed motion while driving!
    const reflCanvas = document.createElement('canvas');
    reflCanvas.width = 64;
    reflCanvas.height = 128;
    const rctx = reflCanvas.getContext('2d');
    const rg = rctx.createRadialGradient(32, 64, 2, 32, 64, 30);
    rg.addColorStop(0.0, 'rgba(240, 248, 255, 1.0)');
    rg.addColorStop(0.38, 'rgba(180, 212, 255, 0.55)');
    rg.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    rctx.fillStyle = rg;
    rctx.fillRect(0, 0, 64, 128);
    const reflTex = new THREE.CanvasTexture(reflCanvas);
    reflTex.colorSpace = THREE.SRGBColorSpace;

    const studGeo = new THREE.PlaneGeometry(0.18, 0.52);
    this.roadReflectors = [];
    for (let i = 0; i < 8; i++) {
      const z = -10 + i * 7.6;
      [-2.25, 2.25].forEach((xPos) => {
        const mat = new THREE.MeshBasicMaterial({
          map: reflTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false
        });
        const stud = new THREE.Mesh(studGeo, mat);
        stud.rotation.x = -Math.PI / 2;
        stud.position.set(xPos, 0.018, z);
        stud.renderOrder = 4;
        this.laneGroup.add(stud);
        this.roadReflectors.push(stud);
      });
    }

    // Soft red brake reflection glow on floor behind bumper
    const glowTex = this.createRadialGlowTexture('rgba(255, 32, 52, 0.72)', 'rgba(255, 20, 40, 0.18)');
    this.brakeRoadGlowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 2.5),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
        blending: THREE.AdditiveBlending
      })
    );
    this.brakeRoadGlowMesh.rotation.x = -Math.PI / 2;
    this.brakeRoadGlowMesh.position.set(0, 0.012, -2.35);
    this.brakeRoadGlowMesh.renderOrder = 3;
    this.scene.add(this.brakeRoadGlowMesh);
  }

  addGroundContactShadow() {
    // Planted directly on the floor (NOT inside carGroup so slope pitch NEVER tilts/cuts it!)
    const shCanvas = document.createElement('canvas');
    shCanvas.width = 512;
    shCanvas.height = 512;
    const ctx = shCanvas.getContext('2d');
    const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 220);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
    grad.addColorStop(0.42, 'rgba(0, 0, 0, 0.55)');
    grad.addColorStop(0.75, 'rgba(0, 0, 0, 0.14)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 5.4),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(shCanvas),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, 0.005, 0);
    shadowPlane.renderOrder = 2;
    this.scene.add(shadowPlane);
  }

  addStudioBackdropAura() {
    // Signature Tesla Model 3 v12 dynamic color-matched studio glow behind the car!
    // White radial mask tinted dynamically to match your Swift's paint color (just like the red Tesla photo!)
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(256, 256, 8, 256, 256, 248);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 0.34)');
    g.addColorStop(0.36, 'rgba(255, 255, 255, 0.14)');
    g.addColorStop(0.70, 'rgba(255, 255, 255, 0.03)');
    g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.studioAuraSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        color: 0xd8dce6,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      })
    );
    this.studioAuraSprite.position.set(0, 1.15, 0);
    this.studioAuraSprite.scale.set(9.2, 5.2, 1);
    this.studioAuraSprite.renderOrder = 4;
    this.scene.add(this.studioAuraSprite);
  }

  createRadialGlowTexture(innerRgba, midRgba) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
    g.addColorStop(0, innerRgba);
    g.addColorStop(0.45, midRgba);
    g.addColorStop(1, 'rgba(255, 20, 40, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }

  async loadSwiftGLB() {
    const loader = new GLTFLoader();

    try {
      const gltf = await loader.loadAsync('./suzuki_swift.glb');
      const root = gltf.scene;

      // 1. Remove stray 100x100 helper bounding box ("india") & invisible ghost meshes
      const hiddenNames = ['india', 'model_sofie'];
      const toHide = [];
      root.traverse((obj) => {
        const lname = (obj.name || '').toLowerCase();
        if (hiddenNames.some((h) => lname.includes(h))) {
          toHide.push(obj);
        }
        if (obj.isMesh && obj.material && obj.material.opacity === 0) {
          obj.visible = false;
        }
      });
      toHide.forEach((o) => {
        o.visible = false;
        if (o.parent) o.parent.remove(o);
      });

      this.modelWrapper = new THREE.Group();
      this.modelWrapper.add(root);
      this.carGroup.add(this.modelWrapper);

      root.updateMatrixWorld(true);

      // 2. Align front direction to exact +Z using real Front vs Rear wheel hubs
      const wheelNodes = { rf: null, lf: null, rb: null, lb: null };
      root.traverse((obj) => {
        const n = (obj.name || '').toLowerCase();
        if (n === 'rf_wheel_lod0') wheelNodes.rf = obj;
        else if (n.startsWith('lf_wheel_lod0')) wheelNodes.lf = obj;
        else if (n.startsWith('rb_wheel_lod0')) wheelNodes.rb = obj;
        else if (n.startsWith('lb_wheel_lod0')) wheelNodes.lb = obj;
      });

      if (wheelNodes.rf && wheelNodes.lf && wheelNodes.rb && wheelNodes.lb) {
        const pRF = new THREE.Vector3();
        const pLF = new THREE.Vector3();
        const pRB = new THREE.Vector3();
        const pLB = new THREE.Vector3();
        wheelNodes.rf.getWorldPosition(pRF);
        wheelNodes.lf.getWorldPosition(pLF);
        wheelNodes.rb.getWorldPosition(pRB);
        wheelNodes.lb.getWorldPosition(pLB);

        const frontMid = pRF.clone().add(pLF).multiplyScalar(0.5);
        const rearMid = pRB.clone().add(pLB).multiplyScalar(0.5);
        const forward = frontMid.sub(rearMid);
        forward.y = 0;
        if (forward.lengthSq() > 0.0001) {
          const currentYaw = Math.atan2(forward.x, forward.z);
          this.modelWrapper.rotation.y = -currentYaw;
          this.modelWrapper.updateMatrixWorld(true);
        }
      }

      // 3. Scale to real Suzuki Swift ZC72S length (3.85m), center X/Z, plant tires on Y=0
      const box = new THREE.Box3();
      root.traverse((obj) => {
        if (obj.isMesh && obj.visible) {
          box.expandByObject(obj);
        }
      });

      const size = new THREE.Vector3();
      box.getSize(size);
      const lengthZ = Math.max(size.z, 0.001);
      const targetLength = 3.85;
      const scale = targetLength / lengthZ;

      this.modelWrapper.scale.setScalar(scale);
      this.modelWrapper.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3();
      root.traverse((obj) => {
        if (obj.isMesh && obj.visible) {
          scaledBox.expandByObject(obj);
        }
      });
      const center = new THREE.Vector3();
      scaledBox.getCenter(center);

      this.modelWrapper.position.set(
        -center.x,
        -scaledBox.min.y,
        -center.z
      );
      this.modelWrapper.updateMatrixWorld(true);

      const finalBox = new THREE.Box3();
      root.traverse((obj) => {
        if (obj.isMesh && obj.visible) {
          finalBox.expandByObject(obj);
        }
      });
      const finalSize = new THREE.Vector3();
      finalBox.getSize(finalSize);

      // 4. Bind real meshes to SwiftOS Toybox, Glass, Rims, Wheels & Tail Lights
      this.rimMaterials = [];
      this.tailLightMaterials = [];
      this.wheels = [];

      root.traverse((obj) => {
        if (!obj.isMesh || !obj.visible) return;

        const meshName = (obj.name || '').toLowerCase();
        const matName = (obj.material?.name || '').toLowerCase();

        // A. MAIN PAINTED BODY ("Body_d2" / "grill_prt__Body_d2_0")
        if (matName.includes('body') || meshName.includes('body_d2')) {
          this.prepareBodyMeshForToybox(obj, finalBox, finalSize);
          return;
        }

        // B. WINDOWS / GLASS (switchable Polarizado / Cristal / Rojo Tesla!)
        if (meshName.includes('window_glass') || matName.includes('mirror_all_cars')) {
          obj.material = this.glassMaterial;
          return;
        }

        // C. REAR TAILLIGHTS CLUSTER ("vc_New_Material_5_d3_0") -> Fast glossy smoked ruby (Standard PBR = 2x faster!)
        if (meshName.startsWith('vc_') || matName === 'new_material_5_d3') {
          const mat = new THREE.MeshStandardMaterial({
            map: obj.material?.map || null,
            color: 0x5c0914,
            emissive: new THREE.Color(0xff1022),
            emissiveIntensity: 0.08,
            roughness: 0.08,
            metalness: 0.25,
            envMapIntensity: 2.0
          });
          obj.material = mat;
          this.tailLightMaterials.push(mat);
          return;
        }

        // D. HEADLIGHTS + FRONT GRILLES (split center grilles -> Stealth Black, keep outer headlights crystal!)
        if (meshName.includes('headlight') || matName === 'new_material_4_d1') {
          this.applyBlackoutGrilleSplit(obj, finalBox, finalSize);
          return;
        }

        // D2. A/B PILLARS, WINDOW TRIM & ROOF RAILS ("v_black_d1_0") -> Fast Gloss/Satin Black!
        if (meshName.includes('v_black') || matName === 'black_d1') {
          obj.material = new THREE.MeshStandardMaterial({
            color: 0x090b0f,
            metalness: 0.35,
            roughness: 0.18,
            envMapIntensity: 1.3
          });
          return;
        }

        // D3. FRONT GRILLE MESH & TRIM ("grill_prt__New_Material_3_d2_0" / "Mat_sentinel_001") -> Deep Stealth Black!
        if (meshName.startsWith('grill_prt__') && !matName.includes('body')) {
          const mat = obj.material.clone();
          mat.color.set(0x0b0d12);
          mat.roughness = 0.42;
          mat.metalness = 0.22;
          obj.material = mat;
          return;
        }

        // E. FLAT STICKER RIMS -> Hide flat sticker face (replaced with real 3D concave alloy rims!)
        if (
          meshName.includes('wheel') &&
          (matName.includes('new_material_2_d2') || matName.includes('mat_sentinel_022'))
        ) {
          obj.visible = false;
          return;
        }

        // E2. INTERIOR SEATS & DOOR PANELS -> Switchable Tesla White / Full Black!
        if (meshName.startsWith('seat_') || meshName.startsWith('int3_') || meshName.startsWith('ccv_')) {
          obj.material = this.seatMaterial;
          return;
        }
        if (meshName.startsWith('inside_') || meshName.startsWith('roofint_') || meshName.startsWith('steer_')) {
          // Keep dashboard/carpet sleek charcoal, let side inner bolsters follow seat theme softly
          if (matName.includes('new_material_7_d2') || matName.includes('new_material_6_d2')) {
            obj.material = this.seatMaterial;
          } else {
            obj.material = this.interiorTrimMaterial;
          }
          return;
        }

        // F. TIRES
        if (meshName.includes('wheel') && matName.includes('new_material_3_d2')) {
          const mat = obj.material.clone();
          mat.color.set(0x16181e);
          mat.roughness = 0.86;
          mat.metalness = 0.08;
          obj.material = mat;
          return;
        }
      });

      // Register the 4 real spinning wheel hubs + mount REAL 3D Concave 5-Twin-Spoke Sport Rims!
      const wheelSpinNames = [
        { name: 'wheels_1', spinDir: -1 },
        { name: 'wheels__1_', spinDir: -1 },
        { name: 'wheels__1__1', spinDir: 1 },
        { name: 'wheels__2_', spinDir: 1 }
      ];
      root.traverse((obj) => {
        const match = wheelSpinNames.find((w) => obj.name === w.name);
        if (match) {
          this.mount3DSportRim(obj);
          this.wheels.push({ node: obj, spinDir: match.spinDir });
        }
      });

      // 5. Modern LED Headlights + Floor Beams + LED Brake Halos + Customizable Rear Plate
      this.addModernLEDHeadlights(finalBox, finalSize);
      this.addBrakeLightHalos(finalBox, finalSize);
      this.addRearLicensePlate(finalBox, finalSize);
    } catch (err) {
      console.error('[SwiftOS 3D] Failed loading suzuki_swift.glb:', err);
      this.renderOfflineFallback('No se pudo cargar suzuki_swift.glb');
    }
  }

  prepareBodyMeshForToybox(mesh, carBox, carSize) {
    // Keep original smooth indexed geometry 100% intact!
    // Assign exact normalized height (ny = 0..1) into UV.y so "Techo Negro" cuts PIXEL-EXACT
    // along a razor-sharp horizontal line (ZERO jagged mesh triangles on C-pillar or spoiler!).
    const geo = mesh.geometry.clone();
    if (!geo.attributes.normal) {
      geo.computeVertexNormals();
    }

    mesh.updateWorldMatrix(true, false);
    const matWorld = mesh.matrixWorld;
    const pos = geo.attributes.position;
    const count = pos.count;
    const uvs = new Float32Array(count * 2);
    const vWorld = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      vWorld.fromBufferAttribute(pos, i).applyMatrix4(matWorld);
      const nz = (vWorld.z - carBox.min.z) / Math.max(0.01, carSize.z);
      const ny = (vWorld.y - carBox.min.y) / Math.max(0.01, carSize.y);
      uvs[i * 2] = Math.min(1, Math.max(0, nz));
      uvs[i * 2 + 1] = Math.min(1, Math.max(0, ny));
    }

    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

    // Separate exact 3D connected islands for Side Mirrors (2x ~475 tris) & Door Handles (4x ~68 tris)
    // so they can toggle cleanly between Body Paint and Piano Gloss Black with ZERO bleed onto the doors!
    this.glossBlackTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0x090b10,
      metalness: 0.25,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.35
    });

    if (geo.index) {
      const idxArr = geo.index.array;
      const tCount = Math.floor(idxArr.length / 3);
      const parent = new Int32Array(count);
      const keyMap = new Map();
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

      const worldX = new Float32Array(count);
      const worldY = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        vWorld.fromBufferAttribute(pos, i).applyMatrix4(matWorld);
        worldX[i] = vWorld.x;
        worldY[i] = vWorld.y;
        if (vWorld.x < minX) minX = vWorld.x;
        if (vWorld.x > maxX) maxX = vWorld.x;
        if (vWorld.y < minY) minY = vWorld.y;
        if (vWorld.y > maxY) maxY = vWorld.y;
        const kx = Math.round(pos.getX(i) * 500);
        const ky = Math.round(pos.getY(i) * 500);
        const kz = Math.round(pos.getZ(i) * 500);
        const key = `${kx},${ky},${kz}`;
        const existing = keyMap.get(key);
        if (existing === undefined) {
          keyMap.set(key, i);
          parent[i] = i;
        } else {
          parent[i] = existing;
        }
      }

      const find = (x) => {
        let r = x;
        while (parent[r] !== r) r = parent[r];
        while (parent[x] !== r) { const nx = parent[x]; parent[x] = r; x = nx; }
        return r;
      };
      const unite = (a, b) => {
        const ra = find(a), rb = find(b);
        if (ra !== rb) parent[ra] = rb;
      };

      for (let t = 0; t < tCount; t++) {
        const a = idxArr[t * 3], b = idxArr[t * 3 + 1], c = idxArr[t * 3 + 2];
        unite(a, b);
        unite(b, c);
      }

      const islands = new Map();
      for (let t = 0; t < tCount; t++) {
        const rootId = find(idxArr[t * 3]);
        let st = islands.get(rootId);
        if (!st) {
          st = { tris: 0, minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
          islands.set(rootId, st);
        }
        st.tris++;
        for (let k = 0; k < 3; k++) {
          const vi = idxArr[t * 3 + k];
          if (worldX[vi] < st.minX) st.minX = worldX[vi];
          if (worldX[vi] > st.maxX) st.maxX = worldX[vi];
          if (worldY[vi] < st.minY) st.minY = worldY[vi];
          if (worldY[vi] > st.maxY) st.maxY = worldY[vi];
        }
      }

      const spanX = Math.max(0.01, maxX - minX);
      const spanY = Math.max(0.01, maxY - minY);
      const mirrorRoots = new Set();
      const handleRoots = new Set();
      for (const [rootId, st] of islands.entries()) {
        const nx0 = (st.minX - minX) / spanX;
        const nx1 = (st.maxX - minX) / spanX;
        const ny0 = (st.minY - minY) / spanY;
        const ny1 = (st.maxY - minY) / spanY;
        if (st.tris >= 400 && st.tris <= 550 && (nx0 < 0.16 || nx1 > 0.84)) {
          mirrorRoots.add(rootId);
        } else if (st.tris >= 50 && st.tris <= 90 && ny0 > 0.45 && ny1 < 0.66) {
          handleRoots.add(rootId);
        }
      }

      const bodyTris = [];
      const mirrorTris = [];
      const handleTris = [];
      for (let t = 0; t < tCount; t++) {
        const a = idxArr[t * 3], b = idxArr[t * 3 + 1], c = idxArr[t * 3 + 2];
        const rootId = find(a);
        if (mirrorRoots.has(rootId)) mirrorTris.push(a, b, c);
        else if (handleRoots.has(rootId)) handleTris.push(a, b, c);
        else bodyTris.push(a, b, c);
      }

      const sortedIdx = new Uint32Array(bodyTris.length + mirrorTris.length + handleTris.length);
      sortedIdx.set(bodyTris, 0);
      sortedIdx.set(mirrorTris, bodyTris.length);
      sortedIdx.set(handleTris, bodyTris.length + mirrorTris.length);
      geo.setIndex(new THREE.BufferAttribute(sortedIdx, 1));
      geo.clearGroups();
      geo.addGroup(0, bodyTris.length, 0);
      geo.addGroup(bodyTris.length, mirrorTris.length, 1);
      geo.addGroup(bodyTris.length + mirrorTris.length, handleTris.length, 2);

      mesh.geometry = geo;
      mesh.material = [this.bodyMaterial, this.bodyMaterial, this.bodyMaterial];
    } else {
      mesh.geometry = geo;
      mesh.material = this.bodyMaterial;
    }
    this.bodyMesh = mesh;

    // Pre-build 100% REAL 3D Comic Ink Lines + Inverted-Hull Silhouette Outline (zero fake 2D lines!)
    // Threshold 13.5° cleanly traces the real hood diagonals from windshield to grille, door seams & arches!
    const edgesGeo = new THREE.EdgesGeometry(geo, 13.5);
    const edgesMat = new THREE.LineBasicMaterial({
      color: 0x07080c,
      transparent: true,
      opacity: 0.92
    });
    this.comicEdgeLines = new THREE.LineSegments(edgesGeo, edgesMat);
    this.comicEdgeLines.visible = false;
    mesh.add(this.comicEdgeLines);

    // Classic Borderlands / Cel-Shaded inverted-hull ink silhouette wrapping the Swift's exact 3D contour
    const outlineGeo = geo.clone();
    const oPos = outlineGeo.attributes.position;
    const oNorm = outlineGeo.attributes.normal;
    const pushAmt = 0.011;
    for (let i = 0; i < oPos.count; i++) {
      oPos.setXYZ(
        i,
        oPos.getX(i) + oNorm.getX(i) * pushAmt,
        oPos.getY(i) + oNorm.getY(i) * pushAmt,
        oPos.getZ(i) + oNorm.getZ(i) * pushAmt
      );
    }
    oPos.needsUpdate = true;
    const outlineMat = new THREE.MeshBasicMaterial({
      color: 0x07080b,
      side: THREE.BackSide
    });
    this.comicOutlineMesh = new THREE.Mesh(outlineGeo, outlineMat);
    this.comicOutlineMesh.visible = false;
    mesh.add(this.comicOutlineMesh);

    // Pre-build subtle metallic pearl flake normal map for Ramone's Candy Pearl paint!
    this.flakeNormalMap = this.createPearlFlakeNormalMap();
  }

  createPearlFlakeNormalMap() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(256, 256);
    const d = img.data;
    // Neutral normal (128, 128, 255) with micro metallic crystal facets sparkling at subtle angles!
    for (let i = 0; i < d.length; i += 4) {
      const spark = Math.random();
      if (spark > 0.72) {
        d[i] = 100 + Math.floor(Math.random() * 56);
        d[i + 1] = 100 + Math.floor(Math.random() * 56);
        d[i + 2] = 242;
      } else {
        d[i] = 128;
        d[i + 1] = 128;
        d[i + 2] = 255;
      }
      d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(18, 18);
    tex.needsUpdate = true;
    return tex;
  }

  applyBlackoutGrilleSplit(mesh, carBox, carSize) {
    // Keeps the left/right crystal headlights intact while turning the center upper & lower grilles
    // and chrome fog bezels into sleek stealth black!
    let srcGeo = mesh.geometry;
    if (!srcGeo.attributes.normal) srcGeo.computeVertexNormals();
    const geo = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();

    mesh.updateWorldMatrix(true, false);
    const matWorld = mesh.matrixWorld;
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const count = pos.count;
    const vWorld = new THREE.Vector3();

    const lightPos = [], lightNorm = [], lightUv = [];
    const grillePos = [], grilleNorm = [], grilleUv = [];

    for (let i = 0; i < count; i += 3) {
      let avgX = 0, avgY = 0, avgZ = 0;
      for (let k = 0; k < 3; k++) {
        vWorld.fromBufferAttribute(pos, i + k).applyMatrix4(matWorld);
        avgX += vWorld.x;
        avgY += vWorld.y;
        avgZ += vWorld.z;
      }
      avgX /= 3;
      avgY /= 3;
      avgZ /= 3;

      // Blackout ONLY the upper center honeycomb grille (strictly between headlights: |x| < 23.5% width)
      // AND the ENTIRE lower fog-light bezel housing up to 31.5% height (removes those stray white corner triangles!)
      const isUpperCenterGrille = Math.abs(avgX) < carSize.x * 0.235 && avgY < carBox.min.y + carSize.y * 0.52 && avgZ > 0;
      const isLowerFogBezel = avgY < carBox.min.y + carSize.y * 0.315 && avgZ > 0;
      const toBlack = isUpperCenterGrille || isLowerFogBezel;

      const tPos = toBlack ? grillePos : lightPos;
      const tNorm = toBlack ? grilleNorm : lightNorm;
      const tUv = toBlack ? grilleUv : lightUv;

      for (let k = 0; k < 3; k++) {
        tPos.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
        tNorm.push(norm.getX(i + k), norm.getY(i + k), norm.getZ(i + k));
        if (uv) tUv.push(uv.getX(i + k), uv.getY(i + k));
      }
    }

    const lightCount = lightPos.length / 3;
    const grilleCount = grillePos.length / 3;

    const mergedPos = new Float32Array(lightPos.length + grillePos.length);
    mergedPos.set(lightPos, 0);
    mergedPos.set(grillePos, lightPos.length);

    const mergedNorm = new Float32Array(lightNorm.length + grilleNorm.length);
    mergedNorm.set(lightNorm, 0);
    mergedNorm.set(grilleNorm, lightNorm.length);

    const newGeo = new THREE.BufferGeometry();
    newGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
    newGeo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
    if (uv) {
      const mergedUv = new Float32Array(lightUv.length + grilleUv.length);
      mergedUv.set(lightUv, 0);
      mergedUv.set(grilleUv, lightUv.length);
      newGeo.setAttribute('uv', new THREE.BufferAttribute(mergedUv, 2));
    }
    newGeo.clearGroups();
    newGeo.addGroup(0, lightCount, 0);
    newGeo.addGroup(lightCount, grilleCount, 1);

    const headlightMat = new THREE.MeshStandardMaterial({
      map: mesh.material?.map || null,
      color: 0xd8e2f0,
      emissive: new THREE.Color(0xe0f0ff),
      emissiveIntensity: 0.42,
      roughness: 0.08,
      metalness: 0.22,
      envMapIntensity: 1.8
    });
    this.headlightGlassMat = headlightMat;

    const blackoutGrilleMat = mesh.material.clone();
    blackoutGrilleMat.color.set(0x0b0d13);
    blackoutGrilleMat.emissive = new THREE.Color(0x000000);
    blackoutGrilleMat.emissiveIntensity = 0;
    blackoutGrilleMat.roughness = 0.44;
    blackoutGrilleMat.metalness = 0.25;

    mesh.geometry = newGeo;
    mesh.material = [headlightMat, blackoutGrilleMat];
  }

  mount3DSportRim(wheelNode) {
    // Replaces the flat sticker rim with a real 3D concave 5-twin-spoke sport alloy wheel + rotor + red caliper!
    // In wheelNode local space: +X (+0.115) is ALWAYS the outward face, rim radius = 0.268.
    const rimGroup = new THREE.Group();

    // Dark recessed inner barrel backing (low-poly fast cylinders = crisp & smooth on tablet!)
    const backingMat = new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.85, metalness: 0.2 });
    const backing = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.258, 0.16, 20), backingMat);
    backing.rotation.z = Math.PI / 2;
    backing.position.x = 0.015;
    rimGroup.add(backing);

    // Metallic brake rotor disc visible behind spokes
    const rotorMat = new THREE.MeshStandardMaterial({ color: 0x7b8391, metalness: 0.82, roughness: 0.34 });
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.022, 18), rotorMat);
    rotor.rotation.z = Math.PI / 2;
    rotor.position.x = 0.052;
    rimGroup.add(rotor);

    // Sporty crimson brake caliper tucked inside rotor
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xd91f32, metalness: 0.35, roughness: 0.35 });
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.105, 0.068), caliperMat);
    caliper.position.set(0.068, 0.04, -0.115);
    rimGroup.add(caliper);

    // Outer 3D Alloy Rim Lip (optimized segment count -> 3x fewer triangles, still smooth!)
    const outerLip = new THREE.Mesh(new THREE.TorusGeometry(0.256, 0.022, 8, 26), this.rimMaterial);
    outerLip.rotation.y = Math.PI / 2;
    outerLip.position.x = 0.114;
    rimGroup.add(outerLip);

    // Inner recessed lip ring
    const innerLip = new THREE.Mesh(new THREE.TorusGeometry(0.242, 0.014, 7, 24), this.rimMaterial);
    innerLip.rotation.y = Math.PI / 2;
    innerLip.position.x = 0.088;
    rimGroup.add(innerLip);

    // 5 Swappable 3D Rim Spoke Styles (instantly toggled with zero runtime lag!)
    const styleGroups = {
      ysport: new THREE.Group(),
      aero: new THREE.Group(),
      star5: new THREE.Group(),
      mesh: new THREE.Group(),
      classic: new THREE.Group()
    };

    // Style 1: Y-Sport (5 Concave Twin-Spokes)
    for (let i = 0; i < 5; i++) {
      const baseAngle = (i / 5) * Math.PI * 2;
      [-0.14, 0.14].forEach((offset) => {
        const pivot = new THREE.Group();
        pivot.rotation.x = baseAngle + offset;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.21, 0.022), this.rimMaterial);
        spoke.position.set(0.095, 0.146, 0);
        spoke.rotation.z = -0.16;
        pivot.add(spoke);
        styleGroups.ysport.add(pivot);
      });
    }

    // Style 2: Aero M3 (Tesla Model 3 Aero Turbine Blades — fast StandardMaterial!)
    const aeroAccentMat = new THREE.MeshStandardMaterial({
      color: 0x10131a,
      metalness: 0.42,
      roughness: 0.24
    });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.x = a;
      // Wide sculpted aero fin
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.20, 0.088), this.rimMaterial);
      blade.position.set(0.098, 0.145, 0.022);
      blade.rotation.z = -0.10;
      blade.rotation.x = 0.18;
      pivot.add(blade);
      // Dark contrasting aero vane insert
      const insert = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.18, 0.044), aeroAccentMat);
      insert.position.set(0.092, 0.14, -0.042);
      insert.rotation.z = -0.10;
      pivot.add(insert);
      styleGroups.aero.add(pivot);
    }

    // Style 3: 5-Star (Bold Classic JDM 5-Spoke Deep Concave)
    for (let i = 0; i < 5; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.x = (i / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.215, 0.056), this.rimMaterial);
      spoke.position.set(0.094, 0.146, 0);
      spoke.rotation.z = -0.20;
      pivot.add(spoke);
      styleGroups.star5.add(pivot);
    }

    // Style 4: Rally Mesh (14-Spoke Multi-Mesh WRC / BBS style!)
    for (let i = 0; i < 14; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.x = (i / 14) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.215, 0.015), this.rimMaterial);
      spoke.position.set(0.096, 0.146, 0);
      spoke.rotation.z = -0.14;
      pivot.add(spoke);
      styleGroups.mesh.add(pivot);
    }

    // Style 5: Classic Baby Moon (Optimized fast StandardMaterial + low-poly smooth geometry!)
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.246, 0.246, 0.024, 24), this.rimMaterial);
    dish.rotation.z = Math.PI / 2;
    dish.position.x = 0.102;
    styleGroups.classic.add(dish);

    const chromeTrimMat = new THREE.MeshStandardMaterial({
      color: 0xf4f8ff,
      metalness: 1.0,
      roughness: 0.06,
      envMapIntensity: 1.8
    });
    const beautyRing = new THREE.Mesh(new THREE.TorusGeometry(0.240, 0.017, 8, 26), chromeTrimMat);
    beautyRing.rotation.y = Math.PI / 2;
    beautyRing.position.x = 0.116;
    styleGroups.classic.add(beautyRing);

    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.008, 7, 22), chromeTrimMat);
    innerRing.rotation.y = Math.PI / 2;
    innerRing.position.x = 0.115;
    styleGroups.classic.add(innerRing);

    const babyMoon = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 12), chromeTrimMat);
    babyMoon.scale.set(0.42, 1.0, 1.0);
    babyMoon.position.x = 0.112;
    styleGroups.classic.add(babyMoon);

    Object.values(styleGroups).forEach((g) => rimGroup.add(g));
    this.rimStyleGroups.push(styleGroups);

    // 3D Sculpted Tire Sidewall Options (Textured full whitewall & sleek white line — optimized verts!)
    const whitewallTex = this.createWhitewallTireTexture();
    const whitewallMat = new THREE.MeshStandardMaterial({
      map: whitewallTex,
      roughness: 0.56,
      metalness: 0.03,
      side: THREE.DoubleSide
    });

    const whiteLineMesh = new THREE.Mesh(new THREE.RingGeometry(0.290, 0.310, 32), whitewallMat);
    whiteLineMesh.rotation.y = Math.PI / 2;
    whiteLineMesh.position.x = 0.1325;
    whiteLineMesh.visible = false;
    rimGroup.add(whiteLineMesh);

    const whiteWallMesh = new THREE.Mesh(new THREE.TorusGeometry(0.296, 0.038, 10, 30), whitewallMat);
    whiteWallMesh.rotation.y = Math.PI / 2;
    whiteWallMesh.scale.set(1.0, 1.0, 0.28);
    whiteWallMesh.position.x = 0.128;
    whiteWallMesh.visible = false;
    rimGroup.add(whiteWallMesh);

    this.tireSidewallGroups.push({ whiteline: whiteLineMesh, whitewall: whiteWallMesh });

    // Center hub + lug ring + chrome cap
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.072, 0.045, 20), this.rimMaterial);
    hub.rotation.z = Math.PI / 2;
    hub.position.x = 0.084;
    rimGroup.add(hub);

    const capMat = new THREE.MeshStandardMaterial({ color: 0xe8eef8, metalness: 0.95, roughness: 0.12 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.016, 16), capMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = 0.106;
    rimGroup.add(cap);

    wheelNode.add(rimGroup);
  }

  createWhitewallTireTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#cfd5de');
    grad.addColorStop(0.25, '#f2f4f8');
    grad.addColorStop(0.55, '#ffffff');
    grad.addColorStop(0.82, '#e6eaf0');
    grad.addColorStop(1.0, '#c6cdd8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(130, 140, 155, 0.16)';
    ctx.lineWidth = 2;
    for (let y = 24; y < 240; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  addModernLEDHeadlights(carBox, carSize) {
    // Clean, realistic LED glow seated flush inside each headlight + organic seamless floor light pool!
    // (NO protruding bars outside fenders, NO rectangular plane edges on the floor!)
    this.headlightGroup = new THREE.Group();
    this.carGroup.add(this.headlightGroup);

    const ledGlowTex = this.createRadialGlowTexture('rgba(240, 248, 255, 0.88)', 'rgba(185, 220, 255, 0.20)');
    const fogGlowTex = this.createRadialGlowTexture('rgba(240, 248, 255, 0.78)', 'rgba(185, 220, 255, 0.16)');

    const yHead = carBox.min.y + carSize.y * 0.43;
    const zHead = carBox.max.z - carSize.z * 0.085;
    const xHead = carSize.x * 0.305;

    // Millimeter-aligned inside the round fog-lamp ring (adjusted inward, slightly down & forward from zoom ref!)
    const yFog = carBox.min.y + carSize.y * 0.236;
    const zFog = carBox.max.z - carSize.z * 0.056;
    const xFog = carSize.x * 0.312;

    const fogBulbMat = new THREE.MeshBasicMaterial({ color: 0xf4f9ff, toneMapped: false });
    this.fogBulbMat = fogBulbMat;
    this.headlightHaloMats = [];
    this.fogHaloMats = [];

    [-1, 1].forEach((side) => {
      // Intense crisp LED glow centered directly over each headlight lens
      const haloMat = new THREE.SpriteMaterial({
        map: ledGlowTex,
        color: 0xeef6ff,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      });
      this.headlightHaloMats.push(haloMat);
      const halo = new THREE.Sprite(haloMat);
      halo.position.set(side * xHead, yHead, zHead + 0.02);
      halo.scale.set(0.52, 0.35, 1);
      this.headlightGroup.add(halo);

      // Glowing round LED fog lamp lens seated dead-center inside each fog circle without clipping bezel!
      const fogBulb = new THREE.Mesh(new THREE.SphereGeometry(0.041, 14, 14), fogBulbMat);
      fogBulb.scale.set(1.0, 1.0, 0.36);
      fogBulb.position.set(side * xFog, yFog, zFog + 0.016);
      this.headlightGroup.add(fogBulb);

      const fogHaloMat = new THREE.SpriteMaterial({
        map: fogGlowTex,
        color: 0xeef6ff,
        transparent: true,
        opacity: 0.70,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      });
      this.fogHaloMats.push(fogHaloMat);
      const fogHalo = new THREE.Sprite(fogHaloMat);
      fogHalo.position.set(side * xFog, yFog, zFog + 0.045);
      fogHalo.scale.set(0.25, 0.22, 1);
      this.headlightGroup.add(fogHalo);
    });

    // Seamless Tesla-style soft elliptical front headlight light pool (NO straight diagonal cut lines!)
    const poolCanvas = document.createElement('canvas');
    poolCanvas.width = 512;
    poolCanvas.height = 512;
    const pctx = poolCanvas.getContext('2d');
    pctx.clearRect(0, 0, 512, 512);

    pctx.save();
    pctx.translate(256, 230);
    pctx.scale(1.18, 0.84);
    const fan = pctx.createRadialGradient(0, -10, 12, 0, 18, 195);
    fan.addColorStop(0.0, 'rgba(240, 248, 255, 0.48)');
    fan.addColorStop(0.32, 'rgba(218, 234, 255, 0.24)');
    fan.addColorStop(0.65, 'rgba(188, 210, 245, 0.07)');
    fan.addColorStop(0.92, 'rgba(165, 190, 230, 0.01)');
    fan.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    pctx.fillStyle = fan;
    pctx.beginPath();
    pctx.arc(0, 0, 196, 0, Math.PI * 2);
    pctx.fill();
    pctx.restore();

    const poolTex = new THREE.CanvasTexture(poolCanvas);
    poolTex.colorSpace = THREE.SRGBColorSpace;
    this.headlightPoolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      color: 0xeef6ff,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      blending: THREE.AdditiveBlending,
      toneMapped: false
    });
    const poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 5.2), this.headlightPoolMat);
    poolMesh.rotation.x = -Math.PI / 2;
    poolMesh.position.set(0, 0.011, carBox.max.z + 1.05);
    poolMesh.renderOrder = 3;
    this.headlightGroup.add(poolMesh);

    // Subtle real front light so the glossy floor reflects the headlights organically
    this.frontBeamLight = new THREE.PointLight(0xdcecff, 1.35, 5.5, 2);
    this.frontBeamLight.position.set(0, 0.55, carBox.max.z + 0.75);
    this.headlightGroup.add(this.frontBeamLight);
  }

  addBrakeLightHalos(carBox, carSize) {
    this.brakeHalos = [];
    const haloTex = this.createRadialGlowTexture('rgba(255, 40, 56, 0.95)', 'rgba(255, 16, 36, 0.35)');
    const zRear = carBox.min.z - 0.03;
    const yTail = carBox.min.y + carSize.y * 0.56;
    const xTail = carSize.x * 0.37;

    [-xTail, xTail].forEach((x) => {
      const mat = new THREE.SpriteMaterial({
        map: haloTex,
        color: 0xff2236,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(x, yTail, zRear);
      sp.scale.set(0.62, 0.62, 1);
      this.carGroup.add(sp);
      this.brakeHalos.push({ sprite: sp, baseOp: 0.18, maxOp: 0.92 });
    });

    const topMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: 0xff1e32,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const topSp = new THREE.Sprite(topMat);
    topSp.position.set(0, carBox.min.y + carSize.y * 0.87, carBox.min.z + carSize.z * 0.11);
    topSp.scale.set(0.75, 0.28, 1);
    this.carGroup.add(topSp);
    this.brakeHalos.push({ sprite: topSp, baseOp: 0.0, maxOp: 0.88 });
  }

  addRearLicensePlate(carBox, carSize) {
    this.plateCanvas = document.createElement('canvas');
    this.plateCanvas.width = 512;
    this.plateCanvas.height = 176;
    this.plateTexture = new THREE.CanvasTexture(this.plateCanvas);
    this.plateTexture.colorSpace = THREE.SRGBColorSpace;

    const plateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.43, 0.168),
      new THREE.MeshBasicMaterial({ map: this.plateTexture, transparent: true })
    );
    plateMesh.position.set(0, carBox.min.y + carSize.y * 0.226, carBox.min.z - 0.012);
    plateMesh.rotation.y = Math.PI;
    this.carGroup.add(plateMesh);
    this.updatePlateTexture(state.toybox.plate);
  }

  createTwoToneRoofTexture(baseColorHex) {
    // Pixel-exact two-tone mask along normalized height V = ny (V=1 top of roof -> y=0 in canvas, V=0 bottom -> y=512).
    // Cuts cleanly right at the top edge of the windows & rear spoiler with ZERO jagged triangles!
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Roof cutoff at ny = 0.802 -> canvas y = (1 - 0.802) * 512 ≈ 101px from top
    const cutY = Math.round((1 - 0.802) * 512);

    ctx.fillStyle = '#090b10'; // Gloss piano black roof & spoiler
    ctx.fillRect(0, 0, 16, cutY);

    ctx.fillStyle = baseColorHex; // Pure body color below window top line
    ctx.fillRect(0, cutY, 16, 512 - cutY);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  createCruisinTexture(baseColorHex) {
    // Radiator Springs "Cruisin' McQueen" (Ramone Pearl Candy Red):
    // 1. Deep metallic pearl candy red with fine golden-ruby metallic pearl flecks ("perlitas"!)
    // 2. Front edge of pearl cove curves naturally along the real Swift fender-to-door seam!
    // 3. Entire teardrop silhouette & slender golden spear sweep subtly UPWARD (~5° wedge)
    //    parallel to the Suzuki Swift's ascending window beltline so it flows 100% naturally!
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = baseColorHex;
    ctx.fillRect(0, 0, 2048, 1024);

    // Fine metallic pearl sparkle flecks ("perlitas") across the candy paint
    for (let i = 0; i < 6500; i++) {
      const px = Math.random() * 2048;
      const py = Math.random() * 1024;
      const a = 0.06 + Math.random() * 0.16;
      const r = 0.7 + Math.random() * 1.1;
      ctx.fillStyle = Math.random() > 0.35 ? `rgba(255, 226, 188, ${a})` : `rgba(255, 120, 140, ${a})`;
      ctx.fillRect(px, py, r, r);
    }

    // Side Door Teardrop Cove:
    // Front edge curves smoothly matching the real Swift fender-door seam (top x=1402 -> mid x=1392 -> bottom x=1364)
    // Entire shape rises gently toward the rear (matching the ascending Swift beltline!)
    ctx.save();
    const covePath = new Path2D();
    covePath.moveTo(1400, 588); // Upper front corner tucked right on curved door seam
    covePath.bezierCurveTo(1180, 566, 900, 578, 706, 622);  // Sweeps subtly UPWARD parallel to windows!
    covePath.bezierCurveTo(676, 630, 676, 656, 706, 668);   // Crisp smooth rounded rear teardrop tip
    covePath.bezierCurveTo(895, 738, 1165, 774, 1366, 774); // Sweeping lower arc rising cleanly toward tail
    covePath.quadraticCurveTo(1396, 682, 1400, 588);        // Subtle natural curve matching real door seam!
    covePath.closePath();

    // Silky Pearl White / Cream gradient
    const pearlGrad = ctx.createLinearGradient(680, 570, 1400, 775);
    pearlGrad.addColorStop(0.0, '#fcfaf5');
    pearlGrad.addColorStop(0.55, '#f4efe4');
    pearlGrad.addColorStop(1.0, '#e8dfd0');
    ctx.fillStyle = pearlGrad;
    ctx.fill(covePath);

    // Refined metallic gold edge trim
    ctx.strokeStyle = '#c89624';
    ctx.lineWidth = 6.5;
    ctx.stroke(covePath);

    ctx.strokeStyle = '#f6db82';
    ctx.lineWidth = 2.2;
    ctx.stroke(covePath);

    // Sleek, slender golden lightning spear aligned along the exact ascending wedge axis of the cove!
    ctx.save();
    ctx.translate(1095, 670);
    ctx.rotate(0.088); // ~5° upward wedge from front (+X) to rear (-X) matching the Swift beltline!

    const boltGrad = ctx.createLinearGradient(-190, 0, 195, 0);
    boltGrad.addColorStop(0.0, '#b57e12');
    boltGrad.addColorStop(0.45, '#e8b62c');
    boltGrad.addColorStop(1.0, '#ffe169');

    ctx.fillStyle = boltGrad;
    ctx.beginPath();
    ctx.moveTo(195, 0);    // sleek forward needle tip
    ctx.lineTo(12, -16);   // subtle upper kink
    ctx.lineTo(24, 2);     // crisp zig
    ctx.lineTo(-190, 6);   // slender rear needle tail
    ctx.lineTo(-8, 22);    // subtle lower kink
    ctx.lineTo(-20, 4);    // crisp zag
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 245, 195, 0.78)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  createComicGTITexture(baseColorHex) {
    // Pure illustrated Cel-Shaded comic gradient with ZERO fake 2D lines!
    // All black ink lines now come 100% from the Swift's REAL 3D creases (EdgesGeometry + Inverted-Hull Silhouette)!
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    const base = new THREE.Color(baseColorHex);
    const hsl = { h: 0, s: 0, l: 0 };
    base.getHSL(hsl);
    const hiHex = '#' + new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.1), Math.min(0.66, hsl.l + 0.12)).getHexString();
    const loHex = '#' + new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.05), Math.max(0.11, hsl.l - 0.14)).getHexString();

    // Clean comic cel-shading bands (highlight upper surfaces -> vivid midtone -> inked deep shadow near skirt)
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, hiHex);
    grad.addColorStop(0.24, baseColorHex);
    grad.addColorStop(0.55, hiHex);
    grad.addColorStop(0.72, baseColorHex);
    grad.addColorStop(0.88, loHex);
    grad.addColorStop(1.0, '#141115');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 512);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  updatePlateTexture(text) {
    if (!this.plateCanvas || !this.plateTexture) return;
    const ctx = this.plateCanvas.getContext('2d');
    const w = this.plateCanvas.width;
    const h = this.plateCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Sleek dark stealth rounded plate (Tesla-inspired minimal look)
    const r = 22;
    ctx.beginPath();
    ctx.moveTo(r, 4);
    ctx.lineTo(w - r, 4);
    ctx.quadraticCurveTo(w - 4, 4, w - 4, r);
    ctx.lineTo(w - 4, h - r);
    ctx.quadraticCurveTo(w - 4, h - 4, w - r, h - 4);
    ctx.lineTo(r, h - 4);
    ctx.quadraticCurveTo(4, h - 4, 4, h - r);
    ctx.lineTo(4, r);
    ctx.quadraticCurveTo(4, 4, r, 4);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#171b24');
    grad.addColorStop(1, '#0b0d12');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 4;
    ctx.stroke();

    const label = (text || 'SWIFT').trim().toUpperCase().slice(0, 9);
    ctx.fillStyle = '#e8edf6';
    ctx.font = '600 72px -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, h / 2 + 3);

    this.plateTexture.needsUpdate = true;
  }

  updateAppearance() {
    if (!this.bodyMaterial) return;

    const { color, finish, wrap, rimId, plate } = state.toybox;

    if (this.bodyWrapTexture) this.bodyWrapTexture.dispose();
    if (this.roofWrapTexture) this.roofWrapTexture.dispose();

    if (wrap === 'contrast_roof') {
      this.bodyWrapTexture = this.createTwoToneRoofTexture(finish === 'chameleon' ? '#ffffff' : color);
      this.bodyMaterial.map = this.bodyWrapTexture;
      this.bodyMaterial.color.set('#ffffff');
    } else if (wrap === 'cruisin') {
      this.bodyWrapTexture = this.createCruisinTexture(finish === 'chameleon' ? '#ffffff' : color);
      this.bodyMaterial.map = this.bodyWrapTexture;
      this.bodyMaterial.color.set('#ffffff');
    } else if (wrap === 'comic_gti') {
      this.bodyWrapTexture = this.createComicGTITexture(finish === 'chameleon' ? '#ffffff' : color);
      this.bodyMaterial.map = this.bodyWrapTexture;
      this.bodyMaterial.color.set('#ffffff');
    } else {
      this.bodyMaterial.map = null;
      this.bodyMaterial.color.set(color);
    }

    if (this.comicEdgeLines) {
      this.comicEdgeLines.visible = wrap === 'comic_gti';
    }
    if (this.comicOutlineMesh) {
      this.comicOutlineMesh.visible = wrap === 'comic_gti';
    }

    const isPearlCruisin = wrap === 'cruisin';
    if (this.flakeNormalMap) {
      this.bodyMaterial.normalMap = isPearlCruisin ? this.flakeNormalMap : null;
      this.bodyMaterial.normalScale.set(isPearlCruisin ? 0.22 : 0, isPearlCruisin ? 0.22 : 0);
    }

    const applyFinish = (mat, isBlackRoof = false) => {
      if (isBlackRoof) {
        mat.metalness = 0.14;
        mat.roughness = 0.12;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.05;
        mat.iridescence = 0.0;
        mat.envMapIntensity = 1.1;
        mat.needsUpdate = true;
        return;
      }
      if (finish === 'chrome') {
        mat.metalness = 1.0;
        mat.roughness = 0.05;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.03;
        mat.iridescence = 0.0;
        mat.envMapIntensity = 1.65;
      } else if (finish === 'chameleon') {
        mat.metalness = 0.78;
        mat.roughness = 0.16;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.05;
        mat.iridescence = 1.0;
        mat.iridescenceIOR = 1.85;
        mat.iridescenceThicknessRange = [180, 620];
        mat.envMapIntensity = 1.45;
      } else if (finish === 'matte') {
        mat.metalness = 0.08;
        mat.roughness = 0.74;
        mat.clearcoat = 0.0;
        mat.iridescence = 0.0;
        mat.envMapIntensity = 0.45;
      } else if (wrap === 'cruisin') {
        // Ramone's Candy Pearl Metal Flake finish (deep sparkling pearl + glossy clearcoat!)
        mat.metalness = 0.52;
        mat.roughness = 0.14;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.03;
        mat.iridescence = 0.25;
        mat.iridescenceIOR = 1.45;
        mat.envMapIntensity = 1.45;
      } else {
        // Real 2-stage automotive clearcoat paint (pigmented base + glossy clearcoat -> vivid Tesla Red/Blue!)
        mat.metalness = 0.20;
        mat.roughness = 0.18;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.04;
        mat.iridescence = 0.0;
        mat.envMapIntensity = 1.15;
      }
      mat.needsUpdate = true;
    };

    applyFinish(this.bodyMaterial, false);
    applyFinish(this.roofMaterial, wrap === 'contrast_roof');

    // Sync the Tesla-style backdrop studio aura color softly to your Swift's paint!
    if (this.studioAuraSprite) {
      const auraColor = new THREE.Color(color);
      if (finish === 'matte' || color.toLowerCase() === '#181b21') {
        this.studioAuraSprite.material.color.set('#cfd6e3');
      } else {
        // Blend slightly with soft studio white so bright & dark colors both glow tastefully
        auraColor.lerp(new THREE.Color('#e6ebf5'), 0.28);
        this.studioAuraSprite.material.color.copy(auraColor);
      }
    }

    const rim = RIM_OPTIONS.find((r) => r.id === rimId) || RIM_OPTIONS[0];
    if (this.rimMaterial) {
      this.rimMaterial.color.set(rim.color);
      this.rimMaterial.metalness = rim.metalness;
      this.rimMaterial.roughness = rim.roughness;
      this.rimMaterial.needsUpdate = true;
    }

    // Active 3D Rim Style (Y-Sport / Aero M3 / 5-Star / Rally Mesh / Classic Baby Moon)
    const activeStyle = state.toybox.rimStyleId || 'ysport';
    for (const grp of this.rimStyleGroups) {
      Object.entries(grp).forEach(([key, node]) => {
        node.visible = key === activeStyle;
      });
    }

    // Active Tire Sidewall Style (Negras / Línea Blanca / Cara Blanca)
    const activeTire = state.toybox.tireId || 'black';
    for (const tg of this.tireSidewallGroups) {
      tg.whiteline.visible = activeTire === 'whiteline';
      tg.whitewall.visible = activeTire === 'whitewall';
    }

    // Interior Upholstery Theme (6 rich color dots!)
    const interiorOpt = INTERIOR_OPTIONS.find((o) => o.id === (state.toybox.interiorId || 'white')) || INTERIOR_OPTIONS[1];
    if (this.seatMaterial) {
      this.seatMaterial.color.set(interiorOpt.seatColor);
      this.seatMaterial.roughness = interiorOpt.roughness;
      this.seatMaterial.needsUpdate = true;
    }

    // Glass Mode (Cristal | Polarizado) + 6 Tint Colors!
    const glassId = state.toybox.glassId || 'tinted';
    if (this.glassMaterial) {
      if (glassId === 'clear') {
        this.glassMaterial.color.set('#1f2836');
        this.glassMaterial.opacity = 0.34;
      } else {
        const tintOpt = GLASS_TINT_OPTIONS.find((t) => t.id === (state.toybox.glassTintId || 'dark')) || GLASS_TINT_OPTIONS[0];
        this.glassMaterial.color.set(tintOpt.color);
        this.glassMaterial.opacity = tintOpt.opacity;
      }
      this.glassMaterial.needsUpdate = true;
    }

    // Blackout Accent Trim: Side Mirrors & 4 Door Handles (independent piano gloss black!)
    if (this.bodyMesh && Array.isArray(this.bodyMesh.material) && this.glossBlackTrimMat) {
      this.bodyMesh.material[1] = state.toybox.blackMirrors ? this.glossBlackTrimMat : this.bodyMaterial;
      this.bodyMesh.material[2] = state.toybox.blackHandles ? this.glossBlackTrimMat : this.bodyMaterial;
    }

    // Modern LED Headlights & Fog Lamps Tone + visibility
    const ledsOn = state.toybox.headlightsOn !== false;
    const headTone = HEADLIGHT_TONES.find((t) => t.id === (state.toybox.headlightToneId || 'ice')) || HEADLIGHT_TONES[0];
    const fogTone = FOG_TONES.find((t) => t.id === (state.toybox.fogToneId || 'white')) || FOG_TONES[0];

    if (this.headlightGroup) {
      this.headlightGroup.visible = ledsOn;
    }
    if (this.headlightGlassMat) {
      this.headlightGlassMat.emissive.set(headTone.emissive);
      this.headlightGlassMat.emissiveIntensity = ledsOn ? 0.44 : 0.03;
    }
    for (const m of this.headlightHaloMats) {
      m.color.set(headTone.color);
    }
    if (this.headlightPoolMat) {
      this.headlightPoolMat.color.set(headTone.color);
    }
    if (this.frontBeamLight) {
      this.frontBeamLight.color.set(headTone.beam);
    }
    if (this.fogBulbMat) {
      this.fogBulbMat.color.set(fogTone.color);
    }
    for (const m of this.fogHaloMats) {
      m.color.set(fogTone.halo);
    }

    this.updatePlateTexture(plate);
  }

  getTabletDistScale() {
    const w = this.container?.clientWidth || window.innerWidth || 1280;
    // Tablets (10.95" ~900-1300px CSS width) need slightly extra pullback to match a wide Model 3 screen!
    return w <= 1360 ? 1.14 : 1.0;
  }

  resetCamera() {
    const dScale = this.getTabletDistScale();
    if (state.live.driving) {
      this.targetAzimuth = 0.0;
      this.targetPolar = 1.19;    // Lower horizon angle -> sees much more road ahead of the Swift!
      this.targetDist = 12.6 * dScale;
    } else {
      // Low dramatic headlight-level Front 3/4 driver-side stance (just like Model 3 v12!)
      this.targetAzimuth = 2.32;
      this.targetPolar = 1.50;
      this.targetDist = (state.ui.panelCollapsed ? 6.7 : 7.05) * dScale;
    }
    this.velAzimuth = 0;
    this.velPolar = 0;
  }

  attachPointerControls() {
    const dom = this.renderer.domElement;

    const getPinchDist = (touches) => {
      const dx = touches[0].clientX - touches[1].clientX;
      const dy = touches[0].clientY - touches[1].clientY;
      return Math.hypot(dx, dy);
    };

    const onDown = (e) => {
      if (state.live.driving) return;
      if (e.touches && e.touches.length === 2) {
        this.isDragging = false;
        this.pinchStartDist = getPinchDist(e.touches);
        this.pinchStartCamDist = this.targetDist;
        return;
      }
      this.isDragging = true;
      const pt = e.touches ? e.touches[0] : e;
      this.lastPointerX = pt.clientX;
      this.lastPointerY = pt.clientY;
      this.velAzimuth = 0;
      this.velPolar = 0;
    };

    const onMove = (e) => {
      if (state.live.driving) return;
      if (e.touches && e.touches.length === 2 && this.pinchStartDist) {
        const cur = getPinchDist(e.touches);
        const ratio = this.pinchStartDist / Math.max(10, cur);
        this.targetDist = Math.max(4.4, Math.min(13.5, this.pinchStartCamDist * ratio));
        return;
      }
      if (!this.isDragging) return;
      const pt = e.touches ? e.touches[0] : e;
      const dx = pt.clientX - this.lastPointerX;
      const dy = pt.clientY - this.lastPointerY;
      this.lastPointerX = pt.clientX;
      this.lastPointerY = pt.clientY;

      // Natural Tesla-style drag: swipe right spins the car right!
      this.velAzimuth = dx * 0.0085;
      this.velPolar = -dy * 0.0055;
      this.targetAzimuth += this.velAzimuth;
      this.targetPolar = Math.max(0.65, Math.min(1.54, this.targetPolar + this.velPolar));
    };

    const onUp = (e) => {
      if (!e.touches || e.touches.length < 2) {
        this.pinchStartDist = null;
      }
      if (!e.touches || e.touches.length === 0) {
        this.isDragging = false;
      }
    };

    const onWheel = (e) => {
      if (state.live.driving) return;
      e.preventDefault();
      this.targetDist = Math.max(4.4, Math.min(13.5, this.targetDist + e.deltaY * 0.004));
    };

    dom.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    dom.addEventListener('touchstart', onDown, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onUp);
  }

  applyCameraFrameOffset(w, h) {
    if (!this.camera) return;
    if (w > 820) {
      const shiftX = Math.round(w * this.viewShiftRatio);
      const shiftY = Math.round(h * this.viewShiftYRatio);
      if (shiftX !== this.lastAppliedShiftX || shiftY !== this.lastAppliedShiftY) {
        this.lastAppliedShiftX = shiftX;
        this.lastAppliedShiftY = shiftY;
        if (shiftX === 0 && shiftY === 0) {
          this.camera.clearViewOffset();
        } else {
          this.camera.setViewOffset(w, h, shiftX, shiftY, w, h);
        }
      }
    } else {
      const shiftY = state.ui.panelCollapsed ? 0 : Math.round(h * 0.16);
      if (shiftY === 0) {
        this.camera.clearViewOffset();
      } else {
        this.camera.setViewOffset(w, h, 0, shiftY, w, h);
      }
      this.lastAppliedShiftX = null;
      this.lastAppliedShiftY = null;
    }
  }

  onResize() {
    if (!this.renderer || !this.camera) return;
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 720;
    this.camera.aspect = w / h;
    this.lastAppliedShiftX = null;
    this.applyCameraFrameOffset(w, h);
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

    // 1. Smoothly fade in minimalist highway lane lines ONLY while driving (pure Tesla studio when parked!)
    const targetLaneOp = isDriving ? 1.0 : 0.0;
    this.laneOpacityCurrent += (targetLaneOp - this.laneOpacityCurrent) * Math.min(1, dt * 3.5);
    for (const item of this.laneFadeMaterials) {
      item.mat.opacity = this.laneOpacityCurrent * item.maxOpacity;
    }
    if (this.studioAuraSprite) {
      // Bright warm studio halo when parked (Model 3 v12 style), softer subtle aura while driving
      const targetAura = isDriving ? 0.42 : 0.92;
      this.studioAuraSprite.material.opacity += (targetAura - this.studioAuraSprite.material.opacity) * Math.min(1, dt * 3);
    }

    // 2. Spin the 4 real Suzuki Swift 3D wheels + glide minimalist roadside cat's-eye reflectors at exact speed!
    if (speedMs > 0.1) {
      const moveZ = speedMs * dt;
      const dTheta = moveZ / 0.31;
      for (const w of this.wheels) {
        w.node.rotation.x += dTheta * w.spinDir;
      }
      for (const stud of this.roadReflectors) {
        stud.position.z -= moveZ;
        if (stud.position.z < -10) {
          stud.position.z += 60.8;
        }
      }
    }

    // Distance-feathered glow on the roadside cat's-eyes (brightens gently in headlight fan, 0 when parked!)
    if (this.roadReflectors.length) {
      const ledsBoost = state.toybox.headlightsOn !== false ? 1.0 : 0.55;
      for (const stud of this.roadReflectors) {
        const z = stud.position.z;
        let distFactor = 0;
        if (z > -9 && z < 48) {
          if (z < 0) distFactor = (z + 9) / 9;
          else if (z < 12) distFactor = 1.0;
          else distFactor = Math.max(0, 1 - (z - 12) / 36);
        }
        stud.material.opacity = this.laneOpacityCurrent * distFactor * 0.72 * ledsBoost;
      }
    }

    // 3. Keep all 4 tires firmly planted on the ground (no floating wheelie on slopes!)
    //    Only apply a tiny subtle suspension dive under braking.
    if (this.carGroup) {
      const targetPitch = isBraking ? 0.008 : 0;
      this.carGroup.rotation.x += (targetPitch - this.carGroup.rotation.x) * Math.min(1, dt * 8);
    }

    // 4. Dual-Intensity Real Automotive Taillights & Brake Lights:
    //    - LEDs OFF & no brake -> completely off (0.0)
    //    - LEDs ON & no brake  -> Level 1 running taillights (warm ruby glow, 3rd brake stays off!)
    //    - Braking             -> Level 2 intense brake flare + 3rd high brake LED + red floor reflection!
    const ledsOn = state.toybox.headlightsOn !== false;
    const targetBrake = isBraking ? 1.0 : 0.0;
    this.brakeGlowCurrent += (targetBrake - this.brakeGlowCurrent) * Math.min(1, dt * 16);

    const runningTail = ledsOn ? 0.52 : 0.0;
    const finalTailEmissive = runningTail + (2.75 - runningTail) * this.brakeGlowCurrent;
    for (const mat of this.tailLightMaterials) {
      mat.emissiveIntensity = finalTailEmissive;
    }

    for (let i = 0; i < this.brakeHalos.length; i++) {
      const h = this.brakeHalos[i];
      const isThirdBrake = i === this.brakeHalos.length - 1;
      const baseOp = isThirdBrake ? 0.0 : (ledsOn ? 0.34 : 0.0);
      h.sprite.material.opacity = baseOp + (h.maxOp - baseOp) * this.brakeGlowCurrent;
    }

    const baseRoadLight = ledsOn ? 0.65 : 0.0;
    if (this.brakeRoadLight) {
      this.brakeRoadLight.intensity = baseRoadLight + (4.2 - baseRoadLight) * this.brakeGlowCurrent;
    }
    const baseRoadGlow = ledsOn ? 0.22 : 0.0;
    if (this.brakeRoadGlowMesh) {
      this.brakeRoadGlowMesh.material.opacity = baseRoadGlow + (0.85 - baseRoadGlow) * this.brakeGlowCurrent;
    }

    // 4. Animated Chameleon / Iridescent paint shimmer (works cleanly with BOTH Limpio & Techo Negro!)
    if (state.toybox.finish === 'chameleon' && this.bodyMaterial) {
      this.chameleonPhase += dt * 0.35;
      const hue = (0.58 + Math.sin(this.chameleonPhase) * 0.18 + 1) % 1;
      this.bodyMaterial.color.setHSL(hue, 0.72, state.toybox.wrap === 'contrast_roof' ? 0.62 : 0.44);
    }

    // 5. Smoothly slide the Swift horizontally:
    //    - Panel open: shift left to clear side menu
    //    - Driving + Ambient Map ON (clean view): shift left to center cleanly in the LEFT 2/3 while Map takes RIGHT 1/3!
    //    - Parked 360° (clean view) or Map OFF: dead center (0.0)!
    const drivingMapSplit = state.ui.panelCollapsed && isDriving && state.settings.showAmbientMap !== false;
    const targetShiftX = !state.ui.panelCollapsed
      ? (isDriving ? 0.135 : 0.16)
      : (drivingMapSplit ? 0.165 : 0.0);
    const tripsVisible = state.trips.showCard !== false && state.ui.panelCollapsed;
    const targetShiftY = tripsVisible ? (isDriving ? 0.085 : 0.055) : 0.0;
    if (
      Math.abs(targetShiftX - this.viewShiftRatio) > 0.0005 ||
      Math.abs(targetShiftY - this.viewShiftYRatio) > 0.0005
    ) {
      this.viewShiftRatio += (targetShiftX - this.viewShiftRatio) * Math.min(1, dt * 7.5);
      this.viewShiftYRatio += (targetShiftY - this.viewShiftYRatio) * Math.min(1, dt * 7.5);
      const w = this.container.clientWidth || 1280;
      const h = this.container.clientHeight || 720;
      this.applyCameraFrameOffset(w, h);
    }

    // 6. Camera Choreography: Low Headlight-Level Front 3/4 when STOPPED ↔ Straight Chase when DRIVING
    // Automatically glide back to the original 360° parked view whenever exiting driving mode (Park / Stop / End Demo)!
    if (this.wasDriving && !isDriving) {
      this.resetCamera();
    }
    this.wasDriving = isDriving;

    if (isDriving) {
      const dScale = this.getTabletDistScale();
      const chaseAzimuth = 0.0;
      const chasePolar = 1.19;    // Lower angle -> much more road field visible ahead!
      const chaseDist = (12.6 + Math.min(0.8, speedMs * 0.018)) * dScale;
      let diff = ((chaseAzimuth - this.azimuth + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      this.azimuth += diff * Math.min(1, dt * 3.4);
      this.polar += (chasePolar - this.polar) * Math.min(1, dt * 3.4);
      this.dist += (chaseDist - this.dist) * Math.min(1, dt * 3.4);
      this.targetAzimuth = this.azimuth;
      this.targetPolar = this.polar;
      this.targetDist = this.dist;
    } else {
      if (!this.isDragging) {
        this.targetAzimuth += this.velAzimuth;
        this.targetPolar = Math.max(0.62, Math.min(1.54, this.targetPolar + this.velPolar));
        this.velAzimuth *= 0.92;
        this.velPolar *= 0.92;
      }
      // Shortest-path angular wrap so returning from Chase (0) -> Parked (2.32) glides cleanly!
      let diffAz = ((this.targetAzimuth - this.azimuth + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diffAz < -Math.PI) diffAz += Math.PI * 2;
      const smoothRate = Math.min(1, dt * (this.isDragging ? 14 : 6.5));
      this.azimuth += diffAz * smoothRate;
      this.polar += (this.targetPolar - this.polar) * smoothRate;
      this.dist += (this.targetDist - this.dist) * smoothRate;
    }

    const lookTargetZ = isDriving ? 3.2 : 0.0;
    const lookTargetY = isDriving ? 0.82 : 0.64;

    const sinP = Math.sin(this.polar);
    const camX = Math.sin(this.azimuth) * sinP * this.dist;
    const camY = Math.cos(this.polar) * this.dist + lookTargetY;
    const camZ = -Math.cos(this.azimuth) * sinP * this.dist + (isDriving ? -0.2 : 0);

    this.camera.position.set(camX, Math.max(0.32, camY), camZ);
    this.camera.lookAt(0, lookTargetY, lookTargetZ);

    // Keep the warm Tesla studio halo smoothly behind the Swift from any 360° camera angle!
    if (this.studioAuraSprite) {
      const dx = -camX;
      const dz = lookTargetZ - camZ;
      const len = Math.hypot(dx, dz) || 1;
      this.studioAuraSprite.position.set((dx / len) * 3.6, 1.25, lookTargetZ + (dz / len) * 3.6);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
