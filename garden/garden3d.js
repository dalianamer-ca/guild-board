// garden3d.js — 公会成员「花圃」3D 场景(three.js r160)。2026-12-04 起迭代。
// 全部几何体程序化生成(地形/草/水/荷花/锦鲤/石/凉亭/树/栅栏/花/蝴蝶/飞鸟); 仙/华品展品与人物优先用图生3D模型(GLB), 没有则退回立牌。
// 布局(由内到外): 池塘 → 环池石径 → 仙品展台 → 华品 → 珍品花坛 → 环路 → 普/凡品大片花田 → 栅栏 → 树林 → 远山。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';

const CFG = await (await fetch(window.GARDEN_CFG)).json();
const MOBILE = matchMedia('(pointer:coarse)').matches || innerWidth < 700;
const Q = MOBILE ? 0.45 : 1.0;                         // 画质系数(草/花数量)
const POND_R = 9;
const RING = { path0: 10.2, path1: 12.0, xian: 14.5, hua0: 17.5, hua1: 25, zhen0: 26.5, zhen1: 39, road0: 40, road1: 42.5, mead0: 44, mead1: 74, fence: 77 };

// ───────── 工具 ─────────
const rnd = (() => { let s = 20261204; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const R = (a, b) => a + (b - a) * rnd();
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fbm(x, z) { return vnoise(x, z) * .5 + vnoise(x * 2.1, z * 2.1) * .25 + vnoise(x * 4.3, z * 4.3) * .125; }
const PATH_ANG = [Math.PI * .25, Math.PI * .75, Math.PI * 1.25, Math.PI * 1.75];   // 四条放射石径
function onPath(x, z) { const r = Math.hypot(x, z);
  if (r > RING.path0 && r < RING.path1) return true;                 // 环池石径
  if (r > RING.road0 && r < RING.road1) return true;                 // 中环路
  if (r < RING.path0 || r > RING.fence) return false;
  const a = Math.atan2(z, x);
  for (const p of PATH_ANG) { let d = Math.abs(((a - p + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (d * r < 1.3) return true; }
  return false; }
function H(x, z) {                                                     // 地形高度
  const r = Math.hypot(x, z);
  let h = (fbm(x * .035, z * .035) - .45) * 1.6;
  h *= .25 + .75 * smooth(30, 70, r);
  h += smooth(85, 220, r) * (14 + 16 * fbm(x * .01 + 3, z * .01));    // 外围山丘
  h -= (1 - smooth(POND_R - 2.5, POND_R + .8, r)) * 1.5;              // 池塘下凹
  return h; }
const WATER_Y = -0.42;

// ───────── 渲染器 / 场景 ─────────
const renderer = new THREE.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .95;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc6dcec, 140, 760);
const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, .1, 3000);
let composer = null;                                      // 电脑端: 泛光 + 暗角(手机端省性能不用)
if (!MOBILE) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .32, .55, .88));
  const vig = new ShaderPass(VignetteShader); vig.uniforms.offset.value = .95; vig.uniforms.darkness.value = 1.05; composer.addPass(vig);
  composer.addPass(new OutputPass());
}

const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(55), THREE.MathUtils.degToRad(150));
{ const g = new THREE.SphereGeometry(2500, 48, 24);
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: sunDir } },
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 uSun; varying vec3 p;
      void main(){ float h = p.y; vec3 zen = vec3(.13,.38,.82), mid = vec3(.36,.62,.93), hor = vec3(.74,.86,.95), warm = vec3(1.,.85,.6);
        vec3 c = h > 0. ? mix(hor, mid, smoothstep(0., .25, h)) : hor * .92;
        c = mix(c, zen, smoothstep(.18, .75, h));
        float sd = max(dot(p, normalize(uSun)), 0.);
        c = mix(c, warm, pow(sd, 6.) * .45 * (1. - smoothstep(.0, .5, h)) + pow(sd, 64.) * .5);
        c += vec3(1., .95, .8) * pow(sd, 900.) * 2.;
        gl_FragColor = vec4(c, 1.); }` });
  scene.add(new THREE.Mesh(g, m)); }
const hemi = new THREE.HemisphereLight(0xe6f3ff, 0x7a9a50, 1.5); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d0, 2.9); sun.position.copy(sunDir).multiplyScalar(80);
sun.castShadow = true; sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 220 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .04;
scene.add(sun); scene.add(sun.target);

// 风(所有植物共用)
const WIND = { time: { value: 0 } };
function addWind(mat, strength = 1, instanced = true) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = WIND.time;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 wp = ${instanced ? '(instanceMatrix * vec4(0.,0.,0.,1.)).xyz' : '(modelMatrix * vec4(0.,0.,0.,1.)).xyz'};
      float k = max(position.y, 0.) * ${strength.toFixed(3)};
      float w = sin(uTime * 1.7 + wp.x * .35 + wp.z * .27) * .6 + sin(uTime * 2.9 + wp.x * .9) * .25;
      transformed.x += w * k * k * .12; transformed.z += cos(uTime * 1.3 + wp.z * .4) * k * k * .06;`);
  };
  return mat;
}

// ───────── 地形 ─────────
{
  const N = MOBILE ? 180 : 300, S = 520;
  const g = new THREE.PlaneGeometry(S, S, N, N); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = H(x, z); p.setY(i, y);
    const r = Math.hypot(x, z), n = fbm(x * .08, z * .08);
    { const m2 = fbm(x * .02 + 5, z * .02); c.setHSL(.24 + n * .06 - m2 * .03, .55 + n * .2, .34 + n * .12 + m2 * .06); }   // 草地(深浅斑块)
    if (r > 90) c.lerp(new THREE.Color(.36, .48, .28), smooth(90, 200, r) * .6);
    if (onPath(x, z)) c.setRGB(.74 + n * .08, .68 + n * .06, .55 + n * .05);       // 石径
    if (r < POND_R + .8) c.lerp(new THREE.Color(.36, .32, .22), smooth(POND_R + .8, POND_R - .5, r));   // 池岸泥
    if (r < POND_R - 1) c.setRGB(.16, .26, .22);                                   // 池底
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const tm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 });
  tm.onBeforeCompile = sh => {                               // 手绘感地面: 两层世界坐标噪声调明暗
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
varying vec3 vWP;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vWP = (modelMatrix * vec4(transformed,1.)).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float nn = n2(vWP.xz * .9) * .5 + n2(vWP.xz * 3.7) * .3 + n2(vWP.xz * 11.) * .2;
        diffuseColor.rgb *= .82 + nn * .36;`);
  };
  const m = new THREE.Mesh(g, tm);
  m.receiveShadow = true; scene.add(m);
}

// ───────── 草(实例化草叶 + 风) ─────────
{
  const blade = new THREE.BufferGeometry();
  const v = [-.07, 0, 0, .07, 0, 0, -.05, .2, .02, .05, .2, .02, 0, .42, .07];
  blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  blade.setAttribute('color', new THREE.Float32BufferAttribute([.22, .42, .12, .22, .42, .12, .42, .66, .22, .42, .66, .22, .72, .88, .4], 3));
  blade.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]); blade.computeVertexNormals();
  const mat = addWind(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .9 }), 1.4);
  const COUNT = Math.floor(200000 * Q), im = new THREE.InstancedMesh(blade, mat, COUNT);
  const o = new THREE.Object3D(), cc = new THREE.Color(); let n = 0;
  while (n < COUNT) {
    const a = R(0, Math.PI * 2), r = Math.pow(R(0, 1), .62) * 95; const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (r < POND_R + .9 || onPath(x, z)) continue;
    o.position.set(x, H(x, z), z); o.rotation.set(R(-.15, .15), R(0, 6.28), R(-.15, .15));
    const s = R(.6, 1.3) * (r > RING.mead0 ? 1.25 : 1); o.scale.set(s, s * R(.8, 1.4), s); o.updateMatrix();
    im.setMatrixAt(n, o.matrix); const k = fbm(x * .1, z * .1); im.setColorAt(n, cc.setHSL(.22 + k * .07, .6, .5 + k * .22)); n++;
  }
  im.receiveShadow = true; scene.add(im);
}

// ───────── 水面(透明·菲涅尔·法线滚动, 能看到水下锦鲤) ─────────
const waterNormals = new THREE.TextureLoader().load('../lib/tex/waternormals.jpg', t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
const waterMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uTime: WIND.time, uNorm: { value: waterNormals }, uSun: { value: sunDir }, uCam: { value: new THREE.Vector3() },
    uDeep: { value: new THREE.Color(0x1f6b6a) }, uSky: { value: new THREE.Color(0xbfe0f2) } },
  vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uTime; uniform sampler2D uNorm; uniform vec3 uSun, uCam, uDeep, uSky; varying vec3 vW;
    void main(){ vec2 uv = vW.xz * .09;
      vec3 n1 = texture2D(uNorm, uv + vec2(uTime*.012, uTime*.008)).rgb*2.-1.;
      vec3 n2 = texture2D(uNorm, uv*1.7 - vec2(uTime*.009, -uTime*.013)).rgb*2.-1.;
      vec3 n = normalize(vec3(n1.x+n2.x, 6., n1.y+n2.y));
      vec3 v = normalize(uCam - vW); float fr = pow(1. - max(dot(n, v), 0.), 3.);
      vec3 h = normalize(uSun + v); float sp = pow(max(dot(n, h), 0.), 180.) * 1.6;
      vec3 c = mix(uDeep, uSky, .25 + fr * .7) + sp;
      float r = length(vW.xz); float edge = smoothstep(${(POND_R + .5).toFixed(2)}, ${(POND_R - .3).toFixed(2)}, r);
      gl_FragColor = vec4(c, (.52 + fr * .4) * edge); }`
});
const water = new THREE.Mesh(new THREE.CircleGeometry(POND_R + .6, 96), waterMat);
water.rotation.x = -Math.PI / 2; water.position.y = WATER_Y; water.renderOrder = 2; scene.add(water);

