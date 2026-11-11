// River surface: analytic wind waves, the ship's Kelvin wake and foam, and the polariser's effect on
// reflections. Everything is computed per pixel from world position, so it is identical when
// scrubbing and playing and has no texture tiling.
//
//  - Wind sea: nine directional wave trains spread ±55° around the wind, deep-water dispersion
//    (ω² = g·k). Slopes are sized so the mean-square slope matches Cox & Munk (1954) for the
//    assumed wind (0.003 + 0.00512·U ≈ 0.024 at 4 m/s). Waves too small to resolve at a pixel's
//    distance are folded into surface roughness, which is what makes distant sun glitter.
//  - Wake: Kelvin pattern (19.47° half-angle; diverging waves 35.3° off the track; transverse
//    wavelength 2π·V²/g), a foaming turbulent wake behind the stern and a bow wave. All scale with
//    ship speed and vanish when the ship stops.
//  - Polariser: Fresnel reflection is split into s and p; a polariser set to cut horizontal glare
//    passes only the p part, which is zero at Brewster's angle (53° from vertical for water).
import * as THREE from 'three';

const PARS = /* glsl */ `
uniform float uTime, uPol, uShipV, uSlope;
uniform vec2 uShip, uShipF, uShipDim, uWind;
varying vec3 vWPos;
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y); }
void waterWaves(in vec2 p, in float px, out vec2 slope, out float lostVar, out float foam) {
  slope = vec2(0.); lostVar = 0.; foam = 0.;
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    float lam = 0.55 * pow(1.55, fi);                         // 0.55 … 18 m
    float ang = (wHash(vec2(fi, 1.7)) - .5) * 1.9;
    vec2 d = vec2(uWind.x * cos(ang) - uWind.y * sin(ang), uWind.x * sin(ang) + uWind.y * cos(ang));
    float k = 6.2832 / lam, w = sqrt(9.81 * k);
    float s = uSlope * (lam > 9. ? 0.45 : 1.);                // long waves stay low in the sheltered estuary
    float fade = smoothstep(1.2, 3.5, lam / px);
    slope += d * (s * fade * cos(k * dot(d, p) - w * uTime + fi * 2.4));
    lostVar += 0.5 * s * s * (1. - fade * fade);
  }
  // ---- ship wake, in ship coordinates
  vec2 dd = p - uShip; float fw = dot(dd, uShipF); vec2 R = vec2(-uShipF.y, uShipF.x); float rt = dot(dd, R);
  float L = uShipDim.x, B = uShipDim.y;
  float xi = L * .5 - fw, eta = abs(rt);                       // metres aft of the bow, metres off the centreline
  float amp = clamp(uShipV / 5., 0., 1.3); amp *= amp;
  if (xi > 0. && amp > 0.002 && xi < 4000.) {
    float lam = 6.2832 * uShipV * uShipV / 9.81 + 0.01;        // transverse wavelength
    float edge = xi * 0.3536;                                  // tan 19.47°
    float inside = 1. - smoothstep(edge * .92, edge * 1.06 + 2., eta);
    float decay = 1. / sqrt(1. + xi / 40.);
    float fadeW = smoothstep(1.2, 3.5, lam * .667 / px);
    float cusp = exp(-pow((eta - edge * .9) / (4. + xi * .05), 2.));
    float kd = 6.2832 / (lam * .667);
    float sd = 0.16 * amp * decay * cusp * fadeW * cos(kd * (eta * .578 - xi * .816));
    float st = 0.07 * amp * decay * inside * smoothstep(L * .7, L * 1.1, xi) * smoothstep(1.2, 3.5, lam / px) * cos(6.2832 / lam * xi);
    slope += uShipF * (sd * .816 + st) + R * (sd * .578 * sign(rt));
    // foam: turbulent wake behind the stern, and the bow wave along the forward shoulders
    float xs = xi - L;
    float w = B * .42 + max(xs, 0.) * .035;
    float core = (1. - smoothstep(w * .6, w, eta)) * smoothstep(-0.03 * L, 0.02 * L, xs) * exp(-max(xs, 0.) / (90. * uShipV + 1.));
    foam += core * amp * (.5 + .5 * wNoise(vec2(rt * .22, xs * .07 - uTime * .05)));
    float hb = B * .5 * sqrt(clamp(xi / (.22 * L), 0., 1.));
    float band = smoothstep(-1., .5, eta - hb) * (1. - smoothstep(1.5, 4. + xi * .05, eta - hb));
    foam += band * amp * (1. - smoothstep(0., .5 * L, xi)) * (.55 + .45 * wNoise(vec2(rt * .5, xi * .35 - uTime * .6)));
    foam = clamp(foam, 0., 1.);
  }
}
`;

export class Water {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  uniforms = {
    uTime: { value: 0 }, uPol: { value: 1 }, uShipV: { value: 0 }, uSlope: { value: 0.072 },
    uShip: { value: new THREE.Vector2() }, uShipF: { value: new THREE.Vector2(0, -1) }, uShipDim: { value: new THREE.Vector2(300, 38) },
    uWind: { value: new THREE.Vector2(0.5, 0.866) },
  };

  constructor(windFromDeg: number, windMs: number) {
    const to = (windFromDeg + 180) * Math.PI / 180;            // direction the waves travel toward
    this.uniforms.uWind.value.set(Math.sin(to), -Math.cos(to));
    // per-train slope so that the total mean-square slope matches Cox & Munk for this wind
    const mss = 0.003 + 0.00512 * windMs;                      // 9 trains, 2 of them at 0.45
    this.uniforms.uSlope.value = Math.sqrt(2 * mss / (7 + 2 * 0.45 * 0.45));
    this.material = new THREE.MeshStandardMaterial({ color: '#1f4450', roughness: 0.05, metalness: 0, envMapIntensity: 1 });
    this.material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + PARS)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 wSlope; float wLost, wFoam;
          float wPx = max(length(dFdx(vWPos.xz)), length(dFdy(vWPos.xz)));
          waterWaves(vWPos.xz, wPx, wSlope, wLost, wFoam);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .85, .87), wFoam);`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(sqrt(sqrt(pow(roughness, 4.) + 2. * wLost)), 0.03, 1.);
          roughnessFactor = mix(roughnessFactor, 0.95, wFoam);`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vec3(-wSlope.x, 1., -wSlope.y)), 0.)).xyz);')
        .replace('vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;', `
          float pCos = clamp(dot(normalize(vViewPosition), normal), 0., 1.);
          float pCosT = sqrt(1. - (1. - pCos * pCos) / (1.333 * 1.333));
          float pRs = pow((pCos - 1.333 * pCosT) / (pCos + 1.333 * pCosT), 2.);
          float pRp = pow((1.333 * pCos - pCosT) / (1.333 * pCos + pCosT), 2.);
          float polK = mix(1., 2. * pRp / (pRs + pRp + 1e-5), uPol * (1. - wFoam));
          vec3 totalSpecular = (reflectedLight.directSpecular + reflectedLight.indirectSpecular) * polK;`);
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), this.material);
    this.mesh.rotation.x = -Math.PI / 2; this.mesh.receiveShadow = true;
  }

  setShip(lengthM: number, beamM: number) { this.uniforms.uShipDim.value.set(lengthM, beamM); }

  update(t: number, shipX: number, shipY: number, headingDeg: number, speed: number) {
    const h = headingDeg * Math.PI / 180;
    this.uniforms.uTime.value = t;
    this.uniforms.uShip.value.set(shipX, -shipY);
    this.uniforms.uShipF.value.set(Math.sin(h), -Math.cos(h));
    this.uniforms.uShipV.value = speed;
  }
}
