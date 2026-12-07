// garden3d.js — 公会成员「花圃」3D 场景(three.js r160)。2026-12-04 起迭代。
// 全部几何体程序化生成(地形/草/水/荷花/锦鲤/石/凉亭/树/栅栏/花/蝴蝶/飞鸟); 仙/华品展品与人物优先用图生3D模型(GLB), 没有则退回立牌。
// 布局(由内到外): 池塘 → 环池石径 → 仙品展台 → 华品 → 珍品花坛 → 环路 → 普/凡品大片花田 → 栅栏 → 树林 → 远山。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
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
  composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } },          // 调色: 饱和+暖调+轻微对比
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(.299,.587,.114)); c.rgb = mix(vec3(l), c.rgb, 1.06); c.rgb *= vec3(1.03, 1.0, .96);
      c.rgb = (c.rgb - .5) * 1.04 + .5 + .01; gl_FragColor = c; }` }));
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
function addWind(mat, strength = 1, instanced = true, ys = 1) {   // ys: 顶点坐标单位 → 米(压缩模型的坐标是放大后的整数)
  mat.customProgramCacheKey = () => `wind|${strength}|${instanced}|${ys}|${mat.userData.recolor || ''}`;   // 参数是写进着色器的, 不同参数必须分开缓存
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = WIND.time;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 wp = ${instanced ? '(instanceMatrix * vec4(0.,0.,0.,1.)).xyz' : '(modelMatrix * vec4(0.,0.,0.,1.)).xyz'};
      float YS = ${ys.toExponential(6)};
      float k = max(position.y, 0.) * YS * ${strength.toFixed(3)};
      float w = sin(uTime * 1.7 + wp.x * .35 + wp.z * .27) * .6 + sin(uTime * 2.9 + wp.x * .9) * .25;
      transformed.x += w * k * k * .12 / YS; transformed.z += cos(uTime * 1.3 + wp.z * .4) * k * k * .06 / YS;`);
    if (mat.userData.recolor) {                              // 树叶换色(绿 → 樱花粉): 按明暗重新上色, 在显卡里做
      sh.uniforms.uTint = { value: new THREE.Color(mat.userData.recolor) };
      sh.fragmentShader = `uniform vec3 uTint;
` + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { float lum = dot(diffuseColor.rgb, vec3(.3,.59,.11)); diffuseColor.rgb = uTint * (.35 + lum * 2.2); }`);
    }
  };
  return mat;
}

// ───────── 地形 ─────────
{
  const N = MOBILE ? 180 : 300, S = 520;
  const g = new THREE.PlaneGeometry(S, S, N, N); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), pm = new Float32Array(p.count), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = H(x, z); p.setY(i, y);
    const r = Math.hypot(x, z), n = fbm(x * .08, z * .08);
    { const m2 = fbm(x * .02 + 5, z * .02); c.setHSL(.25 + n * .05 - m2 * .03, .42 + n * .16, .32 + n * .1 + m2 * .05); }   // 草地(深浅斑块)
    if (r > 90) c.lerp(new THREE.Color(.36, .48, .28), smooth(90, 200, r) * .6);
    if (onPath(x, z)) { c.setRGB(.74 + n * .08, .68 + n * .06, .55 + n * .05); pm[i] = 1; }   // 石径(片元里换成碎石贴图)
    if (r < POND_R + .8) c.lerp(new THREE.Color(.36, .32, .22), smooth(POND_R + .8, POND_R - .5, r));   // 池岸泥
    if (r < POND_R - 1) c.setRGB(.16, .26, .22);                                   // 池底
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aPath', new THREE.BufferAttribute(pm, 1)); g.computeVertexNormals();
  const tm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 });
  const pathTex = new THREE.TextureLoader().load('../garden/kit/path.webp'); pathTex.wrapS = pathTex.wrapT = THREE.RepeatWrapping; pathTex.colorSpace = THREE.SRGBColorSpace;
  tm.onBeforeCompile = sh => {                               // 手绘感地面: 两层世界坐标噪声调明暗
    sh.uniforms.uPathTex = { value: pathTex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
varying vec3 vWP; attribute float aPath; varying float vPath;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vWP = (modelMatrix * vec4(transformed,1.)).xyz; vPath = aPath;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying float vPath; uniform sampler2D uPathTex; float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float nn = n2(vWP.xz * .9) * .5 + n2(vWP.xz * 3.7) * .3 + n2(vWP.xz * 11.) * .2;
        diffuseColor.rgb *= .82 + nn * .36;
        vec3 pt = texture2D(uPathTex, vWP.xz * .32).rgb * vec3(1.05, 1.0, .92);
        diffuseColor.rgb = mix(diffuseColor.rgb, pt, smoothstep(.25, .75, vPath));`);
  };
  const m = new THREE.Mesh(g, tm);
  m.receiveShadow = true; scene.add(m);
}

// ───────── 草(实例化草叶 + 风) ─────────
{
  const blade = new THREE.BufferGeometry();
  const v = [-.07, 0, 0, .07, 0, 0, -.05, .2, .02, .05, .2, .02, 0, .42, .07];
  blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  blade.setAttribute('color', new THREE.Float32BufferAttribute([.3, .5, .16, .3, .5, .16, .5, .72, .28, .5, .72, .28, .78, .9, .46], 3));
  blade.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]); blade.computeVertexNormals();
  const mat = addWind(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .9 }), 1.4);
  const COUNT = Math.floor(150000 * Q), im = new THREE.InstancedMesh(blade, mat, COUNT);
  const o = new THREE.Object3D(), cc = new THREE.Color(); let n = 0;
  while (n < COUNT) {
    const a = R(0, Math.PI * 2), r = Math.pow(R(0, 1), .62) * 95; const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (r < POND_R + .9 || onPath(x, z)) continue;
    o.position.set(x, H(x, z), z); o.rotation.set(R(-.15, .15), R(0, 6.28), R(-.15, .15));
    const s = R(.42, .85) * (r > RING.mead0 ? 1.15 : 1); o.scale.set(s, s * R(.8, 1.3), s); o.updateMatrix();
    im.setMatrixAt(n, o.matrix); const k = fbm(x * .1, z * .1); im.setColorAt(n, cc.setHSL(.22 + k * .07, .6, .5 + k * .22)); n++;
  }
  im.receiveShadow = true; scene.add(im);
}