// ───────── 石头 ─────────
function rockGeo(seed) { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = 1 + (vnoise(x * 2 + seed, z * 2 + y) - .5) * .55; p.setXYZ(i, x * d, y * d * .62, z * d);
    const k = .5 + vnoise(x * 4 + seed, y * 4) * .25; c.push(k, k * .98, k * .92); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g; }
const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true });
function addRock(x, z, s, sink = .25) { const m = new THREE.Mesh(rockGeo(R(0, 99)), rockMat);
  m.scale.set(s * R(.8, 1.3), s, s * R(.8, 1.3)); m.rotation.y = R(0, 6.28); m.position.set(x, H(x, z) - s * sink, z);
  m.castShadow = m.receiveShadow = true; scene.add(m); return m; }
for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2 + R(-.08, .08), r = POND_R + R(-.2, .7); addRock(Math.cos(a) * r, Math.sin(a) * r, R(.45, .95), .35); }
for (let i = 0; i < 26; i++) { const a = R(0, 6.28), r = R(46, 90); const x = Math.cos(a) * r, z = Math.sin(a) * r; if (!onPath(x, z)) addRock(x, z, R(.6, 1.8)); }
// 石径铺石
{ const g = new THREE.CylinderGeometry(1, 1.05, .12, 7); const m = new THREE.MeshStandardMaterial({ color: 0xcbbfa6, roughness: .9 });
  const pts = [];
  for (let a = 0; a < Math.PI * 2; a += .21) pts.push([Math.cos(a) * 11.1, Math.sin(a) * 11.1, .55]);
  for (const p of PATH_ANG) for (let r = 13; r < RING.fence; r += 1.55) pts.push([Math.cos(p) * r + R(-.2, .2), Math.sin(p) * r + R(-.2, .2), R(.5, .62)]);
  for (let a = 0; a < Math.PI * 2; a += .045) pts.push([Math.cos(a) * 41.25, Math.sin(a) * 41.25, .62]);
  const im = new THREE.InstancedMesh(g, m, pts.length), o = new THREE.Object3D();
  pts.forEach(([x, z, s], i) => { o.position.set(x, H(x, z) + .02, z); o.rotation.y = R(0, 6); o.scale.set(s, 1, s * R(.8, 1)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.receiveShadow = true; scene.add(im); }

// ───────── 荷叶 / 荷花 ─────────
function petalGeo(len, wid, cup, curl, seg = 6) {          // 一片花瓣: 沿 +y 长出, 横向 x, 向 +z 鼓
  const g = new THREE.PlaneGeometry(1, 1, 4, seg); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getY(i) + .5;
    const w = Math.sin(Math.PI * Math.min(1, v * .95 + .05)) ** .7 * (1 - .25 * v);
    p.setXYZ(i, u * wid * .5 * w, v * len, cup * u * u * wid * .5 + curl * v * v * len); }
  g.deleteAttribute('uv'); g.computeVertexNormals(); return g; }
function colorize(g, base, mid, tip) {                     // 沿 y 渐变着色
  g.computeBoundingBox(); const p = g.attributes.position, c = [], b = g.boundingBox, h = b.max.y - b.min.y || 1, t = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const k = (p.getY(i) - b.min.y) / h;
    if (k < .5) t.copy(base).lerp(mid, k * 2); else t.copy(mid).lerp(tip, (k - .5) * 2); c.push(t.r, t.g, t.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; }
function place(g, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sx, sy, sz } = {}) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
    new THREE.Vector3(sx ?? s, sy ?? s, sz ?? s)); return g.clone().applyMatrix4(m); }
const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .75 });
{
  const padG = new THREE.CircleGeometry(1, 28, .25, Math.PI * 2 - .5); padG.rotateX(-Math.PI / 2);
  { const p = padG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); p.setY(i, r * r * .08 + Math.sin(Math.atan2(z, x) * 14) * .01 * r); } }
  padG.deleteAttribute('uv'); padG.computeVertexNormals();
  { const p = padG.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)), a = Math.atan2(p.getZ(i), p.getX(i));
      const vein = Math.abs(Math.sin(a * 9)) > .93 ? .12 : 0; c.push(.22 + vein, .48 + r * .08 + vein, .2 + vein * .5); }
    padG.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
  const pads = [];
  for (let i = 0; i < 26; i++) { const a = R(0, 6.28), r = Math.sqrt(R(.05, 1)) * (POND_R - 1.6); pads.push([Math.cos(a) * r, Math.sin(a) * r, R(.55, 1.15)]); }
  const padIM = new THREE.InstancedMesh(padG, plantMat, pads.length), o = new THREE.Object3D();
  pads.forEach(([x, z, s], i) => { o.position.set(x, WATER_Y + .03, z); o.rotation.set(0, R(0, 6.28), 0); o.scale.setScalar(s); o.updateMatrix(); padIM.setMatrixAt(i, o.matrix); });
  padIM.receiveShadow = true; scene.add(padIM);
  // 荷花: 三层花瓣 + 莲蓬
  const pk = new THREE.Color(0xf6a3bd), wh = new THREE.Color(0xfff3f6), bs = new THREE.Color(0xf7d7e2);
  const parts = [];
  for (let L = 0; L < 3; L++) { const n = [8, 8, 6][L], tilt = [1.05, .75, .42][L], len = [.62, .56, .46][L];
    for (let k = 0; k < n; k++) parts.push(colorize(place(petalGeo(len, .34, .16, -.06), { rx: tilt, ry: k / n * Math.PI * 2 + L * .3 }), bs, wh, pk)); }
  const pod = new THREE.CylinderGeometry(.13, .08, .1, 12); pod.deleteAttribute('uv');
  parts.push(colorize(place(pod, { y: .08 }), new THREE.Color(0xc9d36a), new THREE.Color(0xe6dc6e), new THREE.Color(0xd9cf5a)));
  const lotusG = mergeGeometries(parts.map(g => { if (g.index) g = g.toNonIndexed(); return g; }));
  pads.slice(0, 9).forEach(([x, z, s]) => { const m = new THREE.Mesh(lotusG, plantMat); m.position.set(x + .25, WATER_Y + .12, z + .2); m.scale.setScalar(s * .95); m.castShadow = true; scene.add(m); });
}

// ───────── 石灯笼 + 池边香蒲 ─────────
{ const stone = new THREE.MeshStandardMaterial({ color: 0xbdb5a3, roughness: .85, flatShading: true });
  const glowM = new THREE.MeshBasicMaterial({ color: 0xffd58a });
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8, r = 12.9, x = Math.cos(a) * r, z = Math.sin(a) * r, y = H(x, z), g = new THREE.Group();
    const parts = [[new THREE.CylinderGeometry(.32, .4, .18, 6), .09], [new THREE.CylinderGeometry(.09, .12, .62, 6), .5], [new THREE.CylinderGeometry(.3, .2, .12, 6), .86],
                   [new THREE.BoxGeometry(.34, .3, .34), 1.07], [new THREE.ConeGeometry(.46, .3, 6), 1.37], [new THREE.SphereGeometry(.07, 8, 6), 1.56]];
    parts.forEach(([geo, py]) => { const m = new THREE.Mesh(geo, stone); m.position.y = py; m.castShadow = m.receiveShadow = true; g.add(m); });
    const lit = new THREE.Mesh(new THREE.BoxGeometry(.36, .16, .2), glowM); lit.position.y = 1.07; g.add(lit);
    const lit2 = lit.clone(); lit2.rotation.y = Math.PI / 2; g.add(lit2);
    g.position.set(x, y, z); g.rotation.y = -a; scene.add(g); } }
{ const reedM = addWind(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .8 }), 1.2, true);
  const parts = [];
  for (let k = 0; k < 7; k++) { const h = R(.9, 1.5), b = new THREE.PlaneGeometry(.05, h, 1, 4); b.deleteAttribute('uv'); b.translate(0, h / 2, 0);
    const p = b.attributes.position; for (let j = 0; j < p.count; j++) { const y = p.getY(j); p.setZ(j, (y / h) ** 2 * R(.1, .3)); }
    parts.push(colorize(place(b, { ry: k * .9, x: R(-.12, .12), z: R(-.12, .12) }), new THREE.Color(.25, .4, .15), new THREE.Color(.4, .6, .22), new THREE.Color(.62, .75, .35)));
    if (k < 3) { const c = new THREE.CylinderGeometry(.035, .035, .2, 6); c.deleteAttribute('uv');
      parts.push(colorize(place(c, { y: h * .92, x: R(-.1, .1), z: R(-.1, .1) }), new THREE.Color(.36, .22, .12), new THREE.Color(.42, .26, .14), new THREE.Color(.4, .25, .13))); } }
  const geo = mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g));
  const spots = []; for (let i = 0; i < 16; i++) { const a = R(0, 6.28), r = POND_R + R(-.6, .2); spots.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const im = new THREE.InstancedMesh(geo, reedM, spots.length), o = new THREE.Object3D();
  spots.forEach(([x, z], i) => { o.position.set(x, Math.max(H(x, z), WATER_Y), z); o.rotation.y = R(0, 6.28); o.scale.setScalar(R(.8, 1.3)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  scene.add(im); }

// ───────── 锦鲤 ─────────
const kois = [];
{
  const prof = []; for (let i = 0; i <= 14; i++) { const t = i / 14; prof.push(new THREE.Vector2(Math.sin(Math.PI * Math.pow(t, .8)) * .13 * (1 - t * .45), t * 1.0)); }
  for (let k = 0; k < 7; k++) {
    const body = new THREE.LatheGeometry(prof, 12); body.deleteAttribute('uv'); body.scale(1, 1, .7); body.rotateX(Math.PI / 2); body.translate(0, 0, -.5);
    const p = body.attributes.position, c = [], seed = k * 7.3, white = k % 3 === 2;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = vnoise(z * 6 + seed, x * 8 + y * 8);
      if (y < -.03) c.push(.95, .92, .88); else if (white ? n > .6 : n > .38) c.push(.98, .42, .1); else if (n < .12) c.push(.1, .1, .1); else c.push(.97, .95, .92); }
    body.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); body.computeVertexNormals();
    const fish = new THREE.Group(), bm = new THREE.Mesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4 })); fish.add(bm);
    const tailG = new THREE.BufferGeometry(); tailG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -.18, 0, .32, .18, 0, .32], 3)); tailG.computeVertexNormals();
    const tail = new THREE.Mesh(tailG, new THREE.MeshStandardMaterial({ color: 0xffb27a, side: THREE.DoubleSide, transparent: true, opacity: .85 }));
    tail.position.z = .5; fish.add(tail);
    fish.scale.setScalar(R(.8, 1.15)); scene.add(fish);
    kois.push({ fish, tail, r: R(2, POND_R - 2.2), sp: R(.18, .32) * (k % 2 ? 1 : -1), ph: R(0, 6.28), d: R(-.75, -.5), wob: R(.2, .6) });
  }
}

