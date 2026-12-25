// 새로 만든 타자의 몸. 블렌더에서 구운 파일(scripts/player)을 읽고 색을 입힌다. 뼈대와 동작은 people.ts와 같이 쓴다
import * as THREE from "three";
import faceUrl from "../assets/face.webp";
import bodyUrl from "../assets/hero.bin?url";
import mapUrl from "../assets/hero.webp";

/** 부위의 차례. scripts/player/export.py의 SLOTS와 같다 */
export const HERO_SLOTS = ["skin", "shirt", "arm", "pants", "sock", "shoe", "hand", "sole", "belt", "buckle", "guard", "helmet"] as const;
export type HeroSlot = (typeof HERO_SLOTS)[number];

export interface Hero { body: THREE.BufferGeometry; map: THREE.Texture; face: THREE.Texture }

export async function loadHero(): Promise<Hero> {
  const pic = async (url: string) => {
    const t = await new THREE.TextureLoader().loadAsync(url);
    t.anisotropy = 4;
    return t;
  };
  const read = async () => {
    const res = await fetch(bodyUrl);
    if (!res.ok) throw new Error(`타자 모델을 불러오지 못함: ${res.status}`);
    const b = await res.arrayBuffer();
    const [nv, ni] = new Uint32Array(b, 0, 2);
    const g = new THREE.BufferGeometry();
    let o = 16;
    g.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(new Int16Array(b, o, nv * 3), (x) => x / 16000), 3));
    o += nv * 6 + (nv % 2) * 2;
    const n = new THREE.InterleavedBuffer(new Int8Array(b, o, nv * 4), 4);
    g.setAttribute("normal", new THREE.InterleavedBufferAttribute(n, 3, 0, true));
    g.setAttribute("slot", new THREE.InterleavedBufferAttribute(n, 1, 3));
    o += nv * 4;
    g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint8Array(b, o, nv * 4), 4));
    o += nv * 4;
    g.setAttribute("skinWeight", new THREE.BufferAttribute(new Uint8Array(b, o, nv * 4), 4, true));
    o += nv * 4;
    g.setAttribute("uv", new THREE.BufferAttribute(new Uint16Array(b, o, nv * 2), 2, true));
    o += nv * 4;
    return g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o, ni), 1));
  };
  const [body, map, face] = await Promise.all([read(), pic(mapUrl), pic(faceUrl)]);
  return { body, map, face };
}

