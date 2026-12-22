import * as THREE from 'three';

export function createWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.5, 0.55, 0.3).normalize() },
      uSunColor: { value: new THREE.Color(0xfff4de) },
      uSkyTopColor: { value: new THREE.Color(0x5283bd) },
      uSkyColor: { value: new THREE.Color(0xdde8f2) },
      uDeepColor: { value: new THREE.Color(0x0b1f28) },
      uShallowColor: { value: new THREE.Color(0x28565d) },
      uFogColor: { value: new THREE.Color(0xdde8f2) },
      uFogDensity: { value: 0.0085 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vFogDepth;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float isTop = step(0.5, normal.y);

        // Multi-layered gentle surface swell
        float w1 = sin(worldPos.x * 0.95 + uTime * 1.4) * cos(worldPos.z * 0.78 + uTime * 1.15);
        float w2 = sin((worldPos.x * 1.6 - worldPos.z * 1.3) + uTime * 2.1);
        worldPos.y += (w1 * 0.036 + w2 * 0.015) * isTop;

        vNormal = normal;
        vWorldPos = worldPos.xyz;
        vec4 mvPosition = viewMatrix * worldPos;
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyTopColor;
      uniform vec3 uSkyColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vFogDepth;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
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
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = rot * p * 2.04;
          a *= 0.5;
        }
        return v;
      }

      // Compute high-frequency procedural ripple normal in fragment shader
      vec3 rippleNormal(vec2 p, float t) {
        float e = 0.08;
        float h0 = fbm(p * 0.72 + vec2(t * 0.14, t * 0.09)) * 0.6
                 + fbm(p * 1.85 - vec2(t * 0.22, -t * 0.16)) * 0.4;
        float hx = fbm((p + vec2(e, 0.0)) * 0.72 + vec2(t * 0.14, t * 0.09)) * 0.6
                 + fbm((p + vec2(e, 0.0)) * 1.85 - vec2(t * 0.22, -t * 0.16)) * 0.4;
        float hz = fbm((p + vec2(0.0, e)) * 0.72 + vec2(t * 0.14, t * 0.09)) * 0.6
                 + fbm((p + vec2(0.0, e)) * 1.85 - vec2(t * 0.22, -t * 0.16)) * 0.4;
        return normalize(vec3((h0 - hx) * 1.35, 1.0, (h0 - hz) * 1.35));
      }

      void main() {
        vec3 N = vNormal.y > 0.5 ? rippleNormal(vWorldPos.xz, uTime) : normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Dramatic Schlick Fresnel for mirror-like grazing reflections
        float NoV = max(dot(N, V), 0.0);
        float fresnel = 0.08 + 0.92 * pow(1.0 - NoV, 3.6);

        // Analytic reflected sky + drifting volumetric clouds (matches SkySystem!)
        vec3 R = reflect(-V, N);
        float rh = clamp(R.y, 0.0, 1.0);
        vec3 reflCol = mix(uSkyColor, uSkyTopColor, pow(rh, 0.55));
        if (R.y > 0.01) {
          vec2 cUv = R.xz / (R.y + 0.18) * 1.4 + vec2(uTime * 0.018, uTime * 0.007);
          float c = smoothstep(0.42, 0.76, fbm(cUv));
          reflCol = mix(reflCol, vec3(0.98, 0.99, 1.0), c * 0.78 * smoothstep(0.01, 0.2, R.y));
        }
        // Subtle dark tree canopy silhouette band near reflected horizon
        float canopyBand = smoothstep(0.0, 0.14, R.y) * (1.0 - smoothstep(0.14, 0.32, R.y));
        float treeNoise = noise(vec2(R.x * 9.0 + R.z * 7.0, 1.5));
        reflCol = mix(reflCol, vec3(0.09, 0.14, 0.11), canopyBand * smoothstep(0.32, 0.65, treeNoise) * 0.62);

        // Subtle underwater caustic shimmer
        float c1 = fbm(vWorldPos.xz * 1.7 + vec2(uTime * 0.25, -uTime * 0.18));
        vec3 bodyCol = mix(uDeepColor, uShallowColor, 0.35 + c1 * 0.38);

        // Blend deep glossy river body with crisp mirror sky/cloud reflection
        vec3 col = mix(bodyCol, reflCol, clamp(fresnel * 0.94, 0.1, 0.92));

        // Dual sun specular glints (sharp sparkle + soft golden trail)
        vec3 H = normalize(L + V);
        float specTight = pow(max(dot(N, H), 0.0), 180.0);
        float specSoft = pow(max(dot(N, H), 0.0), 22.0);
        col += uSunColor * (specTight * 1.85 + specSoft * 0.28);

        // Atmospheric distance fog
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        // Clear when looking straight down, glossy/opaque at shallow river angles; keep side walls subtle
        float sideFade = vNormal.y > 0.5 ? 1.0 : 0.42;
        float alpha = mix(0.46, 0.88, fresnel) * sideFade;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}