// ───────── 凉亭(六角攒尖, 翘角) ─────────
function pavilion(x, z, rot) {
  const grp = new THREE.Group(), y0 = H(x, z);
  const stoneM = new THREE.MeshStandardMaterial({ color: 0xcfc6b4, roughness: .9 }), redM = new THREE.MeshStandardMaterial({ color: 0xa8342a, roughness: .6 }),
        roofM = new THREE.MeshStandardMaterial({ color: 0x3f8f86, roughness: .55, flatShading: true }), goldM = new THREE.MeshStandardMaterial({ color: 0xd8b45a, metalness: .6, roughness: .35 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.7, .7, 6), stoneM); base.position.y = .35; grp.add(base);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const c = new THREE.Mesh(new THREE.CylinderGeometry(.18, .2, 3.4, 10), redM);
    c.position.set(Math.cos(a) * 3.6, 2.4, Math.sin(a) * 3.6); grp.add(c);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(.1, .5, 3.4), redM); const a2 = a + Math.PI / 6;
    if (i !== 0) { rail.position.set(Math.cos(a2) * 3.12, 1.0, Math.sin(a2) * 3.12); rail.rotation.y = -a2; grp.add(rail); } }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 3.9, .35, 6, 1, true), redM); beam.position.y = 4.1; grp.add(beam);
  const roof = new THREE.ConeGeometry(5.6, 2.8, 6, 6); const p = roof.attributes.position;
  for (let i = 0; i < p.count; i++) { const xx = p.getX(i), yy = p.getY(i), zz = p.getZ(i), r = Math.hypot(xx, zz) / 5.6;
    const a = Math.atan2(zz, xx), corner = Math.pow(Math.abs(Math.cos(a * 3)), 8);
    p.setY(i, yy - Math.sin(r * Math.PI * .5) * .6 + Math.pow(r, 3) * (.35 + corner * 1.1)); }
  roof.computeVertexNormals(); const rm = new THREE.Mesh(roof, roofM); rm.position.y = 5.5; grp.add(rm);
  const fin = new THREE.Mesh(new THREE.SphereGeometry(.28, 12, 8), goldM); fin.position.y = 7.0; grp.add(fin);
  const fin2 = new THREE.Mesh(new THREE.ConeGeometry(.12, .7, 8), goldM); fin2.position.y = 7.5; grp.add(fin2);
  grp.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  grp.position.set(x, y0, z); grp.rotation.y = rot; scene.add(grp); return grp;
}
pavilion(-30, -52, .3);

// ───────── 远山(一圈, 蓝雾) ─────────
{ const g = new THREE.CylinderGeometry(1, 1, 1, 220, 18, true); const p = g.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), v = p.getY(i) + .5;
    const ridge = 60 + 90 * fbm(a * 3 + 10, 1.3) + 50 * fbm(a * 9, 4.1) ** 2;
    const r = 1150 - v * 260, y = -20 + Math.pow(v, 1.5) * ridge * 1.6;
    p.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
    const k = v; col.push(.24 + k * .2, .36 + k * .2, .5 + k * .2); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }))); }
// 天上的云(远处一圈)
{ const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 14; i++) { const x = 40 + Math.random() * 176, y = 50 + Math.random() * 40, r = 22 + Math.random() * 34, gr = g.createRadialGradient(x, y, 2, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(.6, 'rgba(250,250,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 128); }
  const t = new THREE.CanvasTexture(c);
  for (let i = 0; i < 26; i++) { const a = R(0, 6.28), r = R(500, 900), s2 = R(160, 320);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, opacity: R(.45, .75), fog: false }));
    sp.scale.set(s2, s2 * .4, 1); sp.position.set(Math.cos(a) * r, R(260, 420), Math.sin(a) * r); scene.add(sp); } }

// ───────── 树(风格化: 树干 + 团簇树冠) ─────────
function treeGeo(kind) {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(.22, .42, 3.2, 7); trunk.deleteAttribute('uv'); trunk.translate(0, 1.6, 0);
  parts.push(colorize(trunk, new THREE.Color(0x5a3d2a), new THREE.Color(0x6b4a32), new THREE.Color(0x7a5638)));
  const blobs = kind === 'cherry' ? 7 : 6, cols = kind === 'cherry' ? [0xf2a7c0, 0xf7c4d6, 0xe98fb0] : kind === 'pine' ? [0x2f6b3a, 0x3d7d45, 0x285a32] : [0x5f9a3c, 0x78b048, 0x4e8a34];
  if (kind === 'pine') { for (let i = 0; i < 4; i++) { const c = new THREE.ConeGeometry(2.4 - i * .5, 2.4, 9); c.deleteAttribute('uv'); c.translate(0, 3.2 + i * 1.2, 0);
      parts.push(colorize(c, new THREE.Color(cols[2]), new THREE.Color(cols[0]), new THREE.Color(cols[1]))); } }
  else for (let i = 0; i < blobs + 4; i++) { const s = R(1.0, 1.8), b = new THREE.IcosahedronGeometry(s, 2); b.deleteAttribute('uv');
      { const p = b.attributes.position, sd = R(0, 99);                 // 叶团: 噪声凹凸
        for (let j = 0; j < p.count; j++) { const x = p.getX(j), y = p.getY(j), z = p.getZ(j); const d = 1 + (vnoise(x * 2.3 + sd, z * 2.3 + y * 2.3) - .5) * .5;
          p.setXYZ(j, x * d, y * d * .9, z * d); } b.computeVertexNormals(); }
      b.translate(R(-1.4, 1.4), 4 + R(-.6, 1.4), R(-1.4, 1.4)); const c = new THREE.Color(cols[i % 3]);
      colorize(b, c.clone().multiplyScalar(.5), c, c.clone().lerp(new THREE.Color(1, 1, .85), .4));
      { const p = b.attributes.position, cl = b.attributes.color, sd = R(0, 99);   // 叶团深浅斑驳
        for (let j = 0; j < p.count; j++) { const k = .78 + vnoise(p.getX(j) * 3.1 + sd, p.getZ(j) * 3.1 + p.getY(j) * 3.1) * .45;
          cl.setXYZ(j, cl.getX(j) * k, cl.getY(j) * k, cl.getZ(j) * k); } }
      parts.push(b); }
  return mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g));
}
{
  const treeMat = addWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), .12);
  const kinds = { round: [], cherry: [], pine: [] };
  for (let i = 0; i < Math.floor(420 * (MOBILE ? .6 : 1)); i++) { const a = R(0, 6.28), r = 80 + Math.pow(R(0, 1), 1.6) * 150; const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x + 30) < 9 && Math.abs(z + 52) < 9) continue;
    kinds[r < 105 && rnd() < .3 ? 'cherry' : (r > 120 && rnd() < .45 ? 'pine' : 'round')].push([x, z, R(1.5, 2.6) * (r > 120 ? 1.2 : 1)]); }
  [[-20, -48], [-40, -45], [-38, -60], [52, -30], [60, 10], [-58, 30], [30, 62], [-12, -60], [58, 38], [-64, -8]].forEach(([x, z]) => kinds.cherry.push([x, z, R(1.4, 1.9)]));
  for (const [k, list] of Object.entries(kinds)) { const g = treeGeo(k), im = new THREE.InstancedMesh(g, treeMat, list.length), o = new THREE.Object3D();
    list.forEach(([x, z, s], i) => { o.position.set(x, H(x, z) - .2, z); o.rotation.y = R(0, 6.28); o.scale.set(s, s * R(.9, 1.2), s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.castShadow = true; im.receiveShadow = true; scene.add(im); }
}
// 栅栏
{ const wood = new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: .9 });
  const post = new THREE.BoxGeometry(.18, 1.1, .18), rail = new THREE.BoxGeometry(.08, .1, 1);
  const pts = []; for (let a = 0; a < Math.PI * 2; a += .045) { let gate = false; for (const p of PATH_ANG) if (Math.abs(((a - p + 9.42) % 6.283) - 3.1416) < .03) gate = true; if (!gate) pts.push(a); }
  const ip = new THREE.InstancedMesh(post, wood, pts.length), ir = new THREE.InstancedMesh(rail, wood, pts.length * 2), o = new THREE.Object3D();
  pts.forEach((a, i) => { const x = Math.cos(a) * RING.fence, z = Math.sin(a) * RING.fence, y = H(x, z);
    o.position.set(x, y + .55, z); o.rotation.set(0, -a, 0); o.scale.set(1, 1, 1); o.updateMatrix(); ip.setMatrixAt(i, o.matrix);
    for (let j = 0; j < 2; j++) { const a2 = a + .0225; o.position.set(Math.cos(a2) * RING.fence, y + .45 + j * .4, Math.sin(a2) * RING.fence);
      o.rotation.set(0, -a2, 0); o.scale.set(1, 1, RING.fence * .045 * 1.02); o.updateMatrix(); ir.setMatrixAt(i * 2 + j, o.matrix); } });
  ip.castShadow = ir.castShadow = true; scene.add(ip, ir); }

