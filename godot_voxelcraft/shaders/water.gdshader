shader_type spatial;
render_mode blend_mix, depth_draw_never, cull_disabled;

uniform vec3 shallow_color : source_color = vec3(0.11, 0.44, 0.52);
uniform vec3 deep_color : source_color = vec3(0.03, 0.14, 0.24);
uniform vec3 sky_color : source_color = vec3(0.76, 0.87, 0.96);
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
		p *= 2.03;
		a *= 0.5;
	}
	return v;
}

void vertex() {
	vec3 wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float wave = sin(wp.x * 1.1 + TIME * 1.6) * cos(wp.z * 0.9 + TIME * 1.2) * 0.035;
	if (NORMAL.y > 0.5) {
		VERTEX.y += wave;
	}
	v_world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float e = 0.08;
	float h0 = fbm(v_world_pos.xz * 0.7 + TIME * vec2(0.14, 0.09));
	float hx = fbm((v_world_pos.xz + vec2(e, 0.0)) * 0.7 + TIME * vec2(0.14, 0.09));
	float hz = fbm((v_world_pos.xz + vec2(0.0, e)) * 0.7 + TIME * vec2(0.14, 0.09));
	vec3 ripple = normalize(vec3((h0 - hx) * 1.8, 1.0, (h0 - hz) * 1.8));
	vec3 view_dir = normalize(CAMERA_POSITION_WORLD - v_world_pos);
	float fresnel = clamp(0.08 + 0.92 * pow(1.0 - max(dot(ripple, view_dir), 0.0), 3.4), 0.0, 0.94);

	vec3 refl_dir = reflect(-view_dir, ripple);
	float cloud = smoothstep(0.42, 0.78, fbm(refl_dir.xz / max(0.15, refl_dir.y + 0.2) * 1.3 + TIME * 0.02));
	vec3 refl_col = mix(sky_color, vec3(1.0, 0.99, 0.96), cloud * 0.72);
	vec3 body = mix(deep_color, shallow_color, 0.4 + h0 * 0.35);
	vec3 final_col = mix(body, refl_col, fresnel * 0.9);

	vec3 h_vec = normalize(normalize(sun_dir) + view_dir);
	float spec = pow(max(dot(ripple, h_vec), 0.0), 140.0);
	final_col += vec3(1.0, 0.95, 0.82) * spec * 2.0;

	ALBEDO = final_col;
	ROUGHNESS = 0.06;
	METALLIC = 0.1;
	ALPHA = mix(0.50, 0.88, fresnel);
}
