import * as THREE from 'three';

export const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSunScreenPos: { value: new THREE.Vector2(0.5, 0.7) },
    uSunVisibility: { value: 0.0 },
    uSunColor: { value: new THREE.Color(1.0, 0.88, 0.65) },
    uSaturation: { value: 1.14 },
    uContrast: { value: 1.07 },
    uVignetteStrength: { value: 0.28 },
    uExposureBoost: { value: 1.04 },
    uUnderwater: { value: 0.0 },
    uTime: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uSunScreenPos;
    uniform float uSunVisibility;
    uniform vec3 uSunColor;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignetteStrength;
    uniform float uExposureBoost;
    uniform float uUnderwater;
    uniform float uTime;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      // Subtle underwater refraction wave distortion when submerged
      if (uUnderwater > 0.01) {
        uv.x += sin(uv.y * 18.0 + uTime * 2.6) * 0.0045 * uUnderwater;
        uv.y += cos(uv.x * 16.0 + uTime * 2.1) * 0.0035 * uUnderwater;
      }
      vec3 col = texture2D(tDiffuse, clamp(uv, 0.0, 1.0)).rgb * uExposureBoost;

      // Subtle screen-space radial god-ray / warm atmospheric glare when looking toward sun
      if (uSunVisibility > 0.01) {
        vec2 toSun = vUv - uSunScreenPos;
        float dist = length(toSun);
        float halo = exp(-dist * 3.1) * 0.22 * uSunVisibility;
        // Soft directional shaft streaks
        float rays = 0.0;
        vec2 stepUv = toSun * (0.45 / 12.0);
        vec2 samp = vUv;
        float decay = 1.0;
        for (int i = 0; i < 12; i++) {
          samp -= stepUv;
          vec3 s = texture2D(tDiffuse, clamp(samp, 0.0, 1.0)).rgb;
          float lum = dot(s, vec3(0.299, 0.587, 0.114));
          rays += smoothstep(0.62, 1.1, lum) * decay;
          decay *= 0.88;
        }
        col += uSunColor * (halo + (rays / 12.0) * 0.26 * uSunVisibility);
      }

      // Film-style split toning (cool slate shadows, warm golden highlights)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.95, 0.98, 1.05);
      vec3 highTint = vec3(1.04, 1.01, 0.95);
      col *= mix(shadowTint, highTint, smoothstep(0.15, 0.78, luma));

      // Gentle contrast S-curve & saturation polish
      col = mix(vec3(luma), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;

      // Underwater turquoise-sapphire color grading & caustic sun shimmer
      if (uUnderwater > 0.01) {
        float c1 = sin(vUv.x * 26.0 + uTime * 2.2) * cos(vUv.y * 22.0 - uTime * 1.8);
        float c2 = sin((vUv.x + vUv.y) * 34.0 - uTime * 2.9);
        float caustic = smoothstep(0.35, 1.0, (c1 + c2) * 0.5 + 0.35) * smoothstep(0.15, 0.95, vUv.y);
        col = mix(col, col * vec3(0.45, 0.92, 1.08), uUnderwater * 0.72);
        col += vec3(0.16, 0.58, 0.72) * caustic * 0.22 * uUnderwater;
      }

      // Delicate cinema edge vignette
      vec2 d = vUv - 0.5;
      float vig = 1.0 - dot(d, d) * uVignetteStrength * 2.1;
      col *= clamp(vig, 0.55, 1.0);

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};
