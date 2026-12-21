import * as THREE from 'three';

export function createWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
      uSunColor: { value: new THREE.Color(0xfff4d6) },
      uSkyColor: { value: new THREE.Color(0x8ec5ff) },
      uDeepColor: { value: new THREE.Color(0x114c84) },
      uShallowColor: { value: new THREE.Color(0x2890c4) },
      uFogColor: { value: new THREE.Color(0xbce0ff) },
      uFogDensity: { value: 0.009 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vFogDepth;

      void main() {
        vec3 pos = position;
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        // Gentle animated wave ripples on top surface
        float isTop = step(0.5, normal.y);
        float w1 = sin(worldPos.x * 1.15 + uTime * 2.1) * cos(worldPos.z * 0.9 + uTime * 1.7);
        float w2 = sin((worldPos.x + worldPos.z) * 1.9 - uTime * 2.8);
        worldPos.y += (w1 * 0.045 + w2 * 0.02) * isTop;

        vec3 n = normal;
        if (isTop > 0.5) {
          float dx = cos(worldPos.x * 1.15 + uTime * 2.1) * 0.08 + cos((worldPos.x + worldPos.z) * 1.9 - uTime * 2.8) * 0.05;
          float dz = -sin(worldPos.z * 0.9 + uTime * 1.7) * 0.07 + cos((worldPos.x + worldPos.z) * 1.9 - uTime * 2.8) * 0.05;
          n = normalize(vec3(-dx, 1.0, -dz));
        }

        vNormal = n;
        vWorldPos = worldPos.xyz;
        vec4 mvPosition = viewMatrix * worldPos;
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vFogDepth;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Fresnel reflection factor
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        fresnel = clamp(fresnel * 0.85 + 0.12, 0.0, 0.92);

        // Subtle shimmer caustics pattern
        float c1 = sin(vWorldPos.x * 3.1 + uTime * 1.9) * sin(vWorldPos.z * 2.7 - uTime * 1.5);
        vec3 waterCol = mix(uDeepColor, uShallowColor, 0.45 + c1 * 0.18);
        vec3 col = mix(waterCol, uSkyColor, fresnel * 0.65);

        // Sun specular glint
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 72.0);
        col += uSunColor * spec * 1.15;

        // Atmospheric exponential fog
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        float alpha = mix(0.68, 0.88, fresnel);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}
