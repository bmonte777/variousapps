// Camera look for the drone-camera picture. The scene is rendered to a linear HDR target, then one
// full-screen pass applies, in physical units:
//
//  - Motion blur for the plan's shutter (1/120 s): every pixel is re-projected to where it was one
//    shutter time earlier, using the camera's and the ship's real motion over that interval, and the
//    picture is averaged along that path. A shot that tracks the ship keeps the ship sharp and
//    smears the background, as on the real camera.
//  - Depth of field: thin-lens circle of confusion from the lens's real focal length, the f-number
//    and the focus distance, converted to pixels on the sensor.
//  - Transfer curve: "Graded" (ACES filmic, Rec.709-like) or a flat, low-saturation log encoding
//    that approximates how D-Log M footage looks before grading (DJI does not publish the curve).
import * as THREE from 'three';

export type LookMode = 'graded' | 'dlog';
export interface Optics { focal_mm: number; sensor_w_mm: number; coc_mm: number; label: string }
/** Real focal lengths derived from the 35 mm-equivalent and the sensor format (approximate). */
export const OPTICS: Record<'wide' | 'medium' | 'tele', Optics> = {
  wide: { focal_mm: 14.0, sensor_w_mm: 17.3, coc_mm: 0.0144, label: '4/3-in sensor, 28 mm eq.' },
  medium: { focal_mm: 19.4, sensor_w_mm: 9.6, coc_mm: 0.0080, label: '1/1.3-in sensor, 70 mm eq.' },
  tele: { focal_mm: 41.5, sensor_w_mm: 8.5, coc_mm: 0.0071, label: '1/1.5-in sensor, 168 mm eq.' },
};
/** Near and far limits of acceptable sharpness (metres) for a focus distance. */
export function dofLimits(o: Optics, N: number, focusM: number): { near: number; far: number; hyper: number } {
  const f = o.focal_mm / 1000, c = o.coc_mm / 1000, H = f * f / (N * c) + f;
  const near = H * focusM / (H + (focusM - f));
  const far = focusM >= H ? Infinity : H * focusM / (H - (focusM - f));
  return { near, far, hyper: H };
}

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tColor, tDepth;
uniform vec2 uRes;
uniform float uFar, uP00, uP11, uExposure;
uniform mat4 uCamWorld, uPrevViewProj, uShipInv, uShipPrev;
uniform vec3 uShipBox;
uniform float uBlur, uDof, uLog;
uniform float uFocus, uFocal, uFnum, uPxPerM;   // metres, metres, f-number, pixels per metre on the sensor
varying vec2 vUv;

float viewDepth(vec2 uv) { return pow(uFar + 1., texture2D(tDepth, uv).x) - 1.; }
float cocPx(float d) { return abs(uFocal * uFocal / (uFnum * (uFocus - uFocal)) * (d - uFocus) / max(d, 0.05)) * uPxPerM * 0.5; }

vec3 RRTAndODTFit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 color) {
  const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  color *= uExposure / 0.6;
  return clamp(O * RRTAndODTFit(I * color), 0., 1.);
}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - 0.055, step(0.0031308, c)); }

