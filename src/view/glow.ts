import * as THREE from "three";

/** 개발할 때 주소에 ?off=rays,dust 처럼 적으면 그 빛만 끄고 견줘 볼 수 있다: grade, rays, dust, edge, bloom */
const OFF = import.meta.env.DEV && typeof location !== "undefined" ? (new URLSearchParams(location.search).get("off") ?? "").split(",") : [];
export const lit = (name: string) => !OFF.includes(name);

// 색 보정. 모든 재질이 색을 내보내는 마지막 줄에 붙여서, 화면을 한 번 더 그리지 않고도 전체의 색을 바꾼다.
// 어두운 곳은 밤하늘의 파랑으로, 밝은 곳은 조명의 노랑으로 조금 기울이고 명암을 살린다. 곱하기만 하므로 더해서 그리는 빛의 검은 바탕은 검게 남는다
const PLAIN = THREE.ShaderChunk.colorspace_fragment;
if (lit("grade") && !PLAIN.includes("tone_")) THREE.ShaderChunk.colorspace_fragment = `${PLAIN}
{
  vec3 tone_ = clamp(gl_FragColor.rgb, 0.0, 1.0);
  tone_ = mix(tone_, tone_ * tone_ * (3.0 - 2.0 * tone_), 0.24) * 1.05;
  float light_ = dot(tone_, vec3(0.3, 0.59, 0.11));
  tone_ = max(vec3(0.0), mix(vec3(light_), tone_, 1.12));
  gl_FragColor.rgb = tone_ * mix(vec3(0.9, 0.98, 1.14), vec3(1.05, 1.01, 0.95), smoothstep(0.05, 0.6, light_));
}`;

/** 조명탑에서 내야로 내려오는 빛줄기. 언제나 이쪽을 보도록 옆으로만 벌린다 */
export function rays(lamps: THREE.Vector3[]) {
  const pos: number[] = [], aim: number[] = [], at: number[] = [], idx: number[] = [];
  lamps.forEach((p, i) => {
    const to = new THREE.Vector3(p.x * -0.12, 4, -34).sub(p).multiplyScalar(0.82); // 땅에 닿기 전에 사라진다
    for (const [side, far] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
      pos.push(p.x, p.y, p.z);
      aim.push(to.x, to.y, to.z);
      at.push(side, far, i);
    }
    const n = i * 4;
    idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aAim", new THREE.Float32BufferAttribute(aim, 3));
  g.setAttribute("aAt", new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(idx);
  const u = { uTime: { value: 0 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aAim, aAt; varying vec3 vAt; varying float vW;
      void main() {
        vec3 p = position + aAim * aAt.y;
        vec3 side = normalize(cross(aAim, cameraPosition - p));
        vW = mix(4.5, 24.0, aAt.y);
        p += side * aAt.x * vW;
        vAt = vec3(aAt.x * vW, aAt.y, aAt.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec3 vAt; varying float vW;
      void main() {
        float x = vAt.x / vW, edge = 1.0 - x * x;
        // 등마다 나오는 빛이 겹쳐 결이 생긴다
        float comb = 0.62 + 0.22 * sin(x * 9.0 + vAt.z * 2.1 + uTime * 0.13) + 0.16 * sin(x * 21.0 - vAt.z + uTime * 0.21);
        float fade = pow(1.0 - vAt.y, 1.4);
        gl_FragColor = vec4(vec3(1.0, 0.95, 0.84) * edge * edge * comb * fade * 0.5, 1.0);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return { mesh, tick: (t: number) => void (u.uTime.value = t) };
}

/** 조명 속을 떠다니는 날벌레와 먼지. 공으로 착각하지 않게 투구가 지나는 길보다 높은 곳에만 둔다 */
export function dust(n = 90) {
  const g = new THREE.BufferGeometry(), pos: number[] = [], who: number[] = [];
  let seed = 23;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    pos.push((rnd() - 0.5) * 90, 7 + rnd() * 30, -18 - rnd() * 75);
    who.push(rnd(), rnd());
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aWho", new THREE.Float32BufferAttribute(who, 2));
  const u = { uTime: { value: 0 }, uPx: { value: 1 } };
  const mesh = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec2 aWho; uniform float uTime, uPx; varying float vA;
      void main() {
        float t = uTime * (0.25 + aWho.x * 0.4) + aWho.y * 60.0;
        vec3 p = position + vec3(sin(t) * 2.6 + sin(t * 2.7) * 0.7, cos(t * 0.8) * 1.6, sin(t * 0.6 + 2.0) * 2.0);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((0.1 + 0.12 * aWho.x) * projectionMatrix[1][1] * uPx / -mv.z, 1.5, 9.0);
        vA = (0.25 + 0.75 * pow(0.5 + 0.5 * sin(t * 3.1), 2.0)) * 0.5;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.94, 0.8) * vA * max(0.0, 1.0 - d) , 1.0); }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return { mesh, tick(t: number, px: number) { u.uTime.value = t; u.uPx.value = px / 2; } };
}

/** 비네트. 조명탑이 있는 위쪽은 두고, 화면을 통째로 덮지 않고 어두워지는 가장자리만 그린다 */
export function edge() {
  const g = new THREE.RingGeometry(0.78, 1.5, 40, 3);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false,
    vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `varying vec2 vP; void main() { gl_FragColor = vec4(0.016, 0.022, 0.05, 0.6 * smoothstep(0.78, 1.5, length(vP)) * smoothstep(0.75, 0.1, vP.y)); }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

/** 밝은 판 둘레로 번지는 빛 */
export const halo = (w: number, h: number, color: THREE.Color, power: number) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: color.clone().multiplyScalar(power) } },
  vertexShader: `varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec3 uC; varying vec2 vU; void main() { vec2 q = max(abs(vU) - vec2(0.42, 0.3), 0.0) / vec2(0.58, 0.7); float g = max(0.0, 1.0 - length(q)); gl_FragColor = vec4(uC * g * g, 1.0); }`,
}));