// ───────── 水面(透明·菲涅尔·法线滚动, 能看到水下锦鲤) ─────────
const waterNormals = new THREE.TextureLoader().load('../lib/tex/waternormals.jpg', t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
const WATER_FRAG = `uniform float uTime; uniform sampler2D uNorm; uniform vec3 uSun, uCam, uDeep, uSky; varying vec3 vW;
  #ifdef REFL
  uniform sampler2D tDiffuse; uniform vec3 color; varying vec4 vUv;
  #endif
  void main(){ vec2 uv = vW.xz * .09;
    vec3 n1 = texture2D(uNorm, uv + vec2(uTime*.012, uTime*.008)).rgb*2.-1.;
    vec3 n2 = texture2D(uNorm, uv*1.7 - vec2(uTime*.009, -uTime*.013)).rgb*2.-1.;
    vec3 n = normalize(vec3(n1.x+n2.x, 6., n1.y+n2.y));
    vec3 v = normalize(uCam - vW); float fr = .12 + .88 * pow(1. - max(dot(n, v), 0.), 4.);
    vec3 h = normalize(uSun + v); float sp = pow(max(dot(n, h), 0.), 220.) * 2.;
    #ifdef REFL
    vec4 q = vUv; q.xy += n.xz * 1.4; vec3 refl = texture2DProj(tDiffuse, q).rgb;
    #else
    vec3 refl = uSky;
    #endif
    vec3 c = mix(uDeep, refl, fr) + sp;
    float r = length(vW.xz); float edge = smoothstep(${(POND_R + .5).toFixed(2)}, ${(POND_R - .3).toFixed(2)}, r);
    float foam = smoothstep(${(POND_R - 1.1).toFixed(2)}, ${(POND_R + .1).toFixed(2)}, r) * (.55 + .45 * sin(uTime * 1.3 + atan(vW.z, vW.x) * 23.)) * .5;
    c = mix(c, vec3(.96, .98, 1.), foam);
    gl_FragColor = vec4(c, (.34 + fr * .6) * edge);              // 俯视更通透(锦鲤颜色透得出来), 斜看仍由菲涅尔反光主导
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const WATER_U = () => ({ uTime: { value: 0 }, uNorm: { value: waterNormals }, uSun: { value: sunDir }, uCam: { value: new THREE.Vector3() },
  uDeep: { value: new THREE.Color(0x1b6466) }, uSky: { value: new THREE.Color(0xbfe0f2) } });
let water;
if (!MOBILE) {                                              // 电脑: 真实倒影(Reflector) + 半透明可见锦鲤 + 岸边浮沫
  water = new Reflector(new THREE.CircleGeometry(POND_R + .6, 96), { textureWidth: 1024, textureHeight: 1024, clipBias: .003, shader: {
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, ...WATER_U() },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: '#define REFL\n' + WATER_FRAG } });
  water.material.transparent = true; water.material.depthWrite = false;
} else {
  water = new THREE.Mesh(new THREE.CircleGeometry(POND_R + .6, 96), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: WATER_U(),
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: WATER_FRAG }));
}
const waterMat = water.material;
water.rotation.x = -Math.PI / 2; water.position.y = WATER_Y; water.renderOrder = 2; scene.add(water);

// ───────── 素材包(Quaternius Stylized Nature MegaKit, CC0): 树/灌木/草丛/石头/石板 ─────────
const kitLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), kitCache = {};
function kit(name) { return kitCache[name] ||= new Promise(res => kitLoader.load(`../garden/kit/${name}.glb`, g => {
  g.scene.updateMatrixWorld(true); const parts = []; g.scene.traverse(o => { if (o.isMesh) parts.push({ geo: o.geometry, mat: o.material, m: o.matrixWorld.clone() }); });
  res({ parts, box: new THREE.Box3().setFromObject(g.scene) }); }, undefined, () => res(null))); }
const _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _S = new THREE.Vector3(), _P = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);
const recolorCache = new Map();
function recolorTex(tex, hex) {                             // 把叶子贴图按明暗重新染色(绿树 → 樱花粉)
  const key = tex.uuid + hex; if (recolorCache.has(key)) return recolorCache.get(key);
  const img = tex.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), a = d.data, t = new THREE.Color(hex);
  for (let i = 0; i < a.length; i += 4) { const l = (a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11) / 255, k = .45 + l * 1.05;
    a[i] = Math.min(255, t.r * 255 * k); a[i + 1] = Math.min(255, t.g * 255 * k); a[i + 2] = Math.min(255, t.b * 255 * k); }
  g.putImageData(d, 0, 0); const nt = new THREE.CanvasTexture(c); nt.colorSpace = THREE.SRGBColorSpace; nt.flipY = tex.flipY; nt.wrapS = tex.wrapS; nt.wrapT = tex.wrapT;
  recolorCache.set(key, nt); return nt; }
function scatter(name, list, { height = null, wind = 0, shadow = true, recolor = null, tint = null, recolorAll = false } = {}) {   // list: [x, z, rotY, scale, y?]
  if (!list.length) return;
  kit(name).then(k => { if (!k) return;
    const base = height ? height / Math.max(.01, k.box.max.y - k.box.min.y) : 1;
    for (const part of k.parts) {
      const mat = part.mat.clone(), fol = !!mat.map && (/leaf|leaves|grass|flower|fern|plant|clover|bush/i.test((mat.name || '') + name)) && !/bark|trunk|wood/i.test(mat.name || '');
      if (fol) { mat.side = THREE.DoubleSide; mat.alphaTest = .2; mat.transparent = false; }
      const doRe = recolor && (fol || recolorAll);
      if (doRe) mat.userData.recolor = recolor;
      if (tint) mat.color = new THREE.Color(tint);
      if (wind) { part.geo.computeBoundingBox(); const hr = Math.max(1e-6, part.geo.boundingBox.max.y);
        const hm = (k.box.max.y - k.box.min.y) * base;                  // 这一部件顶端大约对应的真实高度(米)
        addWind(mat, (fol ? wind : wind * .1) / Math.max(.5, hm) * 2, true, hm / hr); }
      else if (doRe) addWind(mat, 0, true, 1);
      const im = new THREE.InstancedMesh(part.geo, mat, list.length);
      list.forEach(([x, z, rot, sc, y], i) => { _P.set(x, y ?? H(x, z), z); _Q.setFromAxisAngle(_UP, rot); const ss = sc * base; _S.set(ss, ss, ss);
        _M.compose(_P, _Q, _S).multiply(part.m); im.setMatrixAt(i, _M); });
      im.castShadow = shadow && !MOBILE; im.receiveShadow = true; scene.add(im);
    } }); }
function ringPts(n, r0, r1, f) { const out = []; let tries = 0; while (out.length < n && tries++ < n * 20) { const a = R(0, 6.28), r = R(r0, r1), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!f || f(x, z, r)) out.push([x, z, R(0, 6.28), 1]); } return out; }
const freeLand = (x, z, r) => r > POND_R + 1.2 && !onPath(x, z);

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
{ const pond = { Rock_Medium_1: [], Rock_Medium_2: [], Rock_Medium_3: [] }, ks = Object.keys(pond);      // 池边/野外石头(有贴图)
  for (let i = 0; i < 34; i++) { const a = i / 34 * Math.PI * 2 + R(-.08, .08), r = POND_R + R(-.3, .6), x = Math.cos(a) * r, z = Math.sin(a) * r;
    pond[ks[i % 3]].push([x, z, R(0, 6.28), R(.55, 1.1), H(x, z) - .25]); }
  for (let i = 0; i < 30; i++) { const a = R(0, 6.28), r = R(46, 110), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!onPath(x, z)) pond[ks[i % 3]].push([x, z, R(0, 6.28), R(1.2, 2.8), H(x, z) - .3]); }
  for (const k of ks) scatter(k, pond[k], { height: 1.0 });
  for (const k of ['Pebble_Round_1', 'Pebble_Round_3', 'Pebble_Square_2']) scatter(k, ringPts(MOBILE ? 50 : 140, 11, 75, (x, z) => !onPath(x, z)).map(p => (p[3] = R(.15, .35), p)), { height: 1, shadow: false }); }
// 石径铺石(素材石板)
{ const pts = [];
  for (let a = 0; a < Math.PI * 2; a += .2) pts.push([Math.cos(a) * 11.1, Math.sin(a) * 11.1, R(0, 6.28), R(.9, 1.1)]);
  for (const p of PATH_ANG) for (let r = 13; r < RING.fence; r += 1.5) pts.push([Math.cos(p) * r + R(-.25, .25), Math.sin(p) * r + R(-.25, .25), R(0, 6.28), R(.85, 1.05)]);
  for (let a = 0; a < Math.PI * 2; a += .042) pts.push([Math.cos(a) * 41.25 + R(-.2, .2), Math.sin(a) * 41.25 + R(-.2, .2), R(0, 6.28), R(.9, 1.1)]);
  const kinds = ['RockPath_Round_Small_1', 'RockPath_Round_Small_2', 'RockPath_Round_Small_3', 'RockPath_Round_Wide'], groups = kinds.map(() => []);
  pts.forEach((p, i) => groups[i % kinds.length].push(p));
  kinds.forEach((k, i) => scatter(k, groups[i], { height: .14, shadow: false, recolor: '#d8c9ac', recolorAll: true })); }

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
{ // 荷塘第二版(12-04, 同 Blender pond_v2): 叶脉贴图浮叶成簇 + 碗状挺水荷叶 + 曲面杯状荷花/花苞
  const padTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
    const rg = g.createRadialGradient(128, 128, 4, 128, 128, 128); rg.addColorStop(0, '#8fbf52'); rg.addColorStop(.7, '#4f8a2a'); rg.addColorStop(1, '#3d7020');
    g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${R(140, 200) | 0},${R(150, 190) | 0},60,${R(.04, .12)})`; const a = R(0, 6.28), r = Math.sqrt(R(.3, 1)) * 120;
      g.beginPath(); g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, R(3, 12), 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(200,235,150,.55)'; g.lineWidth = 1.6;
    for (let k = 0; k < 22; k++) { const a = k / 22 * Math.PI * 2; g.beginPath(); g.moveTo(128, 128);
      g.quadraticCurveTo(128 + Math.cos(a + .08) * 60, 128 + Math.sin(a + .08) * 60, 128 + Math.cos(a) * 124, 128 + Math.sin(a) * 124); g.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  // 圆叶网格: 7 圈 × 40 段; notch=睡莲缺口; cup=碗状(挺水荷叶)
  function padGeo(notch, cup) { const n = 40, rings = 7, gap = notch ? .14 : 0, pos = [], uv = [], idx = [], per = notch ? n + 1 : n, ph = R(0, 6.28);
    pos.push(0, -cup * .2, 0); uv.push(.5, .5);
    for (let i = 1; i <= rings; i++) { const rho = i / rings;
      for (let k = 0; k < per; k++) { const t = gap + k / n * (Math.PI * 2 - 2 * gap), rr = rho * (1 + .025 * Math.sin(k * .9 + ph));
        const y = .01 * rho * rho + .015 * rho ** 3 * Math.sin(t * 7 + ph) + cup * (rho ** 1.6 * .45 + .06 * rho ** 4 * Math.sin(t * 9 + ph * 2)) + (notch ? .03 * rho ** 6 : 0) - cup * .2;
        pos.push(Math.cos(t) * rr, y, Math.sin(t) * rr); uv.push(.5 + Math.cos(t) * rr * .5, .5 + Math.sin(t) * rr * .5); } }
    const segs = notch ? per - 1 : per;
    for (let k = 0; k < segs; k++) idx.push(0, 1 + (k + 1) % per, 1 + k);
    for (let i = 0; i < rings - 1; i++) { const b0 = 1 + i * per, b1 = 1 + (i + 1) * per;
      for (let k = 0; k < segs; k++) { const k2 = (k + 1) % per; idx.push(b0 + k, b0 + k2, b1 + k, b0 + k2, b1 + k2, b1 + k); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); return g; }
  const padM = new THREE.MeshStandardMaterial({ map: padTex, roughness: .35, side: THREE.DoubleSide });
  const leafM = new THREE.MeshStandardMaterial({ map: padTex, color: 0x9fc08a, roughness: .6, side: THREE.DoubleSide });
  const stemM = new THREE.MeshStandardMaterial({ color: 0x5d8a35, roughness: .6 });
  const placed = [], free = (x, z, d) => placed.every(([a, b]) => (x - a) ** 2 + (z - b) ** 2 > d * d);
  // 浮叶: 7 簇
  const pads = [], o = new THREE.Object3D();
  for (let c = 0; c < 7; c++) { const ca = R(0, 6.28), cr = R(.3, .8) * (POND_R - 1.5), cx = Math.cos(ca) * cr, cz = Math.sin(ca) * cr;
    for (let k = 0, m = 5 + (R(0, 4) | 0); k < m; k++) { const x = cx + R(-1.8, 1.8), z = cz + R(-1.8, 1.8), r = R(.3, .62);
      if (Math.hypot(x, z) < POND_R - .9 && free(x, z, r * 1.3)) { pads.push([x, z, r]); placed.push([x, z]); } } }
  const padIM = new THREE.InstancedMesh(padGeo(true, 0), padM, pads.length);
  pads.forEach(([x, z, s], i) => { o.position.set(x, WATER_Y + .015, z); o.rotation.set(0, R(0, 6.28), 0); o.scale.setScalar(s); o.updateMatrix(); padIM.setMatrixAt(i, o.matrix);
    padIM.setColorAt(i, new THREE.Color().setHSL(R(.22, .3), R(.35, .6), R(.75, 1))); });
  padIM.receiveShadow = true; scene.add(padIM);
  // 荷花几何: 每瓣 6×8 网格(横向杯状 + 尖端内扣), 颜色根白→尖粉
  const cBase = new THREE.Color(.97, .95, .8), cMid = new THREE.Color(1, .88, .92), cTip = new THREE.Color(.9, .3, .52);
  function lotusGeo(open) { const pos = [], col = [], idx = [], tc = new THREE.Color();
    const layers = open > .4 ? [[9, 1.15, .34, 0], [8, .8, .31, .35], [7, .45, .27, .12]] : [[6, .18, .3, 0], [5, .08, .28, .5]];
    for (const [n, tilt0, ln, off] of layers) for (let k = 0; k < n; k++) {
      const ang = k / n * Math.PI * 2 + off + R(-.08, .08), tl = tilt0 * open + R(-.08, .08), Wm = ln * .36, NU = 6, NV = 8, base = pos.length / 3;
      for (let j = 0; j < NV; j++) { const v = j / (NV - 1), w = Wm * Math.sin(Math.PI * Math.min(.999, v ** .75)) ** .8 + .004;
        for (let i = 0; i < NU; i++) { const u = i / (NU - 1), lx = (u - .5) * 2 * w;
          const ly = .55 * Wm * (lx / Wm) ** 2 + .35 * ln * v ** 2.2 * (1 - open * .5), lz = v * ln;
          const y1 = ly * Math.cos(tl) - lz * Math.sin(tl), z1 = ly * Math.sin(tl) + lz * Math.cos(tl);   // y1: 向外(-) / 内(+)
          pos.push(Math.cos(ang) * (-y1) - Math.sin(ang) * lx, z1, Math.sin(ang) * (-y1) + Math.cos(ang) * lx);   // 水平: 外向(-y1) + 切向(lx)
          if (v < .4) tc.copy(cBase).lerp(cMid, v / .4); else tc.copy(cMid).lerp(cTip, (v - .4) / .6); col.push(tc.r, tc.g, tc.b); } }
      for (let j = 0; j < NV - 1; j++) for (let i = 0; i < NU - 1; i++) { const a = base + j * NU + i; idx.push(a, a + NU, a + 1, a + 1, a + NU, a + NU + 1); } }
    if (open > .4) { const b = pos.length / 3;                                           // 莲蓬 + 花蕊
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; pos.push(Math.cos(a) * .035, .0, Math.sin(a) * .035, Math.cos(a) * .06, .05, Math.sin(a) * .06); col.push(.75, .8, .3, .8, .85, .35, ); }
      for (let k = 0; k < 12; k++) { const a = b + k * 2, c = b + ((k + 1) % 12) * 2; idx.push(a, c, a + 1, c, c + 1, a + 1); }
      const top = pos.length / 3; pos.push(0, .05, 0); col.push(.85, .88, .4); for (let k = 0; k < 12; k++) idx.push(top, b + k * 2 + 1, b + ((k + 1) % 12) * 2 + 1);
      for (let k = 0; k < 30; k++) { const a = k / 30 * Math.PI * 2, s = pos.length / 3, r0 = .065, h = R(.06, .09), px_ = -Math.sin(a) * .004, pz_ = Math.cos(a) * .004;
        pos.push(Math.cos(a) * r0 - px_, .02, Math.sin(a) * r0 - pz_, Math.cos(a) * r0 + px_, .02, Math.sin(a) * r0 + pz_,
                 Math.cos(a) * (r0 + .035) + px_, h, Math.sin(a) * (r0 + .035) + pz_, Math.cos(a) * (r0 + .035) - px_, h, Math.sin(a) * (r0 + .035) - pz_);
        for (let q = 0; q < 4; q++) col.push(1, .78, .2); idx.push(s, s + 1, s + 2, s, s + 2, s + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals(); return g; }
  const lotusM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, side: THREE.DoubleSide, emissive: 0x3a1a22, emissiveIntensity: .25 });
  const flowerG = lotusGeo(.92), budG = lotusGeo(.22);
  const addStem = (x, z, top, r) => { const s = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.2, top - WATER_Y + .3, 6), stemM);
    s.position.set(x, (top + WATER_Y - .3) / 2, z); scene.add(s); };
  // 浮花: 1/4 的浮叶上
  pads.forEach(([x, z, s], i) => { if (i % 4) return; const m = new THREE.Mesh(flowerG, lotusM); m.position.set(x + R(-.1, .1), WATER_Y + .03, z + R(-.1, .1));
    m.scale.setScalar(R(.5, .7)); m.rotation.y = R(0, 6.28); m.castShadow = true; scene.add(m); });
  // 挺水荷叶
  for (let k = 0; k < 11; k++) { const a = R(0, 6.28), r = Math.sqrt(R(.1, .8)) * (POND_R - 1.6), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!free(x, z, .9)) continue; const h = R(.12, .5), lr = R(.4, .65), y = WATER_Y + h;
    addStem(x, z, y, .016); const m = new THREE.Mesh(padGeo(false, R(.7, 1)), leafM); m.position.set(x, y, z); m.scale.setScalar(lr); m.rotation.y = R(0, 6.28);
    m.castShadow = m.receiveShadow = true; scene.add(m); placed.push([x, z]); }
  // 挺水荷花 / 花苞
  for (let k = 0; k < 12; k++) { const a = R(0, 6.28), r = Math.sqrt(R(.1, .8)) * (POND_R - 1.6), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!free(x, z, .5)) continue; const y = WATER_Y + R(.35, .8); addStem(x, z, y, .012);
    const m = new THREE.Mesh(k % 3 === 2 ? budG : flowerG, lotusM); m.position.set(x, y, z); m.scale.setScalar(R(.75, 1)); m.rotation.y = R(0, 6.28); m.castShadow = true; scene.add(m); placed.push([x, z]); }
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

