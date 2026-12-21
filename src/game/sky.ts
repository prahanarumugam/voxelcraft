import * as THREE from 'three';

export interface SkyLightingState {
  sunDirection: THREE.Vector3;
  skyTopColor: THREE.Color;
  horizonColor: THREE.Color;
  sunColor: THREE.Color;
  dayFactor: number; // 0 = midnight, 1 = bright noon
  sunsetFactor: number; // peaks at dawn/dusk
}

export class SkySystem {
  public readonly skyMesh: THREE.Mesh;
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly cloudGroup: THREE.Group;
  private readonly skyMaterial: THREE.ShaderMaterial;
  private readonly cloudMaterial: THREE.MeshLambertMaterial;
  private readonly cloudMeshes: Array<{ mesh: THREE.Mesh; offsetX: number; offsetZ: number; speed: number }> = [];
  private readonly fog: THREE.FogExp2;

  public timeOfDay = 0.24; // 0=sunrise, 0.25=noon, 0.5=sunset, 0.75=midnight
  public dayCount = 1;
  public daySpeed = 0.0022; // ~7.5 min per full day

  public readonly state: SkyLightingState = {
    sunDirection: new THREE.Vector3(0, 1, 0),
    skyTopColor: new THREE.Color(0x2d7bd6),
    horizonColor: new THREE.Color(0xbce0ff),
    sunColor: new THREE.Color(0xfff4d6),
    dayFactor: 1,
    sunsetFactor: 0,
  };

