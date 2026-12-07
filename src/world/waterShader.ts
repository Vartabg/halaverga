import { CLOUD, SKYLINE, SUN_GLOW, WATER_BODY, WATER_RUST, WATER_SCUM, WATER_SICK, glslRgb, glslVec3 } from './atmospherePalette';
import { skyBaseGlsl } from './skyShader';
import { WATER_MAP } from './waterMap';

const num = (v: number) => v.toFixed(5);
const invW = 1 / (WATER_MAP.maxX - WATER_MAP.minX), invD = 1 / (WATER_MAP.maxZ - WATER_MAP.minZ);

export const waterVertex = /* glsl */`
#include <fog_pars_vertex>
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

/** Poisoned sea: domain-warped multi-scale ripples (fwidth anti-aliased) dampened by viscous oil slicks, shared drifting cloud
 * reflection landing on HAZE at the horizon, unrolled footprint reflections + shoreline AO from uMap, trailing V-wake, no sun glint. */
export const waterFragment = /* glsl */`
#include <fog_pars_fragment>
varying vec3 vWorld;
uniform float time;
uniform vec3 uSun;
uniform sampler2D uClouds;
uniform vec2 uWind;
uniform sampler2D uMap;
uniform vec2 wake;
uniform vec2 wakeDir;
uniform float wakeStrength;
uniform float wakeSpeed;
${skyBaseGlsl}
const vec3 W_CLOUD_LIT = ${glslVec3(CLOUD.lit)}, W_CLOUD_SHADE = ${glslVec3(CLOUD.shade)}, W_GLOW = ${glslVec3(SUN_GLOW.color)};
const vec3 W_SOOT = ${glslVec3(SKYLINE.soot)}, W_RUST = ${glslVec3(SKYLINE.rust)}, W_SCUM = ${glslVec3(WATER_SCUM)};
const vec2 MAP_MIN = vec2(${num(WATER_MAP.minX)}, ${num(WATER_MAP.minZ)}), MAP_INV = vec2(${num(invW)}, ${num(invD)});
const float MAP_MAX_H = ${num(WATER_MAP.maxH)};
const mat2 ROT37 = mat2(.8, .6, -.6, .8);
const mat2 ROT71 = mat2(.32557, .94552, -.94552, .32557);

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1., 0.)), u.x), mix(hash12(i + vec2(0., 1.)), hash12(i + 1.), u.x), u.y);
}
vec4 sampleMap(vec2 xz) {
  vec2 uv = (xz - MAP_MIN) * MAP_INV;
  return (uv.x <= .001 || uv.x >= .999 || uv.y <= .001 || uv.y >= .999) ? vec4(0.) : texture2D(uMap, uv);
}
vec3 reflectClouds(vec3 base, vec3 r) {
  float h = max(r.y, 0.);
  vec2 cuv = r.xz / (h + ${num(CLOUD.lift)}) * ${num(CLOUD.scale)} + vec2(${num(CLOUD.offset[0])}, ${num(CLOUD.offset[1])}) + uWind;
  vec4 t = texture2D(uClouds, cuv);
  float weather = .5 - texture2D(uClouds, cuv * ${num(CLOUD.weatherScale)}).b;
  float cover = ${num(CLOUD.coverage)} + weather * ${num(CLOUD.weatherSwing)};
  float dens = smoothstep(cover - .08, cover + .1, t.r * .82 + t.g * .18) * smoothstep(.01, .16, h);
  float thick = clamp(smoothstep(.22, .78, texture2D(uClouds, cuv, 1.4).r) + weather * .62, 0., 1.);
  float q = 1. - max(dot(r, uSun), 0.);
  // Slightly deepen cloud shadow contrast in reflection so wet dark water reads glossy under overcast ash.
  vec3 cloud = mix(W_CLOUD_LIT * 1.12, W_CLOUD_SHADE * .62, thick);
  cloud = mix(cloud, W_GLOW * 1.06, exp(-q * ${num(SUN_GLOW.rate * 0.55)}) * (1. - thick * .68) * ${num(SUN_GLOW.weight)});
  return mix(base, mix(cloud, SKY_HAZE, exp(-h * 7.5) * .8), dens * .92);
}
float reflHit(vec2 origin, vec2 stepDir, float slope, float d, out float hitH) {
  vec4 m = sampleMap(origin + stepDir * d);
  hitH = slope * d;
  return smoothstep(hitH - 2.2, hitH + 1.2, m.r * MAP_MAX_H) * m.a;
}