// ───────── 锦鲤(第二版: 放样鱼身 + 横展大尾鳍 + 胸鳍, 红白黑斑, 游在水面下浅处) ─────────
const kois = [];
{
  const finM = new THREE.MeshStandardMaterial({ color: 0xfff0e0, emissive: 0x402010, side: THREE.DoubleSide, transparent: true, opacity: .62, roughness: .4, depthWrite: false });
  const tri = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); return g; };
  for (let k = 0; k < 16; k++) {
    // 品种花纹(12-05 改: 旧版随机噪声常整条落在阈值下 → 几乎全白): 0/1 红白(2~3 块大红斑) 2 大正三色(+墨斑) 3 丹顶(头顶红圆) 4 全橙红
    const NS = 30, NR = 16, pos = [], col = [], idx = [], kind = [0, 1, 2, 0, 4, 1, 3, 2][k % 8];
    const RED = [.9, .09, .02], WHITE = [.94, .9, .83], INK = [.03, .03, .04], ORG = [1, .34, .02];
    const blots = [];                                                    // 红斑: 沿鱼身(t=0 尾 → 1 头)的中心/半长/横向偏移
    if (kind <= 2) { let c = R(.72, .86); const nb = 2 + (Math.random() < .5); for (let b = 0; b < nb && c > .15; b++) { const w = R(.12, .2); blots.push([c, w, R(-.3, .3)]); c -= w * 2 + R(.04, .1); } }
    if (kind === 3) blots.push([.85, .08, 0]);
    const inks = kind === 2 ? [[R(.3, .65), R(.03, .05), R(-.6, .6)], [R(.2, .5), R(.025, .04), R(-.6, .6)]] : [];
    for (let i = 0; i <= NS; i++) { const t = i / NS, z = .5 - t;   // t=0 尾(+z) → 1 头(-z)
      // ★12-06 用户: 像水里的老鼠(尖嘴+胖尾根+细尾) → 锦鲤体型: 尾柄细、最宽处靠前(t≈.62)、头部圆钝(椭圆收口, 不是尖嘴)
      const r = .135 * (t < .62 ? .2 + .8 * Math.sin(Math.PI / 2 * t / .62) ** 1.3 : Math.sqrt(Math.max(0, 1 - ((t - .62) / .38) ** 2.4))) + .003;
      for (let j = 0; j < NR; j++) { const a = j / NR * Math.PI * 2, sx = Math.cos(a) * r, sy = Math.sin(a) * r * (Math.sin(a) > 0 ? 1 : .8);
        pos.push(sx, sy, z); const u = Math.cos(a);                                     // u: 横向 -1(右)…1(左), 背脊=0
        const hit = ([c, w, o]) => { const e = w * (1 - .15 * Math.abs(u - o)) + .025 * Math.sin(a * 5 + c * 40); return Math.abs(t - c) < e && sy > -.06; };
        let C = WHITE;
        if (sy < -.04) C = [.9, .87, .8];                                               // 腹部米白
        else if (kind === 4) C = t > .93 ? WHITE : ORG;
        else if (inks.some(hit)) C = INK;
        else if (blots.some(hit)) C = RED;
        col.push(...C); } }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) { const a = i * NR + j, b = i * NR + (j + 1) % NR; idx.push(a, a + NR, b, b, a + NR, b + NR); }   // 12-05 修: 原绕序反了(法线朝内), 俯视只看到对侧白肚皮内壁 = 锦鲤"偏白"真凶
    const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    body.setIndex(idx); body.computeVertexNormals();
    const fish = new THREE.Group(); fish.add(new THREE.Mesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: 0 })));   // 低高光: 免得反射天光发白
    // 大尾鳍: 扇形开叉(两边长中间短), 俯视一眼就是鱼尾; 胸鳍大圆扇; 背鳍长条; 头两侧黑眼
    const fan = (n, a0, a1, len, y = 0) => { const v = []; for (let q = 0; q < n; q++) { const s0 = a0 + (a1 - a0) * q / n, s1 = a0 + (a1 - a0) * (q + 1) / n;
        const L0 = len(q / n), L1 = len((q + 1) / n); v.push(0, y, 0, Math.sin(s0) * L0, y, Math.cos(s0) * L0, Math.sin(s1) * L1, y, Math.cos(s1) * L1); } return tri(v); };
    const tail = new THREE.Mesh(fan(14, -.75, .75, u => .2 + .2 * Math.abs(u * 2 - 1) ** .7), finM);
    tail.position.z = .48; fish.add(tail);
    for (const sd of [-1, 1]) { const pf = new THREE.Mesh(fan(8, sd > 0 ? .5 : -1.9, sd > 0 ? 1.9 : -.5, u => .13 + .04 * Math.sin(u * Math.PI)), finM);
      pf.position.set(sd * .09, -.05, -.2); pf.rotation.z = sd * -.25; fish.add(pf); }
    fish.add(new THREE.Mesh(tri([0, .125, -.12, 0, .2, .02, 0, .1, .2, 0, .125, -.12, 0, .1, .2, 0, .11, .02]), finM));   // 背鳍
    const eyeG = new THREE.SphereGeometry(.018, 8, 6), eyeM = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .2 });
    for (const sd of [-1, 1]) { const e = new THREE.Mesh(eyeG, eyeM); e.position.set(sd * .085, .03, -.4); fish.add(e); }
    fish.scale.setScalar(R(.65, .95)); scene.add(fish);
    const grp = k % 5;                                                                               // 5 群, 每群绕各自的圈游
    kois.push({ fish, tail, r: R(3.5, POND_R - 1.6), sp: (grp % 2 ? 1 : -1) * R(.16, .26), ph: grp * 1.26 + R(-.25, .25), d: R(-.3, -.15), wob: R(.2, .6) });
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

