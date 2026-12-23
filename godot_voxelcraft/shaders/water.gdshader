shader_type spatial;
render_mode blend_mix, depth_draw_never, cull_disabled;

uniform vec3 shallow_color : source_color = vec3(0.09, 0.56, 0.64);
uniform vec3 deep_color : source_color = vec3(0.02, 0.16, 0.30);
uniform vec3 sky_color : source_color = vec3(0.68, 0.83, 0.97);
uniform vec3 sun_dir = vec3(0.55, 0.48, 0.35);

varying vec3 v_world_pos;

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
		p *= 2.04;
		a *= 0.5;
	}
	return v;
}

void vertex() {
	vec3 wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float wave = sin(wp.x * 1.15 + TIME * 1.7) * cos(wp.z * 0.95 + TIME * 1.3) * 0.04;
	wave += sin((wp.x + wp.z) * 0.65 - TIME * 1.1) * 0.018;
	if (NORMAL.y > 0.5) {
		VERTEX.y += wave;
	}
	v_world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float e = 0.07;
	vec2 uv1 = v_world_pos.xz * 0.68 + TIME * vec2(0.13, 0.08);
	vec2 uv2 = v_world_pos.xz * 1.35 - TIME * vec2(0.09, 0.11);
	float h0 = (fbm(uv1) * 0.65 + fbm(uv2) * 0.35);
	float hx = (fbm(uv1 + vec2(e, 0.0)) * 0.65 + fbm(uv2 + vec2(e, 0.0)) * 0.35);
	float hz = (fbm(uv1 + vec2(0.0, e)) * 0.65 + fbm(uv2 + vec2(0.0, e)) * 0.35);

	vec3 ripple = normalize(vec3((h0 - hx) * 2.1, 1.0, (h0 - hz) * 2.1));
	vec3 view_dir = normalize(CAMERA_POSITION_WORLD - v_world_pos);
	float ndv = max(dot(ripple, view_dir), 0.0);
	float fresnel = clamp(0.07 + 0.93 * pow(1.0 - ndv, 3.6), 0.0, 0.95);

	// Reflected sky + soft drifting clouds
	vec3 refl_dir = reflect(-view_dir, ripple);
	float cloud = smoothstep(0.42, 0.78, fbm(refl_dir.xz / max(0.15, refl_dir.y + 0.22) * 1.25 + TIME * 0.022));
	vec3 refl_col = mix(sky_color, vec3(1.0, 0.98, 0.94), cloud * 0.76);

	// Shimmering turquoise body + subtle crest caustic glint
	vec3 body = mix(deep_color, shallow_color, clamp(0.32 + h0 * 0.55, 0.0, 1.0));
	float caustic = smoothstep(0.64, 0.84, h0) * 0.16;
	body += vec3(0.45, 0.88, 0.95) * caustic;

	vec3 final_col = mix(body, refl_col, fresnel * 0.88);

	// Dual sun glints (sharp + broad halo)
	vec3 h_vec = normalize(normalize(sun_dir) + view_dir);
	float spec_sharp = pow(max(dot(ripple, h_vec), 0.0), 180.0);
	float spec_broad = pow(max(dot(ripple, h_vec), 0.0), 28.0);
	final_col += vec3(1.0, 0.96, 0.86) * (spec_sharp * 2.4 + spec_broad * 0.22);

	ALBEDO = final_col;
	ROUGHNESS = 0.05;
	METALLIC = 0.08;
	ALPHA = mix(0.48, 0.90, fresnel);
}
