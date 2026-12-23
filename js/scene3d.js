// SwiftOS 3D Engine — Tesla Model 3 v12 Studio Stage + Real Suzuki Swift (GLB)
import { state, RIM_OPTIONS } from './state.js';

let THREE = null;
let GLTFLoader = null;
let Reflector = null;

export class SwiftScene3D {
  constructor(container) {
    this.container = container;
    this.ready = false;
    this.disposed = false;

    // Camera orbit angles (radians)
    // Default Parked view: Driver-side (LEFT) Front 3/4 slightly elevated & nicely framed for tablets!
    this.targetAzimuth = 2.32;
    this.targetPolar = 1.18;
    this.targetDist = 7.15;

    this.azimuth = this.targetAzimuth;
    this.polar = this.targetPolar;
    this.dist = this.targetDist;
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
    this.roofMaterial = null;
    this.rimMaterial = null;
    this.seatMaterial = null;
    this.interiorTrimMaterial = null;
    this.glassMaterial = null;
    this.headlightGlassMat = null;
    this.rimMaterials = [];
    this.rimStyleGroups = []; // { ysport, aero, star5, mesh } per wheel
    this.tailLightMaterials = [];
    this.brakeHalos = [];
    this.headlightGroup = null;
    this.frontBeamLight = null;
    this.brakeRoadLight = null;
    this.brakeRoadGlowMesh = null;
    this.studioAuraSprite = null;
    this.laneGroup = null;
    this.laneFadeMaterials = [];
    this.wheels = []; // { node, spinDir }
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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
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

    this.rimMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x1e222b,
      metalness: 0.78,
      roughness: 0.22,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.6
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
    // NEVER suffer depth-buffer Z-fighting (the flickering dark crescent around the car)!
    if (Reflector) {
      const mirrorGeo = new THREE.CircleGeometry(6.8, 48);
      const reflector = new Reflector(mirrorGeo, {
        clipBias: 0.005,
        textureWidth: 256,
        textureHeight: 256,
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

    // Clean minimalist single lane: ONLY two crisp continuous white lines (no dashed overlays!)
    const laneGeo = new THREE.PlaneGeometry(0.055, 52);
    const leftLane = new THREE.Mesh(laneGeo, laneLineMat);
    leftLane.rotation.x = -Math.PI / 2;
    leftLane.position.set(-1.85, 0.016, 2.0);
    leftLane.renderOrder = 4;
    this.laneGroup.add(leftLane);

    const rightLane = new THREE.Mesh(laneGeo, laneLineMat);
    rightLane.rotation.x = -Math.PI / 2;
    rightLane.position.set(1.85, 0.016, 2.0);
    rightLane.renderOrder = 4;
    this.laneGroup.add(rightLane);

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

        // C. REAR TAILLIGHTS CLUSTER ("vc_New_Material_5_d3_0") -> Deep glossy smoked ruby glass (NOT flat sticker!)
        if (meshName.startsWith('vc_') || matName === 'new_material_5_d3') {
          const mat = new THREE.MeshPhysicalMaterial({
            map: obj.material?.map || null,
            color: 0x5c0914,
            emissive: new THREE.Color(0xff1022),
            emissiveIntensity: 0.08,
            roughness: 0.05,
            metalness: 0.14,
            clearcoat: 1.0,
            clearcoatRoughness: 0.03,
            envMapIntensity: 2.2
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

        // D2. A/B PILLARS, WINDOW TRIM & ROOF RAILS ("v_black_d1_0") -> Deep Gloss/Satin Black!
        if (meshName.includes('v_black') || matName === 'black_d1') {
          obj.material = new THREE.MeshPhysicalMaterial({
            color: 0x090b0f,
            metalness: 0.22,
            roughness: 0.20,
            clearcoat: 0.85,
            clearcoatRoughness: 0.10,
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
    // Keep original smooth vertex normals intact BEFORE converting to non-indexed
    // (avoiding computeVertexNormals() after toNonIndexed() eliminates triangle faceting!)
    let srcGeo = mesh.geometry;
    if (!srcGeo.attributes.normal) {
      srcGeo.computeVertexNormals();
    }
    const geo = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();

    mesh.updateWorldMatrix(true, false);
    const matWorld = mesh.matrixWorld;
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(matWorld);

    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const count = pos.count;

    const vWorld = new THREE.Vector3();
    const nWorld = new THREE.Vector3();

    // Clean C-pillar-safe roof split + 3-Panel Tri-Planar UVs (Hood/Roof center + Left/Right side strips)
    // Compatible with BOTH our built-in "⚡ Rayo 95" wrap AND standard Tesla Model 3 Wrap PNG templates!
    const doorRoofY = carBox.min.y + carSize.y * 0.802;
    const rearSpoilerY = carBox.min.y + carSize.y * 0.868;
    const cPillarZ = carBox.min.z + carSize.z * 0.255;

    const bodyPos = [];
    const bodyNorm = [];
    const bodyUv = [];
    const roofPos = [];
    const roofNorm = [];
    const roofUv = [];

    for (let i = 0; i < count; i += 3) {
      let avgY = 0;
      let avgZ = 0;
      let avgNx = 0;
      const vertsWorld = [];

      for (let k = 0; k < 3; k++) {
        const vw = new THREE.Vector3().fromBufferAttribute(pos, i + k).applyMatrix4(matWorld);
        nWorld.fromBufferAttribute(norm, i + k).applyMatrix3(normalMatrix).normalize();
        vertsWorld.push(vw);
        avgY += vw.y;
        avgZ += vw.z;
        avgNx += nWorld.x;
      }

      avgY /= 3;
      avgZ /= 3;
      avgNx /= 3;

      // Compute clean 3-panel UVs (matches Tesla Wrap PNG layout: Left side | Center Hood/Roof | Right side!)
      const triUvs = [];
      for (let k = 0; k < 3; k++) {
        const vw = vertsWorld[k];
        const nx = (vw.x - carBox.min.x) / Math.max(0.01, carSize.x);
        const ny = (vw.y - carBox.min.y) / Math.max(0.01, carSize.y);
        const nz = (vw.z - carBox.min.z) / Math.max(0.01, carSize.z);

        let u, v;
        if (avgNx >= 0.55) {
          // LEFT (Driver) side panel -> Tesla template left strip (u: 0.045..0.21, v: 0.14..0.86)
          const doorH = Math.min(1, Math.max(0, (ny - 0.14) / 0.56));
          u = 0.045 + doorH * 0.165;
          v = 0.14 + nz * 0.72;
        } else if (avgNx <= -0.55) {
          // RIGHT (Passenger) side panel -> Tesla template right strip (u: 0.955..0.79, v: 0.14..0.86)
          const doorH = Math.min(1, Math.max(0, (ny - 0.14) / 0.56));
          u = 0.955 - doorH * 0.165;
          v = 0.14 + nz * 0.72;
        } else {
          // TOP / HOOD / ROOF / BUMPERS -> Tesla template center column (u: 0.34..0.66, v: 0.05..0.95)
          u = 0.34 + (1.0 - nx) * 0.32;
          v = 0.05 + nz * 0.90;
        }
        triUvs.push(u, v);
      }

      // Roof cut: covers full upper door frames cleanly, steps smoothly over C-pillar to spoiler (no dark triangle!)
      const isRoofTri = avgZ > cPillarZ ? (avgY > doorRoofY) : (avgY > rearSpoilerY);
      const targetPos = isRoofTri ? roofPos : bodyPos;
      const targetNorm = isRoofTri ? roofNorm : bodyNorm;
      const targetUv = isRoofTri ? roofUv : bodyUv;

      for (let k = 0; k < 3; k++) {
        targetPos.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
        targetNorm.push(norm.getX(i + k), norm.getY(i + k), norm.getZ(i + k));
        targetUv.push(triUvs[k * 2], triUvs[k * 2 + 1]);
      }
    }

    const bodyVertCount = bodyPos.length / 3;
    const roofVertCount = roofPos.length / 3;

    const mergedPos = new Float32Array(bodyPos.length + roofPos.length);
    mergedPos.set(bodyPos, 0);
    mergedPos.set(roofPos, bodyPos.length);

    const mergedNorm = new Float32Array(bodyNorm.length + roofNorm.length);
    mergedNorm.set(bodyNorm, 0);
    mergedNorm.set(roofNorm, bodyNorm.length);

    const mergedUv = new Float32Array(bodyUv.length + roofUv.length);
    mergedUv.set(bodyUv, 0);
    mergedUv.set(roofUv, bodyUv.length);

    const newGeo = new THREE.BufferGeometry();
    newGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
    newGeo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
    newGeo.setAttribute('uv', new THREE.BufferAttribute(mergedUv, 2));
    newGeo.clearGroups();
    newGeo.addGroup(0, bodyVertCount, 0);
    newGeo.addGroup(bodyVertCount, roofVertCount, 1);

    mesh.geometry = newGeo;
    mesh.material = [this.bodyMaterial, this.roofMaterial];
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

    const headlightMat = new THREE.MeshPhysicalMaterial({
      map: mesh.material?.map || null,
      color: 0xd8e2f0,
      emissive: new THREE.Color(0xe0f0ff),
      emissiveIntensity: 0.42,
      roughness: 0.06,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.9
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

    // Dark recessed inner barrel backing (gives true 3D depth behind the spokes!)
    const backingMat = new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.85, metalness: 0.2 });
    const backing = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.258, 0.16, 28), backingMat);
    backing.rotation.z = Math.PI / 2;
    backing.position.x = 0.015;
    rimGroup.add(backing);

    // Metallic brake rotor disc visible behind spokes
    const rotorMat = new THREE.MeshStandardMaterial({ color: 0x7b8391, metalness: 0.82, roughness: 0.34 });
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.022, 24), rotorMat);
    rotor.rotation.z = Math.PI / 2;
    rotor.position.x = 0.052;
    rimGroup.add(rotor);

    // Sporty crimson brake caliper tucked inside rotor
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xd91f32, metalness: 0.35, roughness: 0.35 });
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.105, 0.068), caliperMat);
    caliper.position.set(0.068, 0.04, -0.115);
    rimGroup.add(caliper);

    // Outer 3D Alloy Rim Lip (Torus around outer edge for realistic metallic catch-light!)
    const outerLip = new THREE.Mesh(new THREE.TorusGeometry(0.256, 0.022, 12, 36), this.rimMaterial);
    outerLip.rotation.y = Math.PI / 2;
    outerLip.position.x = 0.114;
    rimGroup.add(outerLip);

    // Inner recessed lip ring
    const innerLip = new THREE.Mesh(new THREE.TorusGeometry(0.242, 0.014, 10, 32), this.rimMaterial);
    innerLip.rotation.y = Math.PI / 2;
    innerLip.position.x = 0.088;
    rimGroup.add(innerLip);

    // 4 Swappable 3D Rim Spoke Styles (instantly toggled with zero runtime lag!)
    const styleGroups = {
      ysport: new THREE.Group(),
      aero: new THREE.Group(),
      star5: new THREE.Group(),
      mesh: new THREE.Group()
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

    // Style 2: Aero M3 (Tesla Model 3 Aero Turbine Blades!)
    const aeroAccentMat = new THREE.MeshPhysicalMaterial({
      color: 0x10131a,
      metalness: 0.35,
      roughness: 0.28,
      clearcoat: 0.8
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

    Object.values(styleGroups).forEach((g) => rimGroup.add(g));
    this.rimStyleGroups.push(styleGroups);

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

    [-1, 1].forEach((side) => {
      // Intense crisp LED glow centered directly over each headlight lens
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: ledGlowTex,
          color: 0xeef6ff,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false
        })
      );
      halo.position.set(side * xHead, yHead, zHead + 0.02);
      halo.scale.set(0.52, 0.35, 1);
      this.headlightGroup.add(halo);

      // Glowing round LED fog lamp lens seated dead-center inside each fog circle without clipping bezel!
      const fogBulb = new THREE.Mesh(new THREE.SphereGeometry(0.041, 14, 14), fogBulbMat);
      fogBulb.scale.set(1.0, 1.0, 0.36);
      fogBulb.position.set(side * xFog, yFog, zFog + 0.016);
      this.headlightGroup.add(fogBulb);

      const fogHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: fogGlowTex,
          color: 0xeef6ff,
          transparent: true,
          opacity: 0.70,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false
        })
      );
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
    const poolMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 5.2),
      new THREE.MeshBasicMaterial({
        map: poolTex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      })
    );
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

  createWrapTexture(baseColorHex, wrapId, isRoof = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    if (wrapId === 'mcqueen') {
      // Built-in "⚡ Rayo 95" (Cars / Lightning McQueen inspired) crisp 3-panel wrap!
      // Vivid racing red base
      ctx.fillStyle = isRoof ? '#d8131d' : '#dc141f';
      ctx.fillRect(0, 0, 1024, 1024);

      if (!isRoof) {
        // --- 1. HOOD EMBLEM (Center panel, y: 170..380 -> Swift hood!) ---
        ctx.save();
        ctx.translate(512, 275);
        // Upside-down in texture space so it reads RIGHT-SIDE UP standing in front of the Swift!
        ctx.rotate(Math.PI);

        // Dark crimson/gold racing oval badge
        ctx.fillStyle = '#7a0a10';
        ctx.strokeStyle = '#ffd000';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.ellipse(0, 0, 138, 72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Inner golden racing ring
        ctx.strokeStyle = '#ff7b00';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(0, 0, 122, 58, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Bold italic "SWIFT" + "95" emblem
        ctx.fillStyle = '#ffe100';
        ctx.strokeStyle = '#14080a';
        ctx.lineWidth = 7;
        ctx.font = 'italic 900 54px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeText('SWIFT', 0, -10);
        ctx.fillText('SWIFT', 0, -10);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'italic 800 22px system-ui, sans-serif';
        ctx.fillText('RACING · 95', 0, 34);
        ctx.restore();

        // --- 2. REAR TRUNK ACCENT (Center bottom, y: 810..920) ---
        ctx.save();
        ctx.translate(512, 860);
        ctx.fillStyle = '#ffe100';
        ctx.strokeStyle = '#12080a';
        ctx.lineWidth = 6;
        ctx.font = 'italic 900 44px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeText('95', 0, 0);
        ctx.fillText('95', 0, 0);
        ctx.restore();

        // --- 3. LEFT & RIGHT SIDE DOOR PANELS (Lightning Bolt + 95 + Sponsors!) ---
        // Left side strip: x in [46..215], top of door at x=215, bottom at x=46, front at y=140, rear at y=880
        // Right side strip: x in [809..978], top of door at x=809, bottom at x=978, front at y=140, rear at y=880
        const drawSidePanel = (isLeft) => {
          ctx.save();
          // Transform into a clean car-side box:
          // local X: 0 (rear) -> 700 (front), local Y: 0 (top of door) -> 168 (bottom skirt)
          if (isLeft) {
            ctx.translate(215, 860);
            ctx.rotate(-Math.PI / 2);
            ctx.scale(1, -1); // maps (X,Y) -> (215 - Y, 860 - X) inside [47..215, 160..860]!
          } else {
            ctx.translate(809, 860);
            ctx.rotate(-Math.PI / 2); // maps (X,Y) -> (809 + Y, 860 - X) inside [809..977, 160..860]!
          }

          // Subtle orange halftone dot glow at rear behind lightning bolt
          ctx.fillStyle = 'rgba(255, 196, 0, 0.45)';
          for (let px = 40; px < 390; px += 18) {
            for (let py = 20; py < 155; py += 18) {
              ctx.beginPath();
              ctx.arc(px, py, 4.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // Iconic Sharp Racing Lightning Bolt shooting forward!
          const boltGrad = ctx.createLinearGradient(60, 0, 560, 0);
          boltGrad.addColorStop(0.0, '#ff5900');
          boltGrad.addColorStop(0.45, '#ffbe0b');
          boltGrad.addColorStop(1.0, '#fff200');
          ctx.fillStyle = boltGrad;
          ctx.strokeStyle = '#120b0e';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(565, 62);   // sharp front tip pointing toward front fender
          ctx.lineTo(355, 18);   // upper peak
          ctx.lineTo(382, 58);   // upper notch
          ctx.lineTo(150, 26);   // rear upper wing
          ctx.lineTo(50, 146);   // rear bottom corner
          ctx.lineTo(290, 144);  // mid bottom
          ctx.lineTo(265, 102);  // lower notch
          ctx.lineTo(440, 128);  // front lower wing
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Giant Racing "95" with crisp black + white outline & fire gradient!
          ctx.save();
          // Ensure "95" reads cleanly left-to-right on BOTH doors when viewed from outside!
          ctx.translate(245, 92);
          if (isLeft) {
            ctx.scale(-1, 1);
          }
          const numGrad = ctx.createLinearGradient(0, -55, 0, 50);
          numGrad.addColorStop(0.0, '#fff700');
          numGrad.addColorStop(0.55, '#ff8800');
          numGrad.addColorStop(1.0, '#e0111f');

          ctx.font = 'italic 900 112px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round';

          ctx.strokeStyle = '#0e0a0c';
          ctx.lineWidth = 18;
          ctx.strokeText('95', 0, 0);

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 9;
          ctx.strokeText('95', 0, 0);

          ctx.fillStyle = numGrad;
          ctx.fillText('95', 0, 0);
          ctx.restore();

          // Classic Front Fender Mini-Sponsor Decals Stack!
          const decals = [
            { x: 560, y: 24, w: 48, h: 18, bg: '#ffd000', txt: 'CUP' },
            { x: 560, y: 46, w: 48, h: 18, bg: '#1d4ed8', txt: 'K12B' },
            { x: 560, y: 68, w: 48, h: 18, bg: '#16a34a', txt: 'GT' },
            { x: 560, y: 90, w: 48, h: 18, bg: '#ffffff', txt: '95' },
            { x: 614, y: 34, w: 44, h: 18, bg: '#f97316', txt: 'PRO' },
            { x: 614, y: 56, w: 44, h: 18, bg: '#111827', txt: 'JDM' }
          ];
          decals.forEach((d) => {
            ctx.fillStyle = d.bg;
            ctx.strokeStyle = '#111';
            ctx.lineWidth = 2;
            ctx.fillRect(d.x, d.y, d.w, d.h);
            ctx.strokeRect(d.x, d.y, d.w, d.h);
            ctx.fillStyle = d.bg === '#ffffff' || d.bg === '#ffd000' ? '#111' : '#fff';
            ctx.font = 'bold 11px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(d.txt, d.x + d.w / 2, d.y + d.h / 2);
          });

          ctx.restore();
        };

        drawSidePanel(true);
        drawSidePanel(false);
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    }

    ctx.fillStyle = (isRoof && wrapId === 'contrast_roof') ? '#0c0f15' : baseColorHex;
    ctx.fillRect(0, 0, 1024, 1024);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  loadCustomWrapPNG(dataUrl, fallbackBgColor) {
    if (!dataUrl || !THREE) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 1024;
      const ctx = canvas.getContext('2d');

      // Sample dominant non-transparent color from the PNG so any gaps between Tesla panels blend seamlessly!
      const probe = document.createElement('canvas');
      probe.width = 64;
      probe.height = 64;
      const pctx = probe.getContext('2d');
      pctx.drawImage(img, 0, 0, 64, 64);
      const data = pctx.getImageData(0, 0, 64, 64).data;
      let rSum = 0, gSum = 0, bSum = 0, count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 200) {
          rSum += data[i];
          gSum += data[i + 1];
          bSum += data[i + 2];
          count++;
        }
      }
      const bgFill = count > 20
        ? `rgb(${Math.round(rSum / count)}, ${Math.round(gSum / count)}, ${Math.round(bSum / count)})`
        : fallbackBgColor;

      ctx.fillStyle = bgFill;
      ctx.fillRect(0, 0, 1024, 1024);
      ctx.drawImage(img, 0, 0, 1024, 1024);

      if (this.bodyWrapTexture) this.bodyWrapTexture.dispose();
      if (this.roofWrapTexture) this.roofWrapTexture.dispose();

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;

      this.bodyWrapTexture = tex;
      this.bodyMaterial.map = tex;
      this.bodyMaterial.color.set('#ffffff');
      this.bodyMaterial.needsUpdate = true;

      // Paint roof solid dominant color cleanly (Tesla wrap PNGs leave roof transparent for glass!)
      this.roofMaterial.map = null;
      this.roofMaterial.color.set(bgFill);
      this.roofMaterial.needsUpdate = true;

      if (this.studioAuraSprite) {
        const ac = new THREE.Color(bgFill).lerp(new THREE.Color('#e6ebf5'), 0.25);
        this.studioAuraSprite.material.color.copy(ac);
      }
    };
    img.src = dataUrl;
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

    if (wrap === 'custom_png' && state.toybox.customWrapDataUrl) {
      this.loadCustomWrapPNG(state.toybox.customWrapDataUrl, color);
    } else if (wrap === 'mcqueen') {
      this.bodyWrapTexture = this.createWrapTexture(color, 'mcqueen', false);
      this.roofWrapTexture = this.createWrapTexture(color, 'mcqueen', true);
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

    // Active 3D Rim Style (Y-Sport / Aero M3 / 5-Star / Rally Mesh)
    const activeStyle = state.toybox.rimStyleId || 'ysport';
    for (const grp of this.rimStyleGroups) {
      Object.entries(grp).forEach(([key, node]) => {
        node.visible = key === activeStyle;
      });
    }

    // Interior Theme: Tesla White vs Full Black
    const isWhiteInterior = (state.toybox.interiorId || 'white') === 'white';
    if (this.seatMaterial) {
      this.seatMaterial.color.set(isWhiteInterior ? '#eceff6' : '#14171e');
      this.seatMaterial.roughness = isWhiteInterior ? 0.55 : 0.64;
      this.seatMaterial.needsUpdate = true;
    }

    // Glass Tint: Polarizado / Cristal / Rojo Tesla!
    const glassId = state.toybox.glassId || 'tinted';
    if (this.glassMaterial) {
      if (glassId === 'red') {
        this.glassMaterial.color.set('#7a121d');
        this.glassMaterial.opacity = 0.72;
      } else if (glassId === 'clear') {
        this.glassMaterial.color.set('#1f2836');
        this.glassMaterial.opacity = 0.36;
      } else {
        this.glassMaterial.color.set('#0a0f18');
        this.glassMaterial.opacity = 0.78;
      }
      this.glassMaterial.needsUpdate = true;
    }

    // Modern LED Headlights visibility + crisp intense headlight lens emissive
    const ledsOn = state.toybox.headlightsOn !== false;
    if (this.headlightGroup) {
      this.headlightGroup.visible = ledsOn;
    }
    if (this.headlightGlassMat) {
      this.headlightGlassMat.emissiveIntensity = ledsOn ? 0.42 : 0.03;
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
      this.targetPolar = 0.94;
      this.targetDist = 11.2 * dScale;
    } else {
      this.targetAzimuth = 2.32;
      this.targetPolar = 1.18;
      this.targetDist = (state.ui.panelCollapsed ? 6.8 : 7.15) * dScale;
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
      this.targetPolar = Math.max(0.65, Math.min(1.48, this.targetPolar + this.velPolar));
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

    // 2. Spin the 4 real Suzuki Swift 3D wheels smoothly with speed
    if (speedMs > 0.1) {
      const moveZ = speedMs * dt;
      const dTheta = moveZ / 0.31;
      for (const w of this.wheels) {
        w.node.rotation.x += dTheta * w.spinDir;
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

    // 4. Animated Chameleon / Iridescent paint shimmer
    if (
      state.toybox.finish === 'chameleon' &&
      this.bodyMaterial &&
      (state.toybox.wrap === 'none' || state.toybox.wrap === 'contrast_roof')
    ) {
      this.chameleonPhase += dt * 0.35;
      const hue = (0.58 + Math.sin(this.chameleonPhase) * 0.18 + 1) % 1;
      this.bodyMaterial.color.setHSL(hue, 0.72, 0.44);
      if (state.toybox.wrap !== 'contrast_roof') {
        this.roofMaterial.color.setHSL(hue, 0.72, 0.44);
      }
    }

    // 5. Smoothly slide the Swift horizontally (panel open/closed) AND vertically (clear of Trips card!)
    const targetShiftX = state.ui.panelCollapsed ? 0.0 : isDriving ? 0.135 : 0.16;
    const tripsVisible = state.trips.showCard !== false;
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

    // 6. Camera Choreography: Driver-side Front 3/4 when STOPPED ↔ Straight Centered High Chase when DRIVING
    if (isDriving) {
      const dScale = this.getTabletDistScale();
      const chaseAzimuth = 0.0;
      const chasePolar = 0.94;
      const chaseDist = (11.2 + Math.min(0.6, speedMs * 0.015)) * dScale;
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
        this.targetPolar = Math.max(0.62, Math.min(1.48, this.targetPolar + this.velPolar));
        this.velAzimuth *= 0.92;
        this.velPolar *= 0.92;
      }
      this.azimuth += (this.targetAzimuth - this.azimuth) * Math.min(1, dt * 10);
      this.polar += (this.targetPolar - this.polar) * Math.min(1, dt * 10);
      this.dist += (this.targetDist - this.dist) * Math.min(1, dt * 10);
    }

    const lookTargetZ = isDriving ? 1.55 : 0.0;
    const lookTargetY = isDriving ? 0.55 : 0.68;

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