  constructor(scene: THREE.Scene, fog: THREE.FogExp2) {
    this.fog = fog;

    // Sky Dome Shader
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x2a76d2) },
        uHorizonColor: { value: new THREE.Color(0xbce0ff) },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunColor: { value: new THREE.Color(0xfff3cc) },
        uSunsetFactor: { value: 0 },
        uNightFactor: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uSunsetFactor;
        uniform float uNightFactor;
        uniform float uTime;
        varying vec3 vWorldDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.55));

          // Sun disc & glow
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float sunGlow = pow(sunDot, 12.0) * (0.35 + uSunsetFactor * 0.45);
          float sunDisc = smoothstep(0.9965, 0.9985, sunDot);
          col += uSunColor * sunGlow;
          col = mix(col, vec3(1.0, 0.98, 0.88), sunDisc);

          // Moon disc opposite sun
          vec3 moonDir = -normalize(uSunDir);
          float moonDot = max(dot(dir, moonDir), 0.0);
          float moonDisc = smoothstep(0.9972, 0.9988, moonDot) * uNightFactor;
          float moonGlow = pow(moonDot, 18.0) * 0.18 * uNightFactor;
          col += vec3(0.65, 0.78, 1.0) * moonGlow;
          col = mix(col, vec3(0.9, 0.95, 1.0), moonDisc);

          // Stars at night
          if (uNightFactor > 0.05 && dir.y > 0.05) {
            vec2 starUv = floor(dir.xz / (dir.y + 0.3) * 140.0);
            float s = hash(starUv);
            if (s > 0.996) {
              float twinkle = 0.6 + 0.4 * sin(uTime * 2.5 + s * 600.0);
              col += vec3(0.9, 0.95, 1.0) * uNightFactor * twinkle * smoothstep(0.05, 0.35, dir.y);
            }
          }

          // Warm horizon band at sunset/sunrise
          float band = exp(-abs(dir.y) * 5.0) * uSunsetFactor;
          col = mix(col, vec3(1.0, 0.48, 0.2), band * 0.55);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(280, 24, 16), this.skyMaterial);
    scene.add(this.skyMesh);

    // Hemisphere ambient bounce
    this.hemiLight = new THREE.HemisphereLight(0xbde0ff, 0x5c6852, 0.72);
    scene.add(this.hemiLight);

    // Main directional sun/moon light with soft shadows
    this.sunLight = new THREE.DirectionalLight(0xfff5de, 1.6);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 200;
    const d = 64;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.shadow.normalBias = 0.04;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Drifting blocky clouds
    this.cloudGroup = new THREE.Group();
    this.cloudMaterial = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
    });

    const cloudGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(cloudGeo, this.cloudMaterial);
      const w = 14 + Math.random() * 28;
      const depth = 10 + Math.random() * 22;
      const h = 2.4 + Math.random() * 2.2;
      m.scale.set(w, h, depth);
      const ox = (Math.random() - 0.5) * 320;
      const oz = (Math.random() - 0.5) * 320;
      m.position.set(ox, 78 + Math.random() * 14, oz);
      this.cloudGroup.add(m);
      this.cloudMeshes.push({ mesh: m, offsetX: ox, offsetZ: oz, speed: 1.5 + Math.random() * 2.2 });
    }
    scene.add(this.cloudGroup);
  }

  public setShadowQuality(enabled: boolean, size: number): void {
    this.sunLight.castShadow = enabled;
    if (enabled && this.sunLight.shadow.mapSize.x !== size) {
      this.sunLight.shadow.mapSize.set(size, size);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  public update(dt: number, elapsed: number, playerPos: THREE.Vector3, advanceTime = true): void {
    if (advanceTime) {
      this.timeOfDay += dt * this.daySpeed;
      if (this.timeOfDay >= 1) {
        this.timeOfDay -= 1;
        this.dayCount++;
      }
    }

    const angle = this.timeOfDay * Math.PI * 2;
    const sunX = Math.cos(angle);
    const sunY = Math.sin(angle);
    const sunZ = 0.28;
    const sunDir = this.state.sunDirection.set(sunX, sunY, sunZ).normalize();

    const dayFactor = THREE.MathUtils.clamp((sunY + 0.12) / 0.55, 0, 1);
    const nightFactor = 1 - dayFactor;
    const sunsetFactor = Math.exp(-Math.pow((sunY - 0.05) * 5.2, 2));

    this.state.dayFactor = dayFactor;
    this.state.sunsetFactor = sunsetFactor;

    // Sky palette blending
    const dayTop = new THREE.Color(0x2876d4);
    const dayHorizon = new THREE.Color(0xbce0ff);
    const sunsetTop = new THREE.Color(0x45437d);
    const sunsetHorizon = new THREE.Color(0xff8e52);
    const nightTop = new THREE.Color(0x060b18);
    const nightHorizon = new THREE.Color(0x162238);

    this.state.skyTopColor.copy(nightTop).lerp(dayTop, dayFactor).lerp(sunsetTop, sunsetFactor * 0.55);
    this.state.horizonColor.copy(nightHorizon).lerp(dayHorizon, dayFactor).lerp(sunsetHorizon, sunsetFactor * 0.8);
    this.state.sunColor.setHex(0xfff5d6).lerp(new THREE.Color(0xff8a3d), sunsetFactor * 0.85);

    this.skyMaterial.uniforms.uTopColor.value.copy(this.state.skyTopColor);
    this.skyMaterial.uniforms.uHorizonColor.value.copy(this.state.horizonColor);
    this.skyMaterial.uniforms.uSunDir.value.copy(sunDir);
    this.skyMaterial.uniforms.uSunColor.value.copy(this.state.sunColor);
    this.skyMaterial.uniforms.uSunsetFactor.value = sunsetFactor;
    this.skyMaterial.uniforms.uNightFactor.value = nightFactor;
    this.skyMaterial.uniforms.uTime.value = elapsed;

    // Follow player
    this.skyMesh.position.copy(playerPos);

    // Directional light follows player so shadows stay crisp near camera
    const lightDir = sunY >= -0.05 ? sunDir : sunDir.clone().negate();
    this.sunLight.position.set(
      playerPos.x + lightDir.x * 80,
      playerPos.y + Math.max(18, lightDir.y * 80),
      playerPos.z + lightDir.z * 80
    );
    this.sunLight.target.position.copy(playerPos);
    this.sunLight.target.updateMatrixWorld();

    if (sunY >= -0.05) {
      this.sunLight.color.copy(this.state.sunColor);
      this.sunLight.intensity = 0.25 + dayFactor * 1.45;
    } else {
      this.sunLight.color.setHex(0x7ca2e6);
      this.sunLight.intensity = 0.34;
    }

    this.hemiLight.color.copy(this.state.horizonColor);
    this.hemiLight.groundColor.setHex(0x3a4236).lerp(new THREE.Color(0x161a24), nightFactor * 0.7);
    this.hemiLight.intensity = 0.36 + dayFactor * 0.45;

    // Cloud tint & drift
    this.cloudMaterial.color.setHex(0xffffff).lerp(new THREE.Color(0xffb48a), sunsetFactor * 0.75).lerp(new THREE.Color(0x33415c), nightFactor * 0.8);
    this.cloudMaterial.opacity = 0.45 + dayFactor * 0.35;
    for (const c of this.cloudMeshes) {
      let cx = ((c.offsetX + elapsed * c.speed) % 320 + 480) % 320 - 160;
      c.mesh.position.x = playerPos.x + cx;
      c.mesh.position.z = playerPos.z + c.offsetZ;
    }

    // Fog matches horizon seamlessly
    this.fog.color.copy(this.state.horizonColor);
  }
}
