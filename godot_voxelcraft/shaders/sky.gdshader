shader_type sky;

uniform vec3 sun_dir = vec3(0.45, 0.55, 0.40);
uniform vec3 sky_zenith : source_color = vec3(0.11, 0.30, 0.64);
uniform vec3 sky_horizon : source_color = vec3(0.56, 0.74, 0.90);
uniform vec3 sunset_color : source_color = vec3(0.95, 0.58, 0.32);
uniform vec3 ground_color : source_color = vec3(0.16, 0.21, 0.26);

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
	for (int i = 0; i < 4; i++) {
		v += a * noise(p);
		p *= 2.03;
		a *= 0.5;
	}
	return v;
}

void sky() {
	vec3 dir = normalize(EYEDIR);
	vec3 sdir = normalize(sun_dir);
	float up = clamp(dir.y, 0.0, 1.0);
	float sun_elev = clamp(sdir.y, -0.3, 1.0);
	float day_amt = smoothstep(-0.15, 0.25, sun_elev);
	float sunset_amt = smoothstep(-0.12, 0.08, sun_elev) * (1.0 - smoothstep(0.12, 0.42, sun_elev));

	// Sky gradient
	vec3 zenith = mix(vec3(0.02, 0.04, 0.10), sky_zenith, day_amt);
	vec3 horizon = mix(vec3(0.05, 0.08, 0.14), sky_horizon, day_amt);
	horizon = mix(horizon, sunset_color, sunset_amt * 0.72);
	vec3 col = mix(horizon, zenith, pow(up, 0.52));

	// Subtle solar halo + crisp disc
	float sdot = max(dot(dir, sdir), 0.0);
	float halo = pow(sdot, 12.0) * 0.28 * day_amt;
	float disc = smoothstep(0.9972, 0.9990, sdot) * day_amt;
	vec3 sun_col = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.96, 0.86), smoothstep(0.05, 0.35, sun_elev));
	col += sun_col * (halo + disc * 1.6);

	// Soft drifting cumulus clouds
	if (dir.y > 0.02) {
		vec2 cuv = dir.xz / (dir.y + 0.18) * 1.15 + vec2(TIME * 0.008, TIME * 0.004);
		float c1 = fbm(cuv);
		float c2 = fbm(cuv * 2.1 + 1.7);
		float density = smoothstep(0.46, 0.78, c1 * 0.75 + c2 * 0.25);
		float fade = smoothstep(0.02, 0.20, dir.y);
		vec3 cloud_lit = mix(vec3(0.18, 0.22, 0.30), mix(vec3(0.92, 0.94, 0.97), sunset_color, sunset_amt * 0.55), day_amt);
		vec3 cloud_shd = mix(vec3(0.08, 0.10, 0.16), vec3(0.58, 0.67, 0.79), day_amt);
		vec3 cloud_col = mix(cloud_shd, cloud_lit, smoothstep(0.40, 0.75, c2));
		col = mix(col, cloud_col, density * fade * 0.82);
	}

	if (dir.y < 0.0) {
		col = mix(horizon, ground_color, clamp(-dir.y * 4.0, 0.0, 1.0));
	}
	COLOR = col;
}