// ───────── 树林(素材树: 绿树/樱花(染粉)/红枫/松) + 地被 ─────────
{ const T = { green: [[], [], [], [], []], cherry: [[], [], []], maple: [[], [], []], pine: [[], [], []] };
  const n = Math.floor(460 * (MOBILE ? .55 : 1));
  for (let i = 0; i < n; i++) { const a = R(0, 6.28), r = 80 + Math.pow(R(0, 1), 1.5) * 140, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x + 30) < 10 && Math.abs(z + 52) < 10) continue;
    const kind = r < 104 && rnd() < .32 ? 'cherry' : (r > 125 && rnd() < .45 ? 'pine' : (rnd() < .06 ? 'maple' : 'green'));
    const arr = T[kind][i % T[kind].length]; arr.push([x, z, R(0, 6.28), R(.85, 1.25) * (r > 130 ? 1.25 : 1)]); }
  [[-20, -48], [-40, -45], [-38, -62], [52, -30], [60, 10], [-58, 30], [30, 62], [-12, -62], [58, 38], [-64, -8]].forEach(([x, z], i) => T.cherry[i % 3].push([x, z, R(0, 6.28), R(1, 1.2)]));
  [[66, -22], [-66, 22], [24, -70]].forEach(([x, z], i) => T.maple[i % 3].push([x, z, R(0, 6.28), 1.1]));
  const GREENS = ['#79b84a', '#8cc256', '#6aa844', '#9bc85e', '#74b350'];
  T.green.forEach((l, i) => scatter(`CommonTree_${i + 1}`, l, { height: 15, wind: .05, recolor: GREENS[i] }));
  T.cherry.forEach((l, i) => scatter(`CommonTree_${[1, 3, 4][i]}`, l, { height: 12, wind: .05, recolor: ['#f7a9c4', '#f4b8d0', '#fbc6d8'][i] }));
  T.maple.forEach((l, i) => scatter(`TwistedTree_${[1, 3, 5][i]}`, l, { height: 11, wind: .05, recolor: '#e8643c' }));
  T.pine.forEach((l, i) => scatter(`Pine_${i + 1}`, l, { height: 17, wind: .03, recolor: '#4f8a46' }));
  // 地被: 草丛 / 灌木 / 蕨 / 三叶草 / 蘑菇 / 水边植物
  const NG = MOBILE ? 500 : 1500;
  scatter('Grass_Wispy_Tall', ringPts(NG * .4, 10, 95, freeLand).map(p => (p[3] = R(.7, 1.1), p)), { height: .8, wind: .9, shadow: false });
  scatter('Grass_Wispy_Short', ringPts(NG * .35, 10, 95, freeLand).map(p => (p[3] = R(.7, 1.1), p)), { height: .45, wind: .9, shadow: false });
  scatter('Grass_Common_Tall', ringPts(NG * .25, 42, 95, freeLand).map(p => (p[3] = R(.8, 1.2), p)), { height: .9, wind: .9, shadow: false });
  scatter('Clover_1', ringPts(MOBILE ? 120 : 320, 12, 90, freeLand), { height: .18, shadow: false });
  scatter('Clover_2', ringPts(MOBILE ? 120 : 320, 12, 90, freeLand), { height: .18, shadow: false });
  const fence = []; for (let a = 0; a < Math.PI * 2; a += .05) { const r = RING.fence - R(1.2, 2.6), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!onPath(x, z)) fence.push([x, z, R(0, 6.28), R(.8, 1.3)]); }
  scatter('Bush_Common', fence.filter((_, i) => i % 2 === 0), { height: 1.9, wind: .2, recolor: '#6fae4a' });
  scatter('Bush_Common_Flowers', fence.filter((_, i) => i % 2 === 1), { height: 1.9, wind: .2, recolor: '#e9a3bf' });
  scatter('Bush_Common_Flowers', ringPts(40, 80, 110), { height: 1.6, wind: .2 });
  scatter('Fern_1', ringPts(MOBILE ? 60 : 160, 78, 120).concat(ringPts(40, POND_R + 1.2, POND_R + 2.2, (x, z) => !onPath(x, z))), { height: .9, wind: .4 });
  scatter('Grass_Wispy_Tall', ringPts(60, POND_R + .9, POND_R + 2, (x, z) => !onPath(x, z)), { height: 1.0, wind: .9, shadow: false });
  scatter('Plant_1_Big', ringPts(40, 78, 115), { height: 1.2, wind: .4 });
  scatter('Mushroom_Common', ringPts(MOBILE ? 30 : 80, 80, 130), { height: .35, shadow: false });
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
const lodCache = {};
// ★12-06 gltfpack 量化后 position/normal 是 Int16/Int8 整数数组 → 直接 applyMatrix4 会把缩放后的小数取整成 0(模型缩成一个点) → 先转 Float32
function deq(g) { for (const k of Object.keys(g.attributes)) { const a = g.attributes[k]; if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute) continue;
    const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = [a.getX, a.getY, a.getZ, a.getW][j].call(a, i);
    g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); } return g; }                                        // 主景株: 原画转 3D 的低面数模型, 实例化