// ───────── 程序化 3D 花 ─────────
const C = h => new THREE.Color(h);
function flowerGeo(spec) {
  const cols = (spec.colors || ['#f39ab4', '#f6c2d0', '#ffffff']).map(C);
  const sat = c => { const hsl = {}; c.getHSL(hsl); return hsl.s * (1 - Math.abs(hsl.l - .55)); };
  const sorted = [...cols].sort((a, b) => sat(b) - sat(a));
  const main = sorted[0], light = sorted[1].clone().lerp(new THREE.Color(1, 1, 1), .2), deep = main.clone().multiplyScalar(.62);
  const leafC = C(spec.leaf || '#4f8a3c'); { const hsl = {}; leafC.getHSL(hsl); if (hsl.s < .25 || hsl.l > .7) leafC.setHSL(.29, .45, .36); }
  const parts = [], kind = spec.kind || 'daisy';
  const H0 = .58 * { spike: 1.05, lily: .95, bell: .85, cup: .75, rose: .8, ball: .8, daisy: .7, star: .55 }[kind] * (spec.ratio > 1.4 ? 1.15 : spec.ratio < .8 ? .85 : 1);   // 茎短花大: 成丛高度到膝~腰
  const stem = new THREE.CylinderGeometry(.018, .028, H0, 5); stem.deleteAttribute('uv'); stem.translate(0, H0 / 2, 0);
  parts.push(colorize(stem, leafC.clone().multiplyScalar(.7), leafC, leafC));
  for (let i = 0; i < 3; i++) parts.push(colorize(place(petalGeo(.3, .11, .08, .12), { y: .03 + i * .07, rx: 1.05, ry: i * 2.2 + .4 }), leafC.clone().multiplyScalar(.6), leafC, leafC.clone().lerp(new THREE.Color(1, 1, .8), .15)));
  const top = H0, P = (g, o) => parts.push(colorize(place(g, o), deep, main, light));
  if (kind === 'daisy' || kind === 'star') {
    const heads = kind === 'star' ? 4 : (spec.ratio < .9 ? 3 : 2);
    for (let h = 0; h < heads; h++) { const hy = top - h * .12, hx = h ? R(-.12, .12) : 0, hz = h ? R(-.12, .12) : 0, sc = h ? .7 : 1, n = kind === 'star' ? 5 : 14;
      for (let k = 0; k < n; k++) P(petalGeo(.2 * sc, .07 * sc * (kind === 'star' ? 1.6 : 1), .02, -.02), { x: hx, y: hy, z: hz, rx: 1.45, ry: k / n * 6.283 });
      const d = new THREE.SphereGeometry(.05 * sc, 8, 6); d.deleteAttribute('uv'); d.scale(1, .5, 1);
      parts.push(colorize(place(d, { x: hx, y: hy + .01, z: hz }), new THREE.Color(.55, .4, .1), new THREE.Color(.9, .7, .15), new THREE.Color(.95, .8, .3))); }
  } else if (kind === 'rose') {
    for (let L = 0; L < 4; L++) { const n = 5 + L, tilt = [.25, .55, .9, 1.25][L], len = [.11, .14, .17, .19][L];
      for (let k = 0; k < n; k++) P(petalGeo(len, .14, .09, -.03), { y: top - .03, rx: tilt, ry: k / n * 6.283 + L * .7 }); }
  } else if (kind === 'cup') {
    for (let k = 0; k < 6; k++) P(petalGeo(.2, .13, .1, .015), { y: top - .04, rx: .22 + (k % 2) * .1, ry: k / 6 * 6.283 });
  } else if (kind === 'lily') {
    for (let k = 0; k < 6; k++) P(petalGeo(.26, .1, .05, .1), { y: top - .02, rx: .85, ry: k / 6 * 6.283 });
    for (let k = 0; k < 5; k++) { const s = new THREE.CylinderGeometry(.004, .004, .16, 3); s.deleteAttribute('uv'); s.translate(0, .08, 0);
      parts.push(colorize(place(s, { y: top, rx: .35, ry: k * 1.26 }), new THREE.Color(.9, .85, .4), new THREE.Color(.9, .7, .2), new THREE.Color(.6, .3, .1))); }
  } else if (kind === 'bell') {
    for (let k = 0; k < 6; k++) { const by = top - .05 - k * .08, bx = .06 + k * .015;
      const b = new THREE.ConeGeometry(.045, .07, 8, 1, true); b.deleteAttribute('uv'); P(b, { x: bx * Math.cos(k), y: by, z: bx * Math.sin(k), rx: Math.PI }); }
  } else if (kind === 'spike') {
    for (let k = 0; k < 26; k++) { const t = k / 26, by = top - .4 + t * .45, rr = .055 * (1 - t * .6);
      const s = new THREE.IcosahedronGeometry(.032 * (1 - t * .4), 0); s.deleteAttribute('uv'); P(s, { x: Math.cos(k * 2.4) * rr, y: by, z: Math.sin(k * 2.4) * rr }); }
  } else { // ball: 绣球
    const nb = 46; for (let k = 0; k < nb; k++) { const phi = Math.acos(1 - k / nb * 1.35), th = k * 2.4, rr = .17 * (1 + (hash(k, 3) - .5) * .25);
      const fl = new THREE.CircleGeometry(.06, 4); fl.deleteAttribute('uv'); const nx = Math.sin(phi) * Math.cos(th), ny = Math.cos(phi), nz = Math.sin(phi) * Math.sin(th);
      const g = fl.clone(); g.lookAt(new THREE.Vector3(nx, ny, nz)); g.translate(nx * rr, top - .05 + ny * rr, nz * rr); P(g, {}); }
  }
  return mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)));
}
const flowerMat = addWind(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .62 }), 1.0);
const bushPts = [];
const lodCache = {};                                        // 主景株: 原画转 3D 的低面数模型, 实例化
function featured(spec, pts, height) {
  if (!spec.lod || !pts.length) return;
  const go = gl => { let mesh = null; gl.scene.updateMatrixWorld(true); gl.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; }); if (!mesh) return;
    const g = mesh.geometry.clone(); g.applyMatrix4(mesh.matrixWorld); g.computeBoundingBox();
    const b = g.boundingBox, k = height / (b.max.y - b.min.y); g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(k, k, k);
    const m = mesh.material.clone(); m.side = THREE.DoubleSide; m.roughness = .7; m.metalness = 0;
    const im = new THREE.InstancedMesh(g, m, pts.length), o = new THREE.Object3D();
    pts.forEach(([x, z, s], i) => { o.position.set(x, H(x, z), z); o.rotation.set(0, R(0, 6.28), 0); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.castShadow = true; im.receiveShadow = true; im.userData.name = spec.name; scene.add(im); pickables.push(im); };
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  lodPending.push({ cx, cz, load: () => (lodCache[spec.lod] ||= new Promise(r => loader.load(spec.lod, r, undefined, () => r(null)))).then(gl => gl && go(gl)) });
}
const lodPending = [];                                      // 按距离加载: 走到 45 米内才下载该花坛的 3D 主景株
let lodBusy = 0;
function lodTick() { if (lodBusy >= (MOBILE ? 2 : 5)) return;
  for (let i = lodPending.length - 1; i >= 0; i--) { const e = lodPending[i];
    if (Math.hypot(e.cx - ST.pos.x, e.cz - ST.pos.z) < 45 || (ST.pos.y > 30 && !MOBILE)) { lodPending.splice(i, 1); lodBusy++; e.load().finally(() => lodBusy--); if (lodBusy >= (MOBILE ? 2 : 5)) return; } } }                                        // 花丛底下的叶团(最后统一建一个实例网格)