void main() {
  float d = viewDepth(vUv);
  vec2 ndc = vUv * 2. - 1.;
  // where was this surface point one shutter time ago?
  vec4 world = uCamWorld * vec4(ndc.x * d / uP00, ndc.y * d / uP11, -d, 1.);
  vec3 local = (uShipInv * world).xyz;
  vec4 prevWorld = world;
  if (abs(local.x) < uShipBox.x && abs(local.z) < uShipBox.z && local.y > -2. && local.y < uShipBox.y) prevWorld = uShipPrev * vec4(local, 1.);
  vec4 pc = uPrevViewProj * prevWorld;
  vec2 vel = (pc.w > 0.01 ? (pc.xy / pc.w * .5 + .5) - vUv : vec2(0.)) * uBlur;
  vel = clamp(vel, vec2(-0.08), vec2(0.08));

  vec3 col = vec3(0.); float wsum = 0.;
  float c0 = uDof > 0.5 ? min(cocPx(d), 24.) : 0.;
  const int NB = 8;
  for (int i = 0; i < NB; i++) {
    float f = (float(i) + .5) / float(NB);
    vec2 uv = vUv + vel * f;                                   // along the exposure
    if (c0 > 0.6) {
      // depth of field: a 6-tap ring per time sample, rotated per sample
      for (int j = 0; j < 6; j++) {
        float a = (float(j) + f) * 1.0472; vec2 o = vec2(cos(a), sin(a)) * c0 * sqrt((float(j) + 1.) / 6.) / uRes;
        float ds = viewDepth(uv + o);
        float w = cocPx(ds) >= c0 * .5 || ds > d ? 1. : 0.15;   // sharp foreground does not bleed out
        col += texture2D(tColor, uv + o).rgb * w; wsum += w;
      }
    } else { col += texture2D(tColor, uv).rgb; wsum += 1.; }
  }
  col /= wsum;

  vec3 graded = srgb(aces(col));
  // flat log look: wide latitude, lifted blacks, reduced saturation
  vec3 lin = col * uExposure * 1.6;
  vec3 lg = clamp((log2(lin + 0.012) + 6.38) / 9.9, 0., 1.);
  float y = dot(lg, vec3(0.2126, 0.7152, 0.0722));
  lg = mix(vec3(y), lg, 0.62);
  gl_FragColor = vec4(mix(graded, lg, uLog), 1.);
}
`;

export class CameraLook {
  motionBlur = true; dof = true; mode: LookMode = 'graded';
  private rt: THREE.WebGLRenderTarget | null = null;
  private quad: THREE.Mesh; private qScene = new THREE.Scene(); private qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial;
  private samples: number;

  constructor(samples: number) {
    this.samples = samples;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) },
        uFar: { value: 40000 }, uP00: { value: 1 }, uP11: { value: 1 }, uExposure: { value: 0.9 },
        uCamWorld: { value: new THREE.Matrix4() }, uPrevViewProj: { value: new THREE.Matrix4() },
        uShipInv: { value: new THREE.Matrix4() }, uShipPrev: { value: new THREE.Matrix4() }, uShipBox: { value: new THREE.Vector3(30, 80, 170) },
        uBlur: { value: 1 }, uDof: { value: 1 }, uLog: { value: 0 },
        uFocus: { value: 300 }, uFocal: { value: 0.014 }, uFnum: { value: 2.8 }, uPxPerM: { value: 1 },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false; this.qScene.add(this.quad);
  }

  private target(w: number, h: number) {
    if (this.rt && this.rt.width === w && this.rt.height === h) return this.rt;
    this.rt?.depthTexture?.dispose(); this.rt?.dispose();
    const depth = new THREE.DepthTexture(w, h); depth.type = THREE.UnsignedIntType; depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthTexture: depth, samples: this.samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    return this.rt;
  }

  /**
   * Render `scene` through `cam` into the screen rectangle (already set as viewport/scissor by the
   * caller). `prevCam` and the ship matrices describe the world one shutter time earlier.
   */
  render(R: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, pxW: number, pxH: number,
         prevCam: THREE.PerspectiveCamera, shipNow: THREE.Matrix4, shipPrev: THREE.Matrix4, shipBox: THREE.Vector3,
         optics: Optics, fnum: number, focusM: number, restore: () => void) {
    const rt = this.target(Math.max(2, Math.round(pxW)), Math.max(2, Math.round(pxH)));
    const u = this.mat.uniforms;
    R.setRenderTarget(rt); R.setClearColor('#000000'); R.clear();   // a render target uses its own full viewport
    R.render(scene, cam);
    R.setRenderTarget(null); restore();
    cam.updateMatrixWorld(); prevCam.updateMatrixWorld();
    u.tColor.value = rt.texture; u.tDepth.value = rt.depthTexture; u.uRes.value.set(rt.width, rt.height);
    u.uFar.value = cam.far; u.uP00.value = cam.projectionMatrix.elements[0]; u.uP11.value = cam.projectionMatrix.elements[5];
    u.uExposure.value = R.toneMappingExposure;
    u.uCamWorld.value.copy(cam.matrixWorld);
    u.uPrevViewProj.value.multiplyMatrices(prevCam.projectionMatrix, prevCam.matrixWorldInverse);
    u.uShipInv.value.copy(shipNow).invert(); u.uShipPrev.value.copy(shipPrev); u.uShipBox.value.copy(shipBox);
    u.uBlur.value = this.motionBlur ? 1 : 0; u.uDof.value = this.dof ? 1 : 0; u.uLog.value = this.mode === 'dlog' ? 1 : 0;
    u.uFocus.value = Math.max(focusM, 1); u.uFocal.value = optics.focal_mm / 1000; u.uFnum.value = fnum;
    u.uPxPerM.value = rt.width / (optics.sensor_w_mm / 1000);
    R.render(this.qScene, this.qCam);
  }
}