function featured(spec, pts, height) {
  if (!spec.lod || !pts.length) return;
  const go = gl => { let mesh = null; gl.scene.updateMatrixWorld(true); gl.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; }); if (!mesh) return;
    const g = deq(mesh.geometry.clone()); g.applyMatrix4(mesh.matrixWorld); g.computeBoundingBox();
    const b = g.boundingBox, k = height / (b.max.y - b.min.y); g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(k, k, k);
    const m = mesh.material.clone(); m.side = THREE.DoubleSide; m.roughness = .7; m.metalness = 0;
    const im = new THREE.InstancedMesh(g, m, pts.length), o = new THREE.Object3D();
    pts.forEach(([x, z, s], i) => { o.position.set(x, H(x, z), z); o.rotation.set(0, R(0, 6.28), 0); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.castShadow = true; im.receiveShadow = true; im.userData.name = spec.name; scene.add(im); pickables.push(im); };
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  lodPending.push({ cx, cz, name: spec.name, load: () => (lodCache[spec.lod] ||= new Promise(r => loader.load(spec.lod, r, undefined, () => r(null)))).then(gl => gl && go(gl)) });
}
const lodPending = [];                                      // 按距离加载: 走到 45 米内才下载该花坛的 3D 主景株
let lodBusy = 0;
function lodTick() { if (lodBusy >= (MOBILE ? 4 : 10)) return;
  for (let i = lodPending.length - 1; i >= 0; i--) { const e = lodPending[i];
    if (Math.hypot(e.cx - ST.pos.x, e.cz - ST.pos.z) < (e.r || 45) || (ST.pos.y > 30 && !MOBILE)) { lodPending.splice(i, 1); lodBusy++; e.load().finally(() => lodBusy--); if (lodBusy >= (MOBILE ? 4 : 10)) return; } } }                                        // 花丛底下的叶团(最后统一建一个实例网格)
// 十字立牌: 3 张游戏原画交叉立起(魔兽式草丛/野花做法), 法线朝上 → 各角度明暗一致
const cardGeoCache = {};
function cardGeo(aspect) { const key = aspect.toFixed(2); if (cardGeoCache[key]) return cardGeoCache[key];
  const parts = []; for (let k = 0; k < 3; k++) { const g = new THREE.PlaneGeometry(aspect, 1); g.translate(0, .5, 0); g.rotateX(k % 2 ? .32 : -.32); g.rotateY(k * Math.PI / 3);   // 向外微倾: 像一丛花散开, 俯视也看得到花面
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); parts.push(g); }
  return (cardGeoCache[key] = mergeGeometries(parts)); }