function plantBed(spec, pts, scale = 1) {
  if (!pts.length) return;
  const im = new THREE.InstancedMesh(flowerGeo(spec), flowerMat, pts.length), o = new THREE.Object3D(), cc = new THREE.Color();
  pts.forEach(([x, z, s], i) => { const sc = s * scale * R(.8, 1.2);
    o.position.set(x, H(x, z) + R(.05, .18), z); o.rotation.set(R(-.12, .12), R(0, 6.28), R(-.12, .12)); o.scale.setScalar(sc); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    const b = R(.86, 1.12); im.setColorAt(i, cc.setRGB(b, b, b));
    if (i % 3 === 0) bushPts.push([x + R(-.2, .2), z + R(-.2, .2), sc * R(.5, .75)]); });
  im.castShadow = !MOBILE; im.receiveShadow = true; im.userData.name = spec.name; scene.add(im); pickables.push(im);
}
function buildBushes() {
  if (!bushPts.length) return;
  const g = new THREE.IcosahedronGeometry(.5, 1); g.deleteAttribute('uv');
  { const p = g.attributes.position, c = [];
    for (let j = 0; j < p.count; j++) { const x = p.getX(j), y = p.getY(j), z = p.getZ(j), d = 1 + (vnoise(x * 4, z * 4 + y * 4) - .5) * .7;
      p.setXYZ(j, x * d, Math.max(-.05, y * d * .55), z * d); const k = .7 + (y + .5) * .5 + (vnoise(x * 7, z * 7) - .5) * .25; c.push(.2 * k, .42 * k, .14 * k); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); }
  const im = new THREE.InstancedMesh(g, addWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), .4), bushPts.length), o = new THREE.Object3D();
  bushPts.forEach(([x, z, s], i) => { o.position.set(x, H(x, z), z); o.rotation.y = R(0, 6.28); o.scale.set(s * R(.9, 1.4), s, s * R(.9, 1.4)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.receiveShadow = true; scene.add(im);
}
const pickables = [];

// ───────── 按品级布局 ─────────
const TIER = { 仙: 5, 华: 4, 珍: 3, 普: 2, 凡: 1 };
const FL = CFG.flowers.slice().sort((a, b) => (TIER[b.tier] - TIER[a.tier]) || (b.level - a.level));
const xian = FL.filter(f => f.tier === '仙'), hua = FL.filter(f => f.tier === '华'), zhen = FL.filter(f => f.tier === '珍'), pufan = FL.filter(f => f.tier === '普' || f.tier === '凡');
const hueOf = f => { const c = C((f.colors || ['#ccc'])[0]); const h = {}; c.getHSL(h); return h.h; };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), texLoader = new THREE.TextureLoader();
const exhibits = [];
function pedestal(x, z, r = 1.1, hgt = .8) {
  const g = new THREE.Group(), y = H(x, z);
  const m1 = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.15, hgt, 8), new THREE.MeshStandardMaterial({ color: 0xe8e0cf, roughness: .6 }));
  m1.position.y = hgt / 2; const m2 = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.05, r * 1.05, .1, 8), new THREE.MeshStandardMaterial({ color: 0xc9a75a, metalness: .5, roughness: .4 }));
  m2.position.y = hgt; g.add(m1, m2); g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  g.position.set(x, y, z); scene.add(g); return y + hgt + .05;
}
function exhibit(f, x, z, size, ped) {
  const y = ped ? pedestal(x, z, size * .45, .7) : H(x, z);
  const holder = new THREE.Group(); holder.position.set(x, y, z); holder.lookAt(0, y, 0); scene.add(holder);
  holder.userData.name = f.name; holder.userData.tier = f.tier; holder.userData.size = size; exhibits.push(holder);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(size * .7, 32), new THREE.MeshBasicMaterial({ color: f.tier === '仙' ? 0xffe2a0 : 0xfff0f4, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = .02; holder.add(glow);
  const billboard = () => texLoader.load(f.img, t => { t.colorSpace = THREE.SRGBColorSpace;
    const k = t.image.width / t.image.height, sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, alphaTest: .1 }));
    sp.center.set(.5, .03); sp.scale.set(size * k, size, 1); holder.add(sp); pickables.push(sp); sp.userData.name = f.name; });
  if (f.card) {                                              // 仙品画屏: 红木框 + 屏檐 + 原画屏心(微微自发光)
    const W = size * 1.1, Hh = W * 307 / 560, y0 = .45;
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a2a20, roughness: .5 }), gold = new THREE.MeshStandardMaterial({ color: 0xd8b45a, metalness: .6, roughness: .35 });
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; holder.add(m); return m; };
    add(new THREE.BoxGeometry(W + .3, .12, .16), wood, 0, y0 - .06, 0); add(new THREE.BoxGeometry(W + .3, .12, .16), wood, 0, y0 + Hh + .06, 0);
    add(new THREE.BoxGeometry(.14, Hh + .3, .16), wood, -W / 2 - .08, y0 + Hh / 2, 0); add(new THREE.BoxGeometry(.14, Hh + .3, .16), wood, W / 2 + .08, y0 + Hh / 2, 0);
    add(new THREE.BoxGeometry(W + .06, .03, .17), gold, 0, y0 + .005, 0); add(new THREE.BoxGeometry(W + .06, .03, .17), gold, 0, y0 + Hh - .005, 0);
    for (const sx of [-1, 1]) { add(new THREE.CylinderGeometry(.06, .07, y0, 8), wood, sx * (W / 2 + .08), y0 / 2, 0);
      add(new THREE.BoxGeometry(.5, .08, .5), wood, sx * (W / 2 + .08), .04, 0); }
    const eave = new THREE.CylinderGeometry(.22, .22, W + .7, 16, 1, false, 0, Math.PI); eave.rotateZ(Math.PI / 2);
    const em = add(eave, new THREE.MeshStandardMaterial({ color: 0x3f8f86, roughness: .5, side: THREE.DoubleSide }), 0, y0 + Hh + .14, 0); em.scale.set(1, .55, 1.4);
    add(new THREE.SphereGeometry(.09, 12, 8), gold, 0, y0 + Hh + .32, 0);
    for (const sx of [-1, 1]) { const tip = add(new THREE.ConeGeometry(.06, .3, 6), gold, sx * (W / 2 + .38), y0 + Hh + .2, 0); tip.rotation.z = -sx * .9; }
    texLoader.load(f.card, t => { t.colorSpace = THREE.SRGBColorSpace;
      const pm = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .32, roughness: .6, side: THREE.DoubleSide });
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(W, Hh), pm); panel.position.set(0, y0 + Hh / 2, 0); panel.userData.name = f.name;
      holder.add(panel); pickables.push(panel); });
    holder.userData.size = y0 + Hh + .3;
  } else if (f.model) loader.load(f.model, gl => { const m = gl.scene; const b = new THREE.Box3().setFromObject(m), s = new THREE.Vector3(); b.getSize(s);
      const k = size / Math.max(s.y, s.x * .8, s.z * .8); m.scale.setScalar(k); b.setFromObject(m); m.position.y -= b.min.y;
      m.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.material) { o.material.roughness = .7; o.material.metalness = 0; o.material.side = THREE.DoubleSide; } o.userData.name = f.name; pickables.push(o); } });
      holder.add(m); }, undefined, billboard);
  else if (f.img) billboard();
}
// 仙品: 环池展台
xian.forEach((f, i) => { const a = i / xian.length * Math.PI * 2 + .2; exhibit(f, Math.cos(a) * RING.xian, Math.sin(a) * RING.xian, 2.6, true); });
// 华品: 两排交错 + 低台
hua.forEach((f, i) => { const a = i / hua.length * Math.PI * 2 + .05, r = i % 2 ? RING.hua0 + 1.2 : RING.hua1 - 2.3;
  const x = Math.cos(a) * r, z = Math.sin(a) * r; if (onPath(x, z)) { const a2 = a + .06; exhibit(f, Math.cos(a2) * r, Math.sin(a2) * r, 1.9, true); } else exhibit(f, x, z, 1.9, true); });
// 华品带里的空隙: 用珍品里饱和度高的花做花境边(低矮)
// 珍品: 按色相排成环形渐变的花坛, 高的花靠外
{ const list = zhen.slice().sort((a, b) => hueOf(a) - hueOf(b)); const n = list.length; const per = Math.floor(70 * Q) + 18;
  list.forEach((f, i) => { const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, pts = [];
    const tall = ['spike', 'lily', 'bell'].includes(f.kind);
    for (let k = 0; k < per * 3 && pts.length < per; k++) { const a = R(a0, a1), t = tall ? Math.sqrt(R(.35, 1)) : Math.pow(R(0, 1), 1.4);
      const r = RING.zhen0 + t * (RING.zhen1 - RING.zhen0); const x = Math.cos(a) * r, z = Math.sin(a) * r; if (!onPath(x, z)) pts.push([x, z, R(.85, 1.15)]); }
    plantBed(f, pts, 1.75);
    featured(f, pts.filter((_, j) => j % Math.max(1, Math.floor(pts.length / 4)) === 0).slice(0, 4).map(([x, z]) => [x, z, R(.9, 1.15)]), tall ? 1.15 : .9); });
  // 华品间隙也种一圈低矮珍品花做花境
  const border = list.filter(f => !['spike', 'lily'].includes(f.kind));
  border.forEach((f, i) => { const pts = []; const a0 = i / border.length * Math.PI * 2, a1 = (i + 1) / border.length * Math.PI * 2;
    for (let k = 0; k < 40 * Q + 8; k++) { const a = R(a0, a1), r = R(RING.hua0 - .5, RING.hua1 + .5), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (onPath(x, z) || exhibits.some(e => Math.hypot(e.position.x - x, e.position.z - z) < 1.4)) continue; pts.push([x, z, R(.7, .95)]); }
    plantBed(f, pts, 1.45); }); }
// 普/凡品: 大片花田(按噪声分区成大色块)
{ const list = pufan.slice(); const drifts = []; for (let i = 0; i < Math.min(list.length, 46); i++) { const a = R(0, 6.28), r = R(RING.mead0 + 2, RING.mead1 + 6); drifts.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, f: list[i], pts: [] }); }
  const N = Math.floor(9000 * Q);
  for (let k = 0; k < N; k++) { const a = R(0, 6.28), r = Math.sqrt(R(RING.mead0 ** 2, RING.mead1 ** 2)); const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (onPath(x, z)) continue; const jx = x + (fbm(x * .07, z * .07) - .5) * 14, jz = z + (fbm(z * .07 + 9, x * .07) - .5) * 14;
    let best = null, bd = 1e9; for (const d of drifts) { const dd = (d.x - jx) ** 2 + (d.z - jz) ** 2; if (dd < bd) { bd = dd; best = d; } }
    if (rnd() < .85) best.pts.push([x, z, R(.75, 1.05)]); }
  drifts.forEach(d => { plantBed(d.f, d.pts, 1.5); featured(d.f, d.pts.slice(0, 2).map(([x, z]) => [x, z, R(.9, 1.1)]), .85); }); }
buildBushes();

// ───────── 蝴蝶 ─────────
const butterflies = [];
function wingTex(hue) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(10, 32, 2, 10, 32, 54); gr.addColorStop(0, `hsl(${hue},80%,35%)`); gr.addColorStop(.6, `hsl(${hue},90%,62%)`); gr.addColorStop(1, `hsl(${hue + 20},90%,80%)`);
  g.fillStyle = gr; g.beginPath(); g.moveTo(4, 32); g.bezierCurveTo(20, -6, 66, 0, 58, 26); g.bezierCurveTo(54, 34, 40, 34, 30, 33); g.bezierCurveTo(52, 40, 52, 64, 30, 60); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(46, 16, 4, 0, 7); g.fill(); g.strokeStyle = 'rgba(40,20,10,.7)'; g.lineWidth = 2; g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
