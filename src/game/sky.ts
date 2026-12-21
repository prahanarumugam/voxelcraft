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
  public readonly fillLight: THREE.DirectionalLight;
  private readonly skyMaterial: THREE.ShaderMaterial;
  private readonly fog: THREE.FogExp2;

  public timeOfDay = 0.14; // golden-bright morning angle with lush backlit haze & long shadows!
  public dayCount = 1;
  public daySpeed = 0.0018;

  public readonly state: SkyLightingState = {
    sunDirection: new THREE.Vector3(0.6, 0.5, 0.3).normalize(),
    skyTopColor: new THREE.Color(0x5d8ec2),
    horizonColor: new THREE.Color(0xdbe8f5),
    sunColor: new THREE.Color(0xfff4de),
    dayFactor: 1,
    sunsetFactor: 0,
  };

  constructor(scene: THREE.Scene, fog: THREE.FogExp2) {
    this.fog = fog;

    // Cinematic Sky Dome with Soft Volumetric FBM Clouds & Backlit Atmospheric Scattering
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x5686bd) },
        uHorizonColor: { value: new THREE.Color(0xdce7f2) },
        uSunDir: { value: new THREE.Vector3(0.5, 0.45, 0.3).normalize() },
        uSunColor: { value: new THREE.Color(0xfff5e0) },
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

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 5; i++) {
            v += a * noise(p);
            p = rot * p * 2.05;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);

          // Rayleigh-inspired vertical sky gradient
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.58));

          // Sun atmospheric Mie scattering & glowing disc
          vec3 sDir = normalize(uSunDir);
          float sunDot = max(dot(dir, sDir), 0.0);
          float mieHalo = pow(sunDot, 4.5) * (0.42 + uSunsetFactor * 0.45);
          float sunGlow = pow(sunDot, 28.0) * (0.65 + uSunsetFactor * 0.5);
          float sunDisc = smoothstep(0.9968, 0.9987, sunDot);
          col += uSunColor * (mieHalo * 0.45 + sunGlow * 0.72);
          col = mix(col, vec3(1.2, 1.12, 0.98), sunDisc);

          // Soft volumetric FBM clouds with silver-lining rim light
          if (dir.y > 0.02) {
            vec2 cloudUv = dir.xz / (dir.y + 0.16) * 1.45;
            cloudUv += vec2(uTime * 0.018, uTime * 0.007);
            float c1 = fbm(cloudUv);
            float c2 = fbm(cloudUv * 2.2 - vec2(uTime * 0.012, 0.0));
            float density = smoothstep(0.43, 0.78, c1 * 0.78 + c2 * 0.25);

            // Fade clouds smoothly near horizon
            float horizonFade = smoothstep(0.02, 0.22, dir.y);
            density *= horizonFade;

            // Sunlit silver lining vs cool cloud belly
            float lightBias = fbm(cloudUv + sDir.xz * 0.08);
            float selfShadow = clamp(1.0 - (lightBias - c1) * 2.4, 0.35, 1.0);
            vec3 cloudDark = mix(vec3(0.56, 0.64, 0.76), vec3(0.11, 0.15, 0.24), uNightFactor);
            vec3 cloudLit = mix(vec3(1.02, 1.02, 1.04), vec3(1.15, 0.78, 0.56), uSunsetFactor);
            cloudLit = mix(cloudLit, vec3(0.28, 0.36, 0.52), uNightFactor);
            vec3 cloudCol = mix(cloudDark, cloudLit, selfShadow);
            cloudCol += uSunColor * pow(sunDot, 5.0) * 0.35 * (1.0 - density * 0.4);

            col = mix(col, cloudCol, density * (0.76 - uNightFactor * 0.25));
          }

          // Moon disc opposite sun
          vec3 moonDir = -sDir;
          float moonDot = max(dot(dir, moonDir), 0.0);
          float moonDisc = smoothstep(0.9974, 0.9988, moonDot) * uNightFactor;
          float moonGlow = pow(moonDot, 16.0) * 0.22 * uNightFactor;
          col += vec3(0.62, 0.76, 1.0) * moonGlow;
          col = mix(col, vec3(0.92, 0.96, 1.0), moonDisc);

          // Twinkling stars at night
          if (uNightFactor > 0.08 && dir.y > 0.06) {
            vec2 starUv = floor(dir.xz / (dir.y + 0.3) * 165.0);
            float s = hash(starUv);
            if (s > 0.9965) {
              float twinkle = 0.55 + 0.45 * sin(uTime * 2.4 + s * 600.0);
              col += vec3(0.92, 0.96, 1.0) * uNightFactor * twinkle * smoothstep(0.06, 0.32, dir.y);
            }
          }

          // Dreamy backlit horizon haze
          float band = exp(-abs(dir.y) * 5.8);
          vec3 hazeCol = mix(uHorizonColor, vec3(1.0, 0.52, 0.24), uSunsetFactor * 0.65);
          col = mix(col, hazeCol, band * (0.38 + uSunsetFactor * 0.42));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(290, 32, 20), this.skyMaterial);
    scene.add(this.skyMesh);

    // Rich cool-sky / earthy-ground hemisphere bounce
    this.hemiLight = new THREE.HemisphereLight(0xc2dcf4, 0x3b4436, 0.88);
    scene.add(this.hemiLight);

    // Main directional sun/moon light with crisp soft shadows
    this.sunLight = new THREE.DirectionalLight(0xfff5e0, 2.05);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 210;
    const d = 70;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.035;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Subtle cool sky fill light opposite sun for cinematic forest depth
    this.fillLight = new THREE.DirectionalLight(0x7aa4d6, 0.42);
    scene.add(this.fillLight);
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
    const sunZ = 0.34;
    const sunDir = this.state.sunDirection.set(sunX, sunY, sunZ).normalize();

    const dayFactor = THREE.MathUtils.clamp((sunY + 0.14) / 0.52, 0, 1);
    const nightFactor = 1 - dayFactor;
    const sunsetFactor = Math.exp(-Math.pow((sunY - 0.08) * 4.5, 2));

    this.state.dayFactor = dayFactor;
    this.state.sunsetFactor = sunsetFactor;

    // Bright misty silver-blue daylight (matches reference screenshot!)
    const dayTop = new THREE.Color(0x5283bd);
    const dayHorizon = new THREE.Color(0xdde8f2);
    const sunsetTop = new THREE.Color(0x4a4270);
    const sunsetHorizon = new THREE.Color(0xff9c5c);
    const nightTop = new THREE.Color(0x060b18);
    const nightHorizon = new THREE.Color(0x18253d);

    this.state.skyTopColor.copy(nightTop).lerp(dayTop, dayFactor).lerp(sunsetTop, sunsetFactor * 0.52);
    this.state.horizonColor.copy(nightHorizon).lerp(dayHorizon, dayFactor).lerp(sunsetHorizon, sunsetFactor * 0.72);
    this.state.sunColor.setHex(0xfff5e0).lerp(new THREE.Color(0xff9448), sunsetFactor * 0.8);

    this.skyMaterial.uniforms.uTopColor.value.copy(this.state.skyTopColor);
    this.skyMaterial.uniforms.uHorizonColor.value.copy(this.state.horizonColor);
    this.skyMaterial.uniforms.uSunDir.value.copy(sunDir);
    this.skyMaterial.uniforms.uSunColor.value.copy(this.state.sunColor);
    this.skyMaterial.uniforms.uSunsetFactor.value = sunsetFactor;
    this.skyMaterial.uniforms.uNightFactor.value = nightFactor;
    this.skyMaterial.uniforms.uTime.value = elapsed;

    this.skyMesh.position.copy(playerPos);

    const lightDir = sunY >= -0.05 ? sunDir : sunDir.clone().negate();
    this.sunLight.position.set(
      playerPos.x + lightDir.x * 84,
      playerPos.y + Math.max(20, lightDir.y * 84),
      playerPos.z + lightDir.z * 84
    );
    this.sunLight.target.position.copy(playerPos);
    this.sunLight.target.updateMatrixWorld();

    this.fillLight.position.set(
      playerPos.x - lightDir.x * 55,
      playerPos.y + 32,
      playerPos.z - lightDir.z * 55
    );
    this.fillLight.intensity = 0.25 + dayFactor * 0.28;

    if (sunY >= -0.05) {
      this.sunLight.color.copy(this.state.sunColor);
      this.sunLight.intensity = 0.35 + dayFactor * 1.75;
    } else {
      this.sunLight.color.setHex(0x82a8ea);
      this.sunLight.intensity = 0.42;
    }

    this.hemiLight.color.copy(this.state.horizonColor);
    this.hemiLight.groundColor.setHex(0x363e32).lerp(new THREE.Color(0x141822), nightFactor * 0.72);
    this.hemiLight.intensity = 0.42 + dayFactor * 0.5;

    this.fog.color.copy(this.state.horizonColor);
  }
}