function cardMat(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .28, alphaTest: .32, side: THREE.DoubleSide, roughness: .85 });   // 原画本身已画好光影: 加一点自发光接近游戏亮度
  addWind(m, 1.4, true, 1);
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + '|card';
  m.onBeforeCompile = sh => { prev(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.a *= smoothstep(.02, .13, vMapUv.y);                       // 原画底部的泥土阴影渐隐
      diffuseColor.rgb *= mix(.72, 1., smoothstep(.0, .35, vMapUv.y));`); };   // 根部压暗(假环境光遮蔽)
  return m; }
const cardTexCache = {};
function plantBed(spec, pts, scale = 1) {
  if (!pts.length) return;
  const im = new THREE.InstancedMesh(flowerGeo(spec), flowerMat, pts.length), o = new THREE.Object3D(), cc = new THREE.Color();
  pts.forEach(([x, z, s], i) => { const sc = s * scale * R(.8, 1.2);
    o.position.set(x, H(x, z) + R(.05, .18), z); o.rotation.set(R(-.12, .12), R(0, 6.28), R(-.12, .12)); o.scale.setScalar(sc); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    const b = R(.86, 1.12); im.setColorAt(i, cc.setRGB(b, b, b));
    if (i % 3 === 0 && !spec.img) bushPts.push([x + R(-.2, .2), z + R(-.2, .2), sc * R(.5, .75)]); });   // 有原画的花丛自带叶子, 不垫叶团
  im.castShadow = !MOBILE; im.receiveShadow = true; im.userData.name = spec.name; scene.add(im); pickables.push(im);
  if (!spec.img && !spec.bed) return;
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  if (spec.bed) {                                             // ★12-06 有四视图 3D 模型: 整坛种真 3D 花(不用原画十字立牌 → 从上往下看不再是一片片)
    lodPending.push({ cx, cz, r: 60, load: () => (lodCache[spec.bed] ||= new Promise(r => loader.load(spec.bed, r, undefined, () => r(null)))).then(gl => {
      if (!gl) return; let mesh = null; gl.scene.updateMatrixWorld(true); gl.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; }); if (!mesh) return;
      const g = deq(mesh.geometry.clone()); g.applyMatrix4(mesh.matrixWorld); g.computeBoundingBox();
      const b = g.boundingBox, k = .55 / (b.max.y - b.min.y); g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(k, k, k);
      const m = mesh.material.clone(); m.side = THREE.DoubleSide; m.roughness = .7; m.metalness = 0;
      const cm = new THREE.InstancedMesh(g, m, pts.length), q = new THREE.Object3D();
      pts.forEach(([x, z, s2], i) => { const sc = s2 * scale * R(.8, 1.15); q.position.set(x, H(x, z) - .02, z); q.rotation.set(0, R(0, 6.28), 0); q.scale.setScalar(sc); q.updateMatrix(); cm.setMatrixAt(i, q.matrix);
        const bb = R(.9, 1.08); cm.setColorAt(i, cc.setRGB(bb, bb, bb)); });
      cm.castShadow = !MOBILE; cm.receiveShadow = true; cm.userData.name = spec.name; scene.add(cm); pickables.push(cm);
      scene.remove(im); const pi = pickables.indexOf(im); if (pi >= 0) pickables.splice(pi, 1); im.dispose(); }) });
    return; }
  lodPending.push({ cx, cz, r: 60, load: () => (cardTexCache[spec.img] ||= new Promise(res => texLoader.load(spec.img, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }, undefined, () => res(null))))
    .then(t => { if (!t) return;                               // 原画到了: 几何花 → 原画十字立牌
      const asp = t.image.width / t.image.height, cm = new THREE.InstancedMesh(cardGeo(asp), cardMat(t), pts.length), q = new THREE.Object3D();
      pts.forEach(([x, z, s2], i) => { const sc = s2 * scale * R(.75, 1.1) * .62;
        q.position.set(x, H(x, z) - .07 * sc, z); q.rotation.set(0, R(0, 6.28), 0); q.scale.setScalar(sc); q.updateMatrix(); cm.setMatrixAt(i, q.matrix);
        const b = R(.9, 1.08); cm.setColorAt(i, cc.setRGB(b, b, b)); });
      cm.castShadow = false; cm.receiveShadow = true; cm.userData.name = spec.name; scene.add(cm); pickables.push(cm);
      scene.remove(im); const pi = pickables.indexOf(im); if (pi >= 0) pickables.splice(pi, 1); im.dispose(); }) });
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
  if (f.relief) {                                            // 原画浮雕: 游戏原画 + 深度图(png 的 RGB=深度 A=轮廓) → 实时生成隆起网格
    const dimg = new Image(); dimg.src = f.relief + '_d.png';
    Promise.all([new Promise((ok, bad) => { dimg.onload = ok; dimg.onerror = bad; }), texLoader.loadAsync(f.relief + '_a.webp')]).then(([, t]) => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const gw = dimg.width, gh = dimg.height, cv = document.createElement('canvas'); cv.width = gw; cv.height = gh;
      const cx = cv.getContext('2d'); cx.drawImage(dimg, 0, 0); const px = cx.getImageData(0, 0, gw, gh).data;
      const W = size * 1.15, Hh = W * gh / gw, DEP = W * .13, n = gw * gh;
      const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const k = j * gw + i;
        pos[k * 3] = (i / (gw - 1) - .5) * W; pos[k * 3 + 1] = (1 - j / (gh - 1)) * Hh; pos[k * 3 + 2] = px[k * 4] / 255 * DEP;
        uv[k * 2] = i / (gw - 1); uv[k * 2 + 1] = 1 - j / (gh - 1); }
      for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) {
        const a = j * gw + i, b = a + 1, c = a + gw, d = c + 1, q = [a, b, c, d];
        if (q.some(v => px[v * 4 + 3] < 90)) continue;
        const ds = q.map(v => px[v * 4]); if (Math.max(...ds) - Math.min(...ds) > 56) continue;     // 前后景断层处不连(免拉丝)
        idx.push(a, c, b, b, c, d); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, alphaTest: .45, side: THREE.DoubleSide, roughness: .7,
        emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .2 }));
      mesh.castShadow = mesh.receiveShadow = true; mesh.userData.name = f.name; holder.add(mesh); pickables.push(mesh);
      holder.userData.size = Hh;
    }).catch(billboard);
  } else if (f.card) {                                              // 仙品画屏: 红木框 + 屏檐 + 原画屏心(微微自发光)
    // 第二版(12-05): 一体倒圆角大漆框 + 金线内衬 + 弧形上翘屏帽 + 雀替 + 壶门裙板 + 抱鼓墩脚 (旧版=方条拼框, 生硬)
    const W = size * 1.1, Hh = W * 307 / 560, y0 = .62, FW = .17;
    const wood = new THREE.MeshPhysicalMaterial({ color: 0x8a2c20, roughness: .42, clearcoat: .6, clearcoatRoughness: .3 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9b45c, metalness: .7, roughness: .32 });
    const jade = new THREE.MeshPhysicalMaterial({ color: 0x2f7f74, roughness: .45, clearcoat: .5 });
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; holder.add(m); return m; };
    const ext = (shape, d, bv = .025) => { const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 3, curveSegments: 14 });
      g.translate(0, 0, -d / 2); return g; };
    const rrect = (w, h, r, s = new THREE.Shape()) => { const x = -w / 2, y = -h / 2;      // 圆角矩形(做外框/洞)
      s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };
    const ring = (w, h, t, r) => { const s = rrect(w + t * 2, h + t * 2, r); s.holes.push(rrect(w, h, Math.max(.01, r * .35), new THREE.Path())); return s; };
    const cy = y0 + Hh / 2;
    add(ext(ring(W, Hh, FW, .12), .1, .03), wood, 0, cy, 0);                                   // 大漆框
    add(ext(ring(W, Hh, .025, .02), .11, .008), gold, 0, cy, .012);                            // 金线内衬
    const crest = new THREE.Shape(), cw = W / 2 + .5, ch = .2;                                  // 屏帽: 中间拱起、两端上翘
    crest.moveTo(-cw + .08, 0); crest.quadraticCurveTo(0, .06, cw - .08, 0); crest.quadraticCurveTo(cw + .06, .02, cw + .1, .2);
    crest.quadraticCurveTo(cw - .12, .1, cw * .45, ch); crest.quadraticCurveTo(0, ch + .16, -cw * .45, ch);
    crest.quadraticCurveTo(-cw + .12, .1, -cw - .1, .2); crest.quadraticCurveTo(-cw - .06, .02, -cw + .08, 0);
    add(ext(crest, .16, .03), jade, 0, y0 + Hh + FW - .02, 0);
    add(new THREE.SphereGeometry(.085, 16, 12), gold, 0, y0 + Hh + FW + ch + .2, 0);          // 宝珠
    for (const sx of [-1, 1]) add(new THREE.SphereGeometry(.05, 12, 8), gold, sx * (cw + .08), y0 + Hh + FW + .19, 0);
    const brk = new THREE.Shape(), bL = Math.min(.42, W * .16);                                // 雀替(上角卷云托)
    brk.moveTo(0, 0); brk.lineTo(bL, 0); brk.bezierCurveTo(bL * .55, -.03, bL * .35, -.06, bL * .3, -.14); brk.quadraticCurveTo(bL * .12, -.1, .02, -bL * .9); brk.lineTo(0, -bL * .9); brk.lineTo(0, 0);
    for (const sx of [-1, 1]) { const m = add(ext(brk, .05, .01), gold, sx * W / 2, y0 + Hh, .03); m.scale.x = -sx; }
    const apron = new THREE.Shape(), aw = W / 2 + FW, ah = y0 - .2;                             // 壶门裙板(下沿弧形开口)
    apron.moveTo(-aw, 0); apron.lineTo(aw, 0); apron.lineTo(aw, -ah); apron.lineTo(aw * .78, -ah);
    apron.bezierCurveTo(aw * .7, -ah * .35, aw * .35, -ah * .3, aw * .18, -ah * .45); apron.quadraticCurveTo(0, -ah * .2, -aw * .18, -ah * .45);
    apron.bezierCurveTo(-aw * .35, -ah * .3, -aw * .7, -ah * .35, -aw * .78, -ah); apron.lineTo(-aw, -ah); apron.lineTo(-aw, 0);
    add(ext(apron, .06, .015), wood, 0, y0 - FW + .02, 0);
    for (const sx of [-1, 1]) { const px = sx * (W / 2 + FW / 2);
      add(new THREE.CylinderGeometry(.065, .075, y0 - FW + .05, 14), wood, px, (y0 - FW) / 2, 0);   // 立柱
      const drum = new THREE.CylinderGeometry(.2, .2, .14, 24, 1, false, 0, Math.PI); drum.rotateZ(Math.PI / 2); drum.rotateY(Math.PI / 2);
      add(drum, new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: .7 }), px, .0, 0);   // 抱鼓墩
      add(new THREE.CylinderGeometry(.03, .03, .16, 14).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), gold, px, .14, 0); }
    texLoader.load(f.card, t => { t.colorSpace = THREE.SRGBColorSpace;
      const pm = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .32, roughness: .6, side: THREE.DoubleSide });
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(W, Hh), pm); panel.position.set(0, y0 + Hh / 2, 0); panel.userData.name = f.name;
      holder.add(panel); pickables.push(panel); });
    holder.userData.size = y0 + Hh + FW + ch + .3;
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
const HERO_ANIM = { phase: { value: 0 }, walk: { value: 0 }, fly: { value: 0 } };   // 程序化动作: 步态相位 / 走路幅度 / 飞行姿态
function heroStats(geo) {                                   // 量身体: 中轴 x/z、肩宽(上胸那一段的横向宽度)
  const p = geo.attributes.position, bb = geo.boundingBox, L = bb.max.y - bb.min.y, xs = [], zs = [], wide = [];
  for (let i = 0; i < p.count; i += 3) { const hn = (p.getY(i) - bb.min.y) / L; if (hn > .68 && hn < .9) { xs.push(p.getX(i)); zs.push(p.getZ(i)); } }
  const med = a => { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1] || 0; };
  const cx = med(xs), cz = med(zs);
  for (let i = 0; i < p.count; i += 3) { const hn = (p.getY(i) - bb.min.y) / L; if (hn > .66 && hn < .78) wide.push(Math.abs(p.getX(i) - cx)); }
  wide.sort((x, y) => x - y); const sh = Math.max(L * .07, Math.min(L * .2, wide[Math.floor(wide.length * .85)] || L * .12));
  return { cx, cz, sh }; }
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
function heroAnimate(mat, geo) {                         // 程序化动作(顶点着色器): 迈步/扭身/摆袖/飞行飘带/呼吸
      geo.computeBoundingBox(); const bb = geo.boundingBox, st = heroStats(geo);
      mat.customProgramCacheKey = () => 'heroAnim';
      mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uTime: WIND.time, uMove: HERO_MOVE, uPhase: HERO_ANIM.phase, uWalk: HERO_ANIM.walk, uFly: HERO_ANIM.fly,
          uY0: { value: bb.min.y }, uY1: { value: bb.max.y }, uCx: { value: st.cx }, uCz: { value: st.cz }, uSh: { value: st.sh } });
        sh.vertexShader = `uniform float uTime, uMove, uPhase, uWalk, uFly, uY0, uY1, uCx, uCz, uSh;
` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          float L = uY1 - uY0, hn = clamp((position.y - uY0) / L, 0., 1.);
          float sx = position.x - uCx, side = clamp(sx / (uSh * 1.3), -1., 1.), sp = sin(uPhase), cp = cos(uPhase);
          // ① 走路(12-06 用户: 下半身连腿带鞋整体左右甩) → 脚底钉住不动; 只有裙摆中段轻轻交替前后 + 向后拖 + 沿裙周波纹(布料感, 不是整块扭)
          float pin = smoothstep(.0, .12, hn), skirt = (1. - smoothstep(.12, .55, hn)) * pin;
          vec2 rr = vec2(sx, position.z - uCz); float rl = length(rr) + 1e-4, ang = atan(rr.x, rr.y);
          transformed.z += sp * side * skirt * .03 * L * uWalk - skirt * .025 * L * uWalk;
          float rip = sin(ang * 3. + uPhase * 2.) * skirt * .012 * L * uWalk;
          transformed.x += rr.x / rl * rip; transformed.z += rr.y / rl * rip;
          // ② 上身反向轻扭(绕身体中轴)
          float up = smoothstep(.42, .7, hn), tw = -sp * .09 * uWalk * up;
          vec2 q = vec2(transformed.x - uCx, transformed.z - uCz); q = vec2(q.x * cos(tw) - q.y * sin(tw), q.x * sin(tw) + q.y * cos(tw));
          transformed.x = q.x + uCx; transformed.z = q.y + uCz;
          // ③ 手臂/袖子: 与同侧腿反向前后摆, 离肩越远摆得越多
          float arm = smoothstep(.5 * uSh, 1.05 * uSh, abs(sx)) * smoothstep(.36, .46, hn) * (1. - smoothstep(.74, .82, hn));
          float drop = clamp((.8 - hn) / .38, 0., 1.);
          transformed.z -= sp * side * arm * drop * .2 * L * uWalk;
          // ④ 飞行: 裙摆/袖子向后飘扬, 袖子略上扬, 带波浪
          float low = 1. - smoothstep(.08, .62, hn), wave = .75 + .25 * sin(uTime * 4. + hn * 9. + sx / L * 10.5);
          transformed.z -= uFly * (low * low * .13 + arm * drop * .1) * L * wave;
          transformed.y += uFly * (arm * drop * .05 + low * low * .04) * L;
          // ⑤ 呼吸 + 衣袂随风(原有)
          float chest = smoothstep(.6, .7, hn) * (1. - smoothstep(.78, .86, hn));
          transformed.z += sin(uTime * 1.7) * .005 * L * chest;
          // ★12-05: 相位一律用身高归一坐标(gltfpack 量化后 position 是放大的整数 → 原来 position.y*9 相邻顶点相位乱跳 → 走/飞时撕成碎片「水流」)
          // 衣袂随风: 脚底钉住, 振幅随裙周角度变化(不再整块平移 → 不会看着像下半身在甩)
          float amp = (.004 + .008 * uMove) * skirt * L;
          transformed.x += sin(uTime * (2.2 + 3. * uMove) + hn * 15.75 + ang * 2.) * amp;
          transformed.z -= (.5 + .5 * sin(uTime * 3.1 + hn * 12.25 + ang)) * amp * .6;`); }; }