for (let i = 0; i < Math.floor(46 * (MOBILE ? .6 : 1)); i++) {
  const hue = [30, 45, 200, 280, 320, 190, 10][i % 7], tex = wingTex(hue), m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: .2, side: THREE.DoubleSide, roughness: .6 });
  const b = new THREE.Group(), wl = new THREE.Mesh(new THREE.PlaneGeometry(.22, .22), m), wr = wl.clone();
  wl.geometry = wl.geometry.clone().translate(.11, 0, 0); wr.geometry = wl.geometry.clone(); wr.scale.x = -1;
  const pivL = new THREE.Group(), pivR = new THREE.Group(); pivL.add(wl); pivR.add(wr); pivL.rotation.x = pivR.rotation.x = -Math.PI / 2; b.add(pivL, pivR);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.012, .12, 2, 4), new THREE.MeshStandardMaterial({ color: 0x2a1d14 })); body.rotation.x = Math.PI / 2; b.add(body);
  const a = R(0, 6.28), r = R(13, 60); b.position.set(Math.cos(a) * r, 1, Math.sin(a) * r); scene.add(b);
  butterflies.push({ b, pivL, pivR, cx: b.position.x, cz: b.position.z, ph: R(0, 99), sp: R(.6, 1.2), rad: R(2, 6), fl: R(9, 14) });
}
// ───────── 飞鸟(成群盘旋) ─────────
const birds = [];
{ const wingG = new THREE.BufferGeometry(); wingG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.25, 0, 0, .25, 1.1, 0, .05], 3)); wingG.computeVertexNormals();
  const bm = new THREE.MeshStandardMaterial({ color: 0x3a3a44, side: THREE.DoubleSide, roughness: .8 });
  for (let f = 0; f < 3; f++) { const cx = R(-60, 60), cz = R(-60, 60), cy = R(32, 55), rad = R(45, 90), sp = R(.05, .09) * (f % 2 ? 1 : -1);
    for (let i = 0; i < 7; i++) { const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.CapsuleGeometry(.12, .5, 2, 6), bm); body.rotation.x = Math.PI / 2; g.add(body);
      const L = new THREE.Mesh(wingG, bm), Rr = new THREE.Mesh(wingG, bm); Rr.scale.x = -1; g.add(L, Rr); scene.add(g);
      birds.push({ g, L, R: Rr, cx, cz, cy, rad, sp, ph: f * 2 + i * .09, off: new THREE.Vector3(i % 2 ? i * .9 : -i * .9, R(-.5, .5), i * 1.1), fp: R(0, 6) }); } } }

// ───────── 云(高空) ─────────
const clouds = [];
{ const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 9; i++) { const x = 30 + Math.random() * 68, y = 44 + Math.random() * 40, r = 18 + Math.random() * 26, gr = g.createRadialGradient(x, y, 2, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  const t = new THREE.CanvasTexture(c);
  for (let i = 0; i < 120; i++) { const m = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, opacity: R(.55, .85), fog: false });
    const s = new THREE.Sprite(m), sc = R(30, 70); s.scale.set(sc, sc * .55, 1); const a = R(0, 6.28), r = R(18, 160);
    s.position.set(Math.cos(a) * r, R(70, 170), Math.sin(a) * r); scene.add(s); clouds.push(s); } }

// ───────── 人物 ─────────
const hero = new THREE.Group(); scene.add(hero);
const heroBody = new THREE.Group(); hero.add(heroBody);
const HERO_H = 1.75;
const HERO_MOVE = { value: 0 };
let heroLoaded = false;
function heroSpirit() {                                    // 还没有形象的成员: 发光「花灵」(光球 + 花瓣环绕)
  const core = new THREE.Mesh(new THREE.SphereGeometry(.28, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff2c4 }));
  core.position.y = 1.1; heroBody.add(core);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(.5, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffc8de, transparent: true, opacity: .35, depthWrite: false }));
  halo.position.y = 1.1; heroBody.add(halo);
  for (let i = 0; i < 6; i++) { const pt = new THREE.Mesh(new THREE.CircleGeometry(.1, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(.92 + i * .02, .7, .78), side: THREE.DoubleSide }));
    pt.userData.spin = i; heroBody.add(pt); }
  heroBody.userData.spirit = true; heroLoaded = true; }
function heroBillboard() { if (!CFG.hero_img) return heroSpirit(); texLoader.load(CFG.hero_img, t => { t.colorSpace = THREE.SRGBColorSpace; const k = t.image.width / t.image.height;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(HERO_H * k, HERO_H), new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: .1, side: THREE.DoubleSide }));
  m.position.y = HERO_H / 2; m.castShadow = true; m.userData.billboard = true; heroBody.add(m); heroLoaded = true; }); }
if (CFG.hero_model) loader.load(CFG.hero_model, gl => { const m = gl.scene; const b = new THREE.Box3().setFromObject(m), s = new THREE.Vector3(); b.getSize(s);
    m.scale.setScalar(HERO_H / s.y); b.setFromObject(m); m.position.y -= b.min.y; const c = new THREE.Vector3(); b.getCenter(c); m.position.x -= c.x; m.position.z -= c.z;
    m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) { o.material.roughness = .75; o.material.metalness = 0;
      o.material.side = THREE.DoubleSide;
      o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox;            // 衣袂飘动: 越往下摆幅越大, 走/飞时更大
      o.material.onBeforeCompile = sh => { sh.uniforms.uTime = WIND.time; sh.uniforms.uMove = HERO_MOVE;
        sh.uniforms.uY0 = { value: bb.min.y }; sh.uniforms.uY1 = { value: bb.max.y };
        sh.vertexShader = 'uniform float uTime, uMove, uY0, uY1;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          float hk = 1. - clamp((position.y - uY0) / (uY1 - uY0), 0., 1.); float amp = (.012 + .05 * uMove) * hk * hk * (uY1 - uY0);
          transformed.x += sin(uTime * (2.2 + 3. * uMove) + position.y * 9. + position.z * 4.) * amp;
          transformed.z -= (.5 + .5 * sin(uTime * 3.1 + position.y * 7.)) * amp * (.4 + 1.6 * uMove);`); }; } } });
    m.rotation.y = CFG.hero_model_rot || 0; heroBody.add(m); heroLoaded = true; }, undefined, heroBillboard);
else heroBillboard();
const plate = document.createElement('div');                // 头顶名牌(魔兽式)
plate.style.cssText = 'position:fixed;left:0;top:0;z-index:4;pointer-events:none;text-align:center;font:700 15px "Songti SC","STSong",serif;color:#ffe38a;' +
  'text-shadow:0 0 3px #000,0 1px 2px #000;white-space:nowrap;transform:translate(-50%,-100%);opacity:0;transition:opacity .6s';
plate.innerHTML = `${CFG.name}<div style="font-size:11px;color:#bfe8ff;font-weight:400">〈In-N-Out〉</div>`; document.body.appendChild(plate);
const exLabel = document.createElement('div');              // 靠近展台时浮出展品名
exLabel.style.cssText = plate.style.cssText.replace('#ffe38a', '#fff4d6'); document.body.appendChild(exLabel);
const ripples = [];                                          // 踏水涟漪
for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; scene.add(m); ripples.push({ m, t: i / 4 }); }
const heroShadow = new THREE.Mesh(new THREE.CircleGeometry(.6, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .25, depthWrite: false }));
heroShadow.rotation.x = -Math.PI / 2; scene.add(heroShadow);
// 飞行时脚下花瓣光尾
const trail = []; { const g = new THREE.PlaneGeometry(.12, .12); for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(.95, .7, .8), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  scene.add(m); trail.push({ m, life: 0, v: new THREE.Vector3() }); } }

// 空气里飘的花粉/花瓣(围绕人物一定范围, 循环)
const pollen = (() => { const N = MOBILE ? 250 : 600, g = new THREE.BufferGeometry(), p = new Float32Array(N * 3), c = new Float32Array(N * 3), seed = [];
  for (let i = 0; i < N; i++) { p.set([R(-25, 25), R(.3, 7), R(-25, 25)], i * 3); const col = new THREE.Color().setHSL(R(0, 1) < .5 ? R(.9, 1) : R(.12, .16), .7, .85); c.set([col.r, col.g, col.b], i * 3); seed.push(R(0, 99)); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: .12, map: new THREE.CanvasTexture(cv), vertexColors: true, transparent: true, depthWrite: false, opacity: .85 }));
  scene.add(pts); return { pts, seed, N }; })();

// ───────── 状态 / 输入 ─────────
const ST = { mode: 'intro', t0: 0, fly: true, pos: new THREE.Vector3(0, 220, 0), vel: new THREE.Vector3(), face: 0, yaw: 0, pitch: .35, dist: 7, landed: false };
const keys = {};
addEventListener('keydown', e => { const k = e.key.toLowerCase(); keys[k] = true; if (k === ' ' && ST.mode === 'free' && !ST.fly) takeoff(); if (k === 'l' && ST.fly) ST.wantLand = true; });
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
function takeoff() { ST.fly = true; ST.vel.y = 5; ui.fly.textContent = '降落'; }
const ui = { fly: document.getElementById('btnFly'), up: document.getElementById('btnUp'), down: document.getElementById('btnDown'), name: document.getElementById('name'), hint: document.getElementById('hint') };
ui.fly.onclick = () => { if (ST.mode !== 'free') return; if (ST.fly) ST.wantLand = true; else takeoff(); };
for (const [el, k] of [[ui.up, 'pad_up'], [ui.down, 'pad_down']]) { el.addEventListener('pointerdown', e => { e.preventDefault(); keys[k] = true; });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => keys[k] = false); }
// 摇杆(左下) + 视角拖动(其余区域)
const joy = { id: null, x: 0, y: 0, dx: 0, dy: 0 }, joyEl = document.getElementById('joy'), knob = document.getElementById('knob');
const drag = new Map(); let pinch = 0, dist0 = 7, tapMove = 0;
renderer.domElement.addEventListener('pointerdown', e => {
  if (MOBILE && e.clientX < innerWidth * .45 && e.clientY > innerHeight * .45 && joy.id === null) { joy.id = e.pointerId; joy.x = e.clientX; joy.y = e.clientY;
    joyEl.style.left = (e.clientX - 60) + 'px'; joyEl.style.top = (e.clientY - 60) + 'px'; joyEl.style.opacity = 1; return; }
  drag.set(e.pointerId, { x: e.clientX, y: e.clientY }); tapMove = 0;
  if (drag.size === 2) { const [a, b] = [...drag.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); dist0 = ST.dist; } });
renderer.domElement.addEventListener('pointermove', e => {
  if (e.pointerId === joy.id) { let dx = e.clientX - joy.x, dy = e.clientY - joy.y; const l = Math.hypot(dx, dy); if (l > 50) { dx *= 50 / l; dy *= 50 / l; }
    joy.dx = dx / 50; joy.dy = dy / 50; knob.style.transform = `translate(${dx}px,${dy}px)`; return; }
  const p = drag.get(e.pointerId); if (!p) return;
  if (drag.size === 1 && ST.mode === 'free') { const dx = e.clientX - p.x, dy = e.clientY - p.y; tapMove += Math.abs(dx) + Math.abs(dy);
    ST.yaw -= dx * .0055; ST.pitch = Math.min(1.3, Math.max(-.15, ST.pitch + dy * .004)); }
  p.x = e.clientX; p.y = e.clientY;
  if (drag.size === 2 && pinch) { const [a, b] = [...drag.values()]; ST.dist = Math.min(30, Math.max(2.5, dist0 * pinch / Math.hypot(a.x - b.x, a.y - b.y))); } });
const endPtr = e => { if (e.pointerId === joy.id) { joy.id = null; joy.dx = joy.dy = 0; knob.style.transform = ''; joyEl.style.opacity = MOBILE ? .5 : 0; return; }
  const tap = drag.size === 1 && tapMove < 6; drag.delete(e.pointerId); if (drag.size < 2) pinch = 0; if (tap) pick(e); };
renderer.domElement.addEventListener('pointerup', endPtr); renderer.domElement.addEventListener('pointercancel', endPtr);
addEventListener('wheel', e => { ST.dist = Math.min(30, Math.max(2.5, ST.dist * (1 + e.deltaY * .001))); }, { passive: true });
const ray = new THREE.Raycaster(); let nameT = 0;
function pick(e) { if (ST.mode !== 'free') return; ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1), camera);
  const h = ray.intersectObjects(pickables, false)[0]; if (!h) return; let o = h.object, nm = o.userData.name; while (!nm && o.parent) { o = o.parent; nm = o.userData.name; }
  if (!nm) return; ui.name.textContent = nm; ui.name.style.left = (e.clientX + 10) + 'px'; ui.name.style.top = (e.clientY - 26) + 'px'; ui.name.style.opacity = 1; nameT = performance.now(); }

// ───────── 小地图(魔兽式, 右上) ─────────
const mini = (() => { const S2 = MOBILE ? 96 : 140, c = document.createElement('canvas'); c.width = c.height = S2 * 2;
  c.style.cssText = `position:fixed;right:12px;top:50px;width:${S2}px;height:${S2}px;border-radius:50%;z-index:5;border:3px solid #c4a15a;` +
    'box-shadow:0 0 0 2px #3b3230,0 4px 12px #0006;opacity:0;transition:opacity 1s;background:#7fae5a'; document.body.appendChild(c);
  const bg = document.createElement('canvas'); bg.width = bg.height = 512; const g = bg.getContext('2d'), sc = 512 / (RING.fence * 2 + 10), cx = 256;
  g.fillStyle = '#7fae5a'; g.fillRect(0, 0, 512, 512);
  const ring = (r0, r1, col) => { g.beginPath(); g.arc(cx, cx, r1 * sc, 0, 7); g.arc(cx, cx, r0 * sc, 0, 7, true); g.fillStyle = col; g.fill(); };
  ring(RING.mead0, RING.mead1, '#a7c86a'); ring(RING.zhen0, RING.zhen1, '#d99ab8'); ring(RING.hua0, RING.hua1, '#c7a0e0');
  ring(RING.road0, RING.road1, '#e8dcc0'); ring(RING.path0, RING.path1, '#e8dcc0');
  g.strokeStyle = '#e8dcc0'; g.lineWidth = 2.6 * sc; for (const a of PATH_ANG) { g.beginPath(); g.moveTo(cx + Math.cos(a) * 11 * sc, cx + Math.sin(a) * 11 * sc); g.lineTo(cx + Math.cos(a) * RING.fence * sc, cx + Math.sin(a) * RING.fence * sc); g.stroke(); }
  g.beginPath(); g.arc(cx, cx, POND_R * sc, 0, 7); g.fillStyle = '#4fa3c7'; g.fill();
  g.strokeStyle = '#8a6440'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cx, RING.fence * sc, 0, 7); g.stroke();
  const ctx = c.getContext('2d');
  return { c, draw() { const R2 = S2 * 2, z = R2 / (60 * 2);                 // 以人物为中心, 显示半径 60 米
      ctx.save(); ctx.clearRect(0, 0, R2, R2); ctx.beginPath(); ctx.arc(R2 / 2, R2 / 2, R2 / 2, 0, 7); ctx.clip();
      ctx.fillStyle = '#5f8f45'; ctx.fillRect(0, 0, R2, R2);
      ctx.translate(R2 / 2, R2 / 2); ctx.rotate(ST.yaw); const k = z / sc; ctx.scale(k, k); ctx.translate(-cx - ST.pos.x * sc, -cx - ST.pos.z * sc);
      ctx.drawImage(bg, 0, 0);
      ctx.fillStyle = '#ffd35a'; for (const e of exhibits) { ctx.beginPath(); ctx.arc(cx + e.position.x * sc, cx + e.position.z * sc, (e.userData.tier === '仙' ? 1.4 : 1) * sc, 0, 7); ctx.fill(); }
      ctx.restore();
      ctx.save(); ctx.translate(R2 / 2, R2 / 2); ctx.rotate(ST.yaw - ST.face + Math.PI); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#3b3230'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(11, 12); ctx.lineTo(0, 6); ctx.lineTo(-11, 12); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.font = `bold ${R2 * .09}px serif`; ctx.textAlign = 'center';
      const nx = Math.sin(ST.yaw) * R2 * .41, ny = -Math.cos(ST.yaw) * R2 * .41; ctx.fillText('北', R2 / 2 - nx, R2 / 2 + ny + R2 * .03); } };
})();