export function heroMaterial(num: THREE.Texture, lit: { value: number }, pin: { value: THREE.Vector4 }) {
  const kit = HERO_SLOTS.map(() => new THREE.Color());
  const trim = new THREE.Color(), accent = new THREE.Color();
  const map = { value: null as THREE.Texture | null }, face = { value: null as THREE.Texture | null };
  const mat = new THREE.MeshLambertMaterial();
  mat.customProgramCacheKey = () => "hero";
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uKit: { value: kit }, uTrim: { value: trim }, uAccent: { value: accent }, uNum: { value: num }, uLit: lit, uPin: pin, uMap: map, uFace: face });
    s.vertexShader = `attribute float slot; uniform vec3 uKit[${HERO_SLOTS.length}]; varying vec3 vKit, vRest; varying vec2 vAt; varying float vBack, vSlot;\n${s.vertexShader}`
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvKit = uKit[int(slot + 0.5)]; vRest = position; vAt = uv; vBack = -normal.z; vSlot = slot;");
    s.fragmentShader = `uniform vec4 uPin; uniform vec3 uTrim, uAccent; uniform float uLit; uniform sampler2D uNum, uMap, uFace; varying vec3 vKit, vRest; varying vec2 vAt; varying float vBack, vSlot;
      #define IS(n) step(abs(vSlot - n), 0.5)\n${s.fragmentShader}`
      .replace("#include <color_fragment>", /* glsl */ `
        vec3 baked = texture2D(uMap, vAt).xyz;
        diffuseColor.rgb = vKit;
        float px = fwidth(vRest.y) + 0.0006;
        float ax = abs(vRest.x);
        float skin = IS(0.0), shirt = IS(1.0), pants = IS(3.0);
        // 얼굴 그림은 앞에서 비추듯 입히고, 옆과 뒤로 갈수록 살색만 남긴다
        vec2 fu = vec2(vRest.x / 0.16 + 0.5, (vRest.y - 1.53) / 0.16);
        float front = skin * smoothstep(0.12, 0.45, -vBack) * step(0.0, min(fu.x, fu.y)) * step(max(fu.x, fu.y), 1.0);
        vec3 paint = texture2D(uFace, fu).rgb;
        diffuseColor.rgb *= mix(vec3(1.0), paint * paint * 2.5, front);
        // 헬멧 아래로 보이는 짧은 머리
        float nape = skin * smoothstep(1.578, 1.586, vRest.y) * smoothstep(0.004, -0.012, vRest.z - (vRest.y - 1.6) * 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.016, 0.012), nape * 0.95);
        // 소매 끝의 띠, 옷깃, 앞단추 선
        float along = (ax - 0.172) * 0.6507 + (1.415 - vRest.y) * 0.7592;
        float edge = fwidth(along) + 0.0006;
        float sleeve = shirt * step(0.2, ax);
        diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, sleeve * smoothstep(0.150 - edge, 0.150, along) * (1.0 - smoothstep(0.174, 0.174 + edge, along)));
        float rr = length(vec2(vRest.x, vRest.z + 0.012));
        float lip = 1.5 + 0.024 * clamp(-(vRest.z + 0.012) / 0.06, -1.2, 1.0) + 1.5 * max(rr - 0.072, 0.0) - 0.030 - vRest.y; // 옷깃에서 내려온 거리
        float ring = fwidth(lip) + 0.0004;
        float pipe = (1.0 - smoothstep(0.0024, 0.0024 + ring, abs(lip))) * step(rr, 0.12);
        pipe = max(pipe, (1.0 - smoothstep(0.0014, 0.0014 + fwidth(ax) + 0.0003, abs(ax - 0.0165))) * step(0.0, lip) * step(0.0, vRest.z));
        diffuseColor.rgb = mix(diffuseColor.rgb, uTrim, shirt * step(ax, 0.2) * pipe * 0.6);
        diffuseColor.rgb *= 1.0 - 0.55 * shirt * step(1.44, vRest.y) * step(rr, 0.1) * vIn;
        // 바지 옆줄
        float seam = abs(vRest.z - 0.003);
        diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, pants * step(0.11, ax) * step(vRest.y, 1.03) * (1.0 - smoothstep(0.0095, 0.0095 + fwidth(vRest.z) + 0.0006, seam)) * step(0.35, vSide));
        // 세로줄 옷
        float limb = step(vRest.y, 0.94);
        float turn = limb > 0.5 ? atan(ax - 0.1, vRest.z) * 0.0828 : atan(vRest.x, vRest.z + 0.02) * 0.1433;
        float gap = limb > 0.5 ? 0.04002 : 0.04093;
        float lane = abs(fract(turn / gap) - 0.5) * gap;
        float fine = 0.7 * (fwidth(vRest.x) + fwidth(vRest.z)) + 0.0006;
        diffuseColor.rgb = mix(diffuseColor.rgb, uPin.rgb, uPin.a * max(shirt * step(ax, 0.2) * step(0.0, lip), pants) * (1.0 - smoothstep(0.0017, 0.0017 + fine, lane)) * min(1.0, 0.006 / fine) * 0.8);
        // 등번호
        vec2 nu = vec2(0.5 - vRest.x / 0.23, (vRest.y - 1.15) / 0.23);
        float on = shirt * step(0.15, vBack) * step(0.0, min(nu.x, nu.y)) * step(max(nu.x, nu.y), 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, uTrim, on * texture2D(uNum, nu).a);
        diffuseColor.rgb *= mix(mix(0.42, 0.62, skin), 1.0, baked.z) * uLit;`)
      .replace("varying float vBack, vSlot;", "varying float vBack, vSlot, vSide, vIn;")
      .replace("#include <normal_fragment_maps>", /* glsl */ `
        // 구운 옷 주름과 눈코입의 굴곡
        vec3 px1 = dFdx(-vViewPosition), px2 = dFdy(-vViewPosition);
        vec2 u1 = dFdx(vAt), u2 = dFdy(vAt);
        vec3 c1 = cross(px2, normal), c2 = cross(normal, px1);
        vec3 tx = c1 * u1.x + c2 * u2.x, ty = c1 * u1.y + c2 * u2.y;
        float tl = max(dot(tx, tx), dot(ty, ty));
        vec2 bump = baked.xy * 2.0 - 1.0;
        if (tl > 0.0) normal = normalize((tx * bump.x + ty * bump.y) * inversesqrt(tl) + normal * sqrt(max(0.05, 1.0 - dot(bump, bump))));`)
      .replace("#include <opaque_fragment>", /* glsl */ `
        vec3 see = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(dot(normal, see), 0.0, 1.0), 3.0);
        outgoingLight += (diffuseColor.rgb * 0.7 + 0.05) * rim * (0.35 + 0.65 * clamp(vRest.y, 0.0, 1.0));
        #if NUM_DIR_LIGHTS > 0
          // 헬멧의 광택, 벨트와 신발의 옅은 광택
          float shine = clamp(dot(normal, normalize(see + directionalLights[0].direction)), 0.0, 1.0);
          outgoingLight += uLit * (IS(11.0) * (0.55 * pow(shine, 90.0) + 0.09 * pow(shine, 12.0)) + (IS(5.0) + IS(8.0) + 3.0 * IS(9.0)) * 0.08 * pow(shine, 24.0) + skin * 0.03 * pow(shine, 14.0));
        #endif
        #include <opaque_fragment>`);
    s.vertexShader = s.vertexShader.replace("varying float vBack, vSlot;", "varying float vBack, vSlot, vSide, vIn;").replace("vSlot = slot;", "vSlot = slot; vSide = sign(position.x) * normal.x; vIn = step(dot(normal.xz, position.xz + vec2(0.0, 0.012)), -0.02);");
  };
  return { mat, kit, trim, accent, wear(h: Hero) { map.value = h.map; face.value = h.face; } };
}