// 12-05: 人物首选「原画浮雕」(正面=游戏立绘+深度隆起, 背面=同轮廓向后隆起+模糊镜像衣服+发色后脑); 没有再退 AI 3D 模型 → 立牌 → 花灵
function heroGLB() { loader.load(CFG.hero_model, gl => { const m = gl.scene; const b = new THREE.Box3().setFromObject(m), s = new THREE.Vector3(); b.getSize(s);
    m.scale.setScalar(HERO_H / s.y); b.setFromObject(m); m.position.y -= b.min.y; const c = new THREE.Vector3(); b.getCenter(c); m.position.x -= c.x; m.position.z -= c.z;
    m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) { o.material.roughness = .75; o.material.metalness = 0;
      o.material.side = THREE.DoubleSide; heroAnimate(o.material, o.geometry); } } });
    m.rotation.y = CFG.hero_model_rot || 0; heroBody.add(m); heroLoaded = true; }, undefined, heroBillboard); }
function heroRelief() {
  const dimg = new Image(); dimg.src = CFG.hero_relief + '_d.png';
  Promise.all([new Promise((ok, bad) => { dimg.onload = ok; dimg.onerror = bad; }), texLoader.loadAsync(CFG.hero_relief + '_a.webp'), texLoader.loadAsync(CFG.hero_relief + '_b.webp')]).then(([, ta, tb]) => {
    for (const t of [ta, tb]) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; }
    const gw = dimg.width, gh = dimg.height, cv = document.createElement('canvas'); cv.width = gw; cv.height = gh;
    const cx = cv.getContext('2d'); cx.drawImage(dimg, 0, 0); const px = cx.getImageData(0, 0, gw, gh).data, n = gw * gh;
    const Hh = HERO_H, W = Hh * gw / gh, DF = W * .3, DB = W * .26;                  // 正面/背面最大隆起(米)
    const pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), fi = [], bi = [];
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const k = j * gw + i, x = (i / (gw - 1) - .5) * W, y = (1 - j / (gh - 1)) * Hh;
      pos.set([x, y, px[k * 4] / 255 * DF], k * 3); pos.set([x, y, -px[k * 4 + 1] / 255 * DB], (n + k) * 3);
      uv.set([i / (gw - 1), 1 - j / (gh - 1)], k * 2); uv.set([i / (gw - 1), 1 - j / (gh - 1)], (n + k) * 2); }
    for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) {
      const a = j * gw + i, b = a + 1, c = a + gw, d = c + 1, q = [a, b, c, d];
      if (q.some(v => px[v * 4 + 3] < 90)) continue;
      const ds = q.map(v => px[v * 4]); if (Math.max(...ds) - Math.min(...ds) < 70) fi.push(a, c, b, b, c, d);   // 正面(断层处不连)
      bi.push(n + a, n + b, n + c, n + b, n + d, n + c); }                                                        // 背面(绕序反 → 法线朝后)
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex([...fi, ...bi]); geo.addGroup(0, fi.length, 0); geo.addGroup(fi.length, bi.length, 1); geo.computeVertexNormals();
    const mk = (t, e) => new THREE.MeshStandardMaterial({ map: t, alphaTest: .45, roughness: .75, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: e });
    const mats = [mk(ta, .22), mk(tb, .12)]; for (const mt of mats) heroAnimate(mt, geo);
    const m = new THREE.Mesh(geo, mats); m.castShadow = m.receiveShadow = true; heroBody.add(m); heroLoaded = true;
  }).catch(() => CFG.hero_model ? heroGLB() : heroBillboard()); }