void main() {
  vec2 p = vWorld.xz, q = p * ROT37, r7 = p * ROT71, drift = vec2(time * .05, time * .022);
  vec4 here = sampleMap(p);
  float shore = here.g, occ = here.b;

  // Viscous oil slicks: rotated organic patches that visibly calm fine capillary chop into mirror-like pools.
  float slickWarp = vnoise(r7 * .04 + drift * .2) * 1.8;
  float slickRaw = vnoise(p * .032 + vec2(3.1, 7.7) + drift * .25 + slickWarp * .22) * .58
    + vnoise(q * .082 + vec2(11.4, 2.3) - drift * .18) * .42;
  float slick = smoothstep(.5, .71, slickRaw + shore * .18);
  float windLane = smoothstep(.24, .78, vnoise(q * vec2(.014, .062) + drift * .38 + slickWarp * .15));
  float chop = mix(1., .22, slick) * (.62 + .58 * windLane);

  // Strongly domain-warped, non-orthogonal wave & capillary field (no parallel conveyor stripes; fwidth anti-aliased).
  float warpA = vnoise(p * .065 + drift * .55) * 3.1 + vnoise(q * .15 - drift * .4) * 1.35;
  float warpB = vnoise(r7 * .085 - drift * .48) * 2.6 + vnoise(p * .21 + drift * .35) * 1.1;
  float a = dot(p, vec2(.42, .74)) + time * .46 + warpA;
  float b = dot(p, vec2(1.08, -.62)) - time * .64 + warpB;
  float c = dot(p, vec2(-1.72, -1.28)) + time * .84 + warpA * .55;
  float d = dot(p, vec2(3.15, 2.18)) - time * 1.28 + warpB * .38;
  float e = dot(p, vec2(-2.75, 4.15)) + time * 1.52 + warpA * .28;
  float fa = 1. - smoothstep(.26, .88, fwidth(a)), fb = 1. - smoothstep(.22, .74, fwidth(b));
  float fc = 1. - smoothstep(.18, .62, fwidth(c)), fd = 1. - smoothstep(.14, .48, fwidth(d)), fe = 1. - smoothstep(.14, .48, fwidth(e));
  vec2 grad = vec2(.42, .74) * cos(a) * .078 * fa
    + vec2(1.08, -.62) * cos(b) * .056 * fb * (.45 + .55 * chop)
    + vec2(-1.72, -1.28) * cos(c) * .038 * fc * chop
    + vec2(3.15, 2.18) * cos(d) * .022 * fd * chop
    + vec2(-2.75, 4.15) * cos(e) * .018 * fe * chop;
  // Soft organic cellular swell normal for overhead readability even at medium altitude.
  float cn0 = vnoise(q * .36 + drift * 1.6), cnx = vnoise(q * .36 + vec2(.18, 0.) + drift * 1.6), cnz = vnoise(q * .36 + vec2(0., .18) + drift * 1.6);
  float fCell = 1. - smoothstep(.18, .68, max(fwidth(q.x * .36), fwidth(q.y * .36)));
  grad += vec2(cnx - cn0, cnz - cn0) * .58 * fCell * chop;

  // Low-altitude wake: twin diverging Kelvin V-arms when cruising, gentle concentric downwash when hovering.
  float wakeFoam = 0.;
  if (wakeStrength > .004) {
    vec2 rel = p - wake, fwd = wakeDir, side = vec2(-fwd.y, fwd.x);
    float along = dot(rel, fwd), across = dot(rel, side), behind = max(0., -along);
    float inTail = smoothstep(2.2, -.3, along) * exp(-behind * .068);
    float armDist = abs(abs(across) - (.65 + behind * .34)), armWidth = .58 + behind * .072;
    float wavePhase = armDist * 4.6 - time * 9.5 + vnoise(p * .52) * 1.5;
    float arm = exp(-(armDist * armDist) / (armWidth * armWidth)) * inTail * wakeSpeed;
    float arm2Dist = abs(abs(across) - (1.45 + behind * .52));
    float arm2 = exp(-(arm2Dist * arm2Dist) / ((armWidth * 1.3) * (armWidth * 1.3))) * inTail * wakeSpeed * .52;
    float center = exp(-(across * across) / (.85 + behind * .16)) * inTail * wakeSpeed * exp(-behind * .085);
    float wd = length(rel), hoverRing = exp(-wd * .22) * pow(max(0., sin(wd * 4.2 - time * 6.5)), 4.) * (1. - wakeSpeed * .72);
    float wakeNoise = .5 + .5 * vnoise(q * .88 - drift * 4.8);
    vec2 outDir = side * (across >= 0. ? 1. : -1.) * cos(wavePhase), radDir = wd > .05 ? rel / wd : vec2(0.);
    grad += (outDir * (arm * .34 + arm2 * .18) + radDir * hoverRing * .18) * wakeStrength;
    wakeFoam = clamp(((arm + arm2 * .7) * (.62 + .38 * sin(wavePhase)) + center * .45 + hoverRing * .58) * wakeNoise * wakeStrength, 0., 1.);
  }

  vec3 n = normalize(vec3(grad.x, 1., grad.y)), toCam = cameraPosition - vWorld;
  float camDist = length(toCam);
  vec3 view = toCam / max(camDist, 1e-4), reflected = reflect(-view, n);
  float ndotv = max(dot(n, view), 0.);

  // Deep dark oily poisoned sea body (scene-referred, ACES tone mapped).
  float sick = smoothstep(.4, .82, vnoise(p * .018 + drift * .12) * .62 + vnoise(q * .054 - drift * .08) * .38);
  float rust = smoothstep(.52, .86, vnoise(r7 * .028 + 17.3 - drift * .1));
  vec3 body = mix(mix(${glslRgb(WATER_BODY)} * .46, ${glslRgb(WATER_SICK)} * .56, sick * .78), ${glslRgb(WATER_RUST)} * .52, rust * .58);
  // Zero-mean wave-slope shading: faces toward the brighter ash patch catch muted silver; back faces drop deep dark olive.
  vec2 sunHoriz = normalize(uSun.xz);
  float waveLit = clamp(dot(grad, sunHoriz) * 4.2, -1., 1.);
  body *= 1. + waveLit * .48 * (1. - shore * .35);
  body += vec3(.018, .021, .017) * smoothstep(.18, .85, waveLit) * chop * (1. - shore * .45);
  body *= (1. - occ * .48) * (1. - shore * .46);
  body += vec3(.078, .084, .064) * wakeFoam;

  gl_FragColor = vec4(body, 1.);
  #include <tonemapping_fragment>

  // Display-referred reflection: sky + drifting ash clouds + zero-mean wet facet contrast, occluded by building silhouettes.
  vec3 reflCol = reflectClouds(skyBase(reflected), reflected);
  reflCol *= clamp(.92 + waveLit * .34 + smoothstep(.35, .95, waveLit) * .22 * chop, .58, 1.38);

  float horizLen = length(reflected.xz), slope = max(reflected.y, .04) / max(horizLen, .1);
  vec2 stepDir = horizLen > 1e-4 ? reflected.xz / horizLen : vec2(0., -1.);
  vec2 jitterOrigin = p + n.xz * (8. + 16. * (1. - ndotv));
  float hitH = 0., bRefl = 0., bestH = 0., hk = 0.;
  hk = reflHit(jitterOrigin, stepDir, slope, 2.0, hitH); if (hk > bRefl) { bRefl = hk; bestH = hitH; }
  hk = reflHit(jitterOrigin, stepDir, slope, 6.5, hitH) * .96; if (hk > bRefl) { bRefl = hk; bestH = hitH; }
  hk = reflHit(jitterOrigin, stepDir, slope, 15., hitH) * .88; if (hk > bRefl) { bRefl = hk; bestH = hitH; }
  hk = reflHit(jitterOrigin, stepDir, slope, 30., hitH) * .76; if (hk > bRefl) { bRefl = hk; bestH = hitH; }
  hk = reflHit(jitterOrigin, stepDir, slope, 58., hitH) * .58; if (hk > bRefl) { bRefl = hk; bestH = hitH; }

  float reflFade = 1. - smoothstep(120., 360., camDist);
  float band = .76 + .24 * smoothstep(.18, .82, abs(fract(bestH / 3.8) - .5) * 2.);
  vec3 bldgCol = mix(W_SOOT * .44, mix(W_SOOT * .78, W_RUST * .36, .2), clamp(bestH / 52., 0., 1.)) * band;
  // Dark wall reflection bands also hug shorelines gently at steep viewing angles.
  float wallShadow = clamp(max(bRefl, shore * .62 + occ * .34) * reflFade * mix(.78, .94, slick), 0., .92);
  reflCol = mix(reflCol, bldgCol, wallShadow);

  float f0 = mix(.14, .32, slick);
  float fresnel = f0 + (mix(.78, .88, slick) - f0) * pow(1. - ndotv, 3.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, reflCol, clamp(fresnel, .08, .86));

  // Subdued, desaturated thin-film oil iridescence inside slick patches, strongest at grazing angles.
  float fine = 1. - smoothstep(.28, .92, fwidth(p.x * .16));
  float film = vnoise(p * .085 + drift * .5) * .58 + vnoise(q * .19 - drift * .35) * .42 + (1. - ndotv) * .9 + dot(grad, vec2(2.2, -1.8));
  vec3 irid = .5 + .5 * cos(6.2831 * (film * .68 + vec3(.06, .34, .64)));
  irid = mix(vec3(dot(irid, vec3(.299, .587, .114))), irid, .42);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * (.68 + .72 * irid), (.16 + .38 * (1. - ndotv)) * slick * fine * .9);

  // Organic scum clinging tightly to canal walls, piers and drowned ruin bases; sparse delicate streaks in open water.
  float grain = vnoise(p * .18 + 41.) * .46 + vnoise(q * .48 + 7.) * .34 + vnoise(r7 * 1.15) * .2;
  float meniscus = smoothstep(.56, .88, shore) * (.55 + .45 * grain) * .42;
  float scum = clamp(smoothstep(.28, .68, shore) * smoothstep(.38, .72, grain) + meniscus + smoothstep(.66, .84, vnoise(q * .025 + 5. + drift * .15)) * smoothstep(.6, .88, grain) * .28, 0., 1.) * fine;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, W_SCUM * .74, scum * .42);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(W_SCUM, SKY_HAZE, .48), wakeFoam * .58);
  gl_FragColor.rgb *= .94 + .12 * windLane * fine;

  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