// ───────── 主循环 ─────────
const DIVE = 7.2, SETTLE = .8, TURN = 2.6;
const ease = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2.6) / 2;
const easeIO = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const tmp = new THREE.Vector3(), camTarget = new THREE.Vector3(), camWant = new THREE.Vector3(), clock = new THREE.Clock();
function groundAt(x, z) { const r = Math.hypot(x, z); const g = H(x, z); return r < POND_R + .2 ? Math.max(g, WATER_Y + .05) : g; }
function restart() { ST.mode = 'intro'; ST.t0 = performance.now() / 1000; ST.fly = true; ST.pos.set(0, 220, 14); ST.face = 0; ST.yaw = 0; ST.pitch = .35; ST.dist = 7;
  document.body.classList.remove('free'); const f = document.getElementById('fade'); f.style.transition = 'none'; f.style.opacity = 1;
  requestAnimationFrame(() => { f.style.transition = 'opacity 1.8s ease'; f.style.opacity = 0; }); }
document.getElementById('again').onclick = restart;
restart();
const perf = { n: 0, t0: 0, done: false };                 // 自适应画质: 漫游开始后测 4 秒帧率, 太低就降分辨率/关阴影
function adapt(now) { if (perf.done || ST.mode !== 'free') return; if (!perf.t0) { perf.t0 = now; return; } perf.n++;
  if (now - perf.t0 > 4) { const fps = perf.n / (now - perf.t0); perf.done = true;
    if (fps < 28) { renderer.setPixelRatio(1); renderer.shadowMap.enabled = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); if (composer) composer.setSize(innerWidth, innerHeight); }
    console.log('garden fps', fps.toFixed(1)); } }