if (CFG.hero_relief) heroRelief(); else if (CFG.hero_model) heroGLB();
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
const DBG_CAM = (() => { const a = (new URLSearchParams(location.search).get('cam') || '').split(',').map(Number); return a.length === 6 && a.every(isFinite) ? a : null; })(), DBG_REL = new URLSearchParams(location.search).has('rel');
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
  WIND.time.value = now; waterMat.uniforms.uTime.value = now; waterMat.uniforms.uCam.value.copy(camera.position);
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
    const walkW = ST.fly ? 0 : Math.min(1, hv / 3.2) * (run ? 1.25 : 1);
    HERO_ANIM.walk.value += (walkW - HERO_ANIM.walk.value) * Math.min(1, dt * 6);
    HERO_ANIM.fly.value += ((ST.fly ? (hv > 1 ? 1 : .35) : 0) - HERO_ANIM.fly.value) * Math.min(1, dt * 2.5);
    HERO_ANIM.phase.value += dt * (run ? 9.5 : 6.2) * Math.min(1, hv / 2.5 + .05);   // 步频随速度
    const ph = HERO_ANIM.phase.value, ww = HERO_ANIM.walk.value;
    if (ST.fly) { heroBody.rotation.x += ((hv > 1 ? .42 : .06) - heroBody.rotation.x) * Math.min(1, dt * 3); heroBody.position.y = Math.sin(now * 1.8) * .12;
      heroBody.rotation.z += (Math.sin(now * 1.1) * .05 - heroBody.rotation.z) * Math.min(1, dt * 3); }
    else { heroBody.rotation.x += ((hv > .5 ? (run ? .1 : .05) : 0) - heroBody.rotation.x) * Math.min(1, dt * 6);
      heroBody.position.y = Math.abs(Math.cos(ph)) * .045 * ww - .02 * ww;                  // 每迈一步起伏一次
      heroBody.rotation.z = Math.sin(ph) * .01 * ww; }                                      // 12-06: 整身左右摇 .035→.01(看着像下半身在甩)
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
  if (DBG_CAM) { const o = DBG_REL ? hero.position : new THREE.Vector3();          // 预览截图用 ?cam=x,y,z,tx,ty,tz (&rel=1 → 相对人物)
    camera.position.set(DBG_CAM[0], DBG_CAM[1], DBG_CAM[2]).add(o); lookAt = new THREE.Vector3(DBG_CAM[3], DBG_CAM[4], DBG_CAM[5]).add(o); }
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
    k.fish.position.set(x, WATER_Y + k.d * .5 - .05, z); k.fish.lookAt(nx, k.fish.position.y, nz); k.fish.rotateY(Math.PI + Math.sin(now * 2.6 + k.ph) * .07);
    k.tail.rotation.y = Math.sin(now * 2.6 + k.ph - 1.2) * .3; }   // 12-06: 慢摆(快甩像老鼠窜)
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
window.__garden = { ST, scene, camera, lodPending, lodBusy: () => lodBusy, lodTick };