function frame() {
  const now = performance.now() / 1000, dt = Math.min(clock.getDelta(), .05), t = now - ST.t0;
  adapt(now);
  if (ST.mode === 'free' && ((now * 2) | 0) !== frame.lt) { frame.lt = (now * 2) | 0; lodTick(); }
  if (ST.mode === 'free') { mini.c.style.opacity = 1; mini.draw(); } else mini.c.style.opacity = 0;
  WIND.time.value = now; waterMat.uniforms.uCam.value.copy(camera.position);
  let lookAt = tmp;
  if (ST.mode === 'intro') {
    if (t < DIVE) { const k = ease(t / DIVE); ST.pos.set(Math.sin(t * .8) * 2 * (1 - k), 220 - 215 * k, 14 * (1 - k));
      ST.face = Math.PI; HERO_MOVE.value = .2 + .8 * (1 - k); heroBody.rotation.x = -(.5 * (1 - k) + .15); heroBody.rotation.z = Math.sin(t * 2) * .08 * (1 - k);
      camWant.copy(ST.pos).add(new THREE.Vector3(0, 3 + 5 * (1 - k), 6.5 + 4 * (1 - k))); lookAt = new THREE.Vector3(0, 0, 0).lerp(ST.pos, .5 + .45 * k); camera.position.copy(camWant); }
    else if (t < DIVE + SETTLE) { ST.pos.set(0, 5 + Math.sin(now * 1.8) * .1, 0); heroBody.rotation.x *= .9; ST.face = Math.PI;
      camera.position.copy(ST.pos).add(new THREE.Vector3(0, 3, 6.5)); lookAt = ST.pos.clone(); }
    else if (t < DIVE + SETTLE + TURN) { const k = easeIO((t - DIVE - SETTLE) / TURN); ST.pos.set(0, 5 + Math.sin(now * 1.8) * .1, 0); heroBody.rotation.x *= .9;
      ST.face = Math.PI * (1 - k);                               // 真 3D 转身, 面向镜头
      camera.position.copy(ST.pos).add(new THREE.Vector3(0, 3 - 1.8 * k, 6.5 - 1.6 * k)); lookAt = ST.pos.clone().add(new THREE.Vector3(0, 1 * k, 0)); }
    else { ST.mode = 'free'; ST.yaw = 0; ST.pitch = .2; ST.dist = 5.2; ST.face = 0; document.body.classList.add('free'); }
  }
  if (ST.mode === 'free') {
    const fx = -Math.sin(ST.yaw), fz = -Math.cos(ST.yaw);
    let mx = 0, mz = 0; if (keys.w || keys.arrowup) { mx += fx; mz += fz; } if (keys.s || keys.arrowdown) { mx -= fx; mz -= fz; }
    if (keys.a || keys.arrowleft) { mx += fz; mz -= fx; } if (keys.d || keys.arrowright) { mx -= fz; mz += fx; }
    if (joy.id !== null) { mx += fx * -joy.dy + -fz * joy.dx; mz += fz * -joy.dy + fx * joy.dx; }
    const l = Math.hypot(mx, mz), moving = l > .08; if (l > 1) { mx /= l; mz /= l; }
    const run = keys.shift && !ST.fly, sp = ST.fly ? 9 : (run ? 6.5 : 3.2);
    ST.vel.x += (mx * sp - ST.vel.x) * Math.min(1, dt * 5); ST.vel.z += (mz * sp - ST.vel.z) * Math.min(1, dt * 5);
    const g = groundAt(ST.pos.x, ST.pos.z);
    if (ST.fly) { let vy = 0; if (keys[' '] || keys.pad_up) vy += 5; if (keys.c || keys.control || keys.pad_down || keys.q) vy -= 5; if (ST.wantLand) vy = -6;
      ST.vel.y += (vy - ST.vel.y) * Math.min(1, dt * 4); ST.pos.y = Math.min(90, ST.pos.y + ST.vel.y * dt);
      if (ST.pos.y < g + .02 && ST.vel.y <= 0) { ST.fly = false; ST.wantLand = false; ST.pos.y = g; ST.vel.y = 0; ui.fly.textContent = '起飞'; } }
    else { ST.pos.y += (g - ST.pos.y) * Math.min(1, dt * 12); }
    ST.pos.x += ST.vel.x * dt; ST.pos.z += ST.vel.z * dt;
    const r = Math.hypot(ST.pos.x, ST.pos.z), lim = ST.fly ? 170 : RING.fence - 1; if (r > lim) { ST.pos.x *= lim / r; ST.pos.z *= lim / r; }
    if (!ST.fly) for (const e of exhibits) { const dx = ST.pos.x - e.position.x, dz = ST.pos.z - e.position.z, d = Math.hypot(dx, dz); if (d < 1.4) { ST.pos.x = e.position.x + dx / d * 1.4; ST.pos.z = e.position.z + dz / d * 1.4; } }
    const hv = Math.hypot(ST.vel.x, ST.vel.z);
    HERO_MOVE.value += (Math.min(1, hv / (ST.fly ? 9 : 4)) - HERO_MOVE.value) * Math.min(1, dt * 3);
    if (hv > .3) { const want = Math.atan2(ST.vel.x, ST.vel.z); let d = want - ST.face; d = Math.atan2(Math.sin(d), Math.cos(d)); ST.face += d * Math.min(1, dt * 8); }
    // 姿态: 走路上下起伏 / 飞行前倾
    if (ST.fly) { heroBody.rotation.x += ((hv > 1 ? .42 : .06) - heroBody.rotation.x) * Math.min(1, dt * 3); heroBody.position.y = Math.sin(now * 1.8) * .12; }
    else { heroBody.rotation.x += ((hv > .5 ? .06 : 0) - heroBody.rotation.x) * Math.min(1, dt * 6); heroBody.position.y = hv > .5 ? Math.abs(Math.sin(now * (run ? 11 : 7.5))) * .05 : 0;
      heroBody.rotation.z = hv > .5 ? Math.sin(now * (run ? 5.5 : 3.75)) * .04 : 0; }
    const ch = ST.fly ? .9 : 1.3; camTarget.copy(ST.pos).add(new THREE.Vector3(0, ch, 0));
    camWant.set(camTarget.x + Math.sin(ST.yaw) * Math.cos(ST.pitch) * ST.dist, camTarget.y + Math.sin(ST.pitch) * ST.dist, camTarget.z + Math.cos(ST.yaw) * Math.cos(ST.pitch) * ST.dist);
    const gy = H(camWant.x, camWant.z) + .6; if (camWant.y < gy) camWant.y = gy;
    camera.position.lerp(camWant, Math.min(1, dt * 7)); lookAt = camTarget;
    // 花瓣光尾
    if (ST.fly && hv > 1) { const p = trail.find(p => p.life <= 0); if (p) { p.life = 1; p.m.position.copy(ST.pos).add(new THREE.Vector3(R(-.3, .3), R(.2, 1.2), R(-.3, .3))); p.v.set(R(-.3, .3), R(-.2, .3), R(-.3, .3)); } }
  }
  hero.position.copy(ST.pos); hero.rotation.y = ST.face;
  if (heroBody.userData.spirit) for (const c of heroBody.children) if (c.userData.spin !== undefined) {
    const a = now * 1.6 + c.userData.spin * 1.047; c.position.set(Math.cos(a) * .7, 1.1 + Math.sin(now * 2 + c.userData.spin) * .25, Math.sin(a) * .7); c.lookAt(camera.position); }
  for (const c of heroBody.children) if (c.userData.billboard) { c.lookAt(camera.position.x, hero.position.y + HERO_H / 2, camera.position.z); }
  const gy = groundAt(ST.pos.x, ST.pos.z); heroShadow.position.set(ST.pos.x, gy + .04, ST.pos.z); const hs = Math.max(.2, 1 - (ST.pos.y - gy) / 25); heroShadow.scale.setScalar(hs); heroShadow.material.opacity = .28 * hs;
  { const onWater = !ST.fly && Math.hypot(ST.pos.x, ST.pos.z) < POND_R - .3 && ST.mode === 'free';
    for (const r of ripples) { r.t = (r.t + dt * .45) % 1; const s2 = .3 + r.t * 1.8; r.m.scale.set(s2, s2, 1);
      r.m.position.set(ST.pos.x, WATER_Y + .03, ST.pos.z); r.m.material.opacity = onWater ? (1 - r.t) * .55 : 0; } }
  for (const p of trail) if (p.life > 0) { p.life -= dt * .9; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 3; p.m.rotation.y += dt * 2; p.m.material.opacity = p.life * .8; }
  camera.lookAt(lookAt);
  { let best = null, bd = 6; for (const e of exhibits) { const d = e.position.distanceTo(ST.pos); if (d < bd) { bd = d; best = e; } }
    if (best && ST.mode === 'free') { const v = best.position.clone(); v.y += best.userData.size + .5; v.project(camera);
      if (v.z < 1) { exLabel.innerHTML = `${best.userData.name}<div style="font-size:11px;color:${best.userData.tier === '仙' ? '#ffc94a' : '#e9b8ff'};font-weight:400">${best.userData.tier}品</div>`;
        exLabel.style.opacity = 1; exLabel.style.left = ((v.x + 1) / 2 * innerWidth) + 'px'; exLabel.style.top = ((1 - v.y) / 2 * innerHeight) + 'px'; } else exLabel.style.opacity = 0; }
    else exLabel.style.opacity = 0; }
  { const v = hero.position.clone(); v.y += HERO_H + .35; v.project(camera);
    if (v.z < 1 && ST.mode === 'free') { plate.style.opacity = 1; plate.style.left = ((v.x + 1) / 2 * innerWidth) + 'px'; plate.style.top = ((1 - v.y) / 2 * innerHeight) + 'px'; }
    else plate.style.opacity = 0; }
  sun.position.copy(ST.pos).addScaledVector(sunDir, 80); sun.target.position.copy(ST.pos);
  { const a = pollen.pts.geometry.attributes.position; for (let i = 0; i < pollen.N; i++) { const sd = pollen.seed[i];
      let x = a.getX(i) + Math.sin(now * .3 + sd) * dt * .6, y = a.getY(i) + Math.sin(now * .5 + sd * 2) * dt * .25, z = a.getZ(i) + Math.cos(now * .25 + sd) * dt * .6;
      if (x - ST.pos.x > 25) x -= 50; if (x - ST.pos.x < -25) x += 50; if (z - ST.pos.z > 25) z -= 50; if (z - ST.pos.z < -25) z += 50;
      const gh = H(x, z); if (y < gh + .2) y = gh + 6; if (y > gh + 8) y = gh + .4; a.setXYZ(i, x, y, z); } a.needsUpdate = true; }
  // 锦鲤
  for (const k of kois) { const a = k.ph + now * k.sp; const x = Math.cos(a) * k.r + Math.sin(now * .3 + k.ph) * .8, z = Math.sin(a) * k.r;
    const nx = Math.cos(a + .05 * Math.sign(k.sp)) * k.r + Math.sin((now + .05) * .3 + k.ph) * .8, nz = Math.sin(a + .05 * Math.sign(k.sp)) * k.r;
    k.fish.position.set(x, WATER_Y + k.d * .5 - .05, z); k.fish.lookAt(nx, k.fish.position.y, nz); k.fish.rotateY(Math.PI + Math.sin(now * 6 + k.ph) * .12);
    k.tail.rotation.y = Math.sin(now * 9 + k.ph) * .5; }
  // 蝴蝶
  for (const b of butterflies) { const t2 = now * b.sp + b.ph; const x = b.cx + Math.sin(t2) * b.rad + Math.sin(t2 * 2.3) * 1.2, z = b.cz + Math.cos(t2 * .8) * b.rad;
    const y = H(x, z) + .7 + Math.abs(Math.sin(t2 * 1.7)) * 1.2; const p = b.b.position, ox = p.x, oz = p.z; p.set(x, y, z);
    b.b.rotation.y = Math.atan2(x - ox, z - oz); const f = Math.sin(now * b.fl + b.ph) * 1.1; b.pivL.rotation.y = f; b.pivR.rotation.y = -f; }
  // 飞鸟
  for (const b of birds) { const a = b.ph + now * b.sp; const x = b.cx + Math.cos(a) * b.rad, z = b.cz + Math.sin(a) * b.rad;
    b.g.position.set(x, b.cy + Math.sin(now * .4 + b.ph) * 2, z).add(b.off); b.g.rotation.y = -a + (b.sp > 0 ? 0 : Math.PI);
    const f = Math.sin(now * 5 + b.fp) * .55; b.L.rotation.z = f; b.R.rotation.z = -f; }
  for (const c of clouds) c.material.opacity = camera.position.y > 60 ? .8 : .5;
  if (nameT && performance.now() - nameT > 2200) { ui.name.style.opacity = 0; nameT = 0; }
  scene.fog.near = 120 + Math.max(0, camera.position.y - 20) * 1.5; scene.fog.far = 700 + Math.max(0, camera.position.y - 20) * 2.5;
  if (composer) composer.render(); else renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); if (composer) composer.setSize(innerWidth, innerHeight); });
window.__garden = { ST, scene, camera };
