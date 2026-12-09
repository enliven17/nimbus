import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { getTheme, subscribeTheme } from "../lib/activeTheme";
import { isPowerSave, isStill, subscribeLifecycle } from "../lib/lifecycle";
import { orbColors } from '../lib/theme';
import { on } from "../native";

export interface MarbledFluidOrbProps {
  className?: string;
  size?: number;
  speed?: number;
  /** Animate. Off draws one still frame (used when another orb is already moving on screen). */
  live?: boolean;
  /** Also animate for this many ms after mounting, then hold still unless `live`. */
  intro?: number;
  /** Gets the last frame as a PNG data URL when the WebGL context is released, to show in its place. */
  onPoster?: (url: string) => void;
}

const vertexShader = `
uniform float uTime;
varying vec3 vNormal;
varying vec3 vPosition;
varying vec3 vWorldPosition;
varying vec2 vUv;

void main() {
  vNormal = normalize(normalMatrix * normal);
  vPosition = position;
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const fragmentShader = `
uniform float uTime;
uniform vec3 uPeach;
uniform vec3 uPink;
uniform vec3 uCoral;
uniform vec3 uViolet;
uniform vec3 uLilac;
varying vec3 vNormal;
varying vec3 vPosition;
varying vec3 vWorldPosition;
varying vec2 vUv;

// Classic 3D Simplex Noise
vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x, 289.0);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}
float snoise(vec3 v){
  const vec2  C = vec2(1.0/6.0, 1.0/3.0);
  const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + 1.0 * C.xxx;
  vec3 x2 = x0 - i2 + 2.0 * C.xxx;
  vec3 x3 = x0 - 1.0 + 3.0 * C.xxx;
  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3  ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z *ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ *ns.x + ns.yyyy;
  vec4 y = y_ *ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0)*2.0 + 1.0;
  vec4 s1 = floor(b1)*2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
  vec3 p0 = vec3(a0.xy,h.x);
  vec3 p1 = vec3(a0.zw,h.y);
  vec3 p2 = vec3(a1.xy,h.z);
  vec3 p3 = vec3(a1.zw,h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}

// 3D rotation around an arbitrary unit axis
mat3 rotateAxis(vec3 axis, float angle) {
  axis = normalize(axis);
  float s = sin(angle);
  float c = cos(angle);
  float oc = 1.0 - c;
  return mat3(
    oc * axis.x * axis.x + c,           oc * axis.x * axis.y - axis.z * s,  oc * axis.z * axis.x + axis.y * s,
    oc * axis.x * axis.y + axis.z * s,  oc * axis.y * axis.y + c,           oc * axis.y * axis.z - axis.x * s,
    oc * axis.z * axis.x - axis.y * s,  oc * axis.y * axis.z + axis.x * s,  oc * axis.z * axis.z + c
  );
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorldPosition);

  // Time & smooth tumbling rotation
  float t = uTime * 0.35;
  vec3 axis = normalize(vec3(0.35, 1.0, 0.25));
  mat3 rot = rotateAxis(axis, t * 0.50);

  // Smooth rotated coordinates
  vec3 p = rot * vPosition;

  // Pure, buttery smooth harmonic waves (ZERO noise grain, ZERO sparkles)
  float h1 = sin(p.x * 1.1 + p.y * 0.9 + t * 0.45);
  float h2 = cos(p.y * 1.2 - p.z * 0.8 - t * 0.38);
  float h3 = sin(p.z * 1.0 + p.x * 0.7 + t * 0.30);

  // Broad sweeping marble fold
  float marbleFold = sin(p.y * 1.8 + h1 * 1.2 + h2 * 0.8 + t * 0.25);
  float marbleFold2 = cos(p.x * 1.6 - h3 * 1.1 + h1 * 0.6 - t * 0.20);
  float violetFold = sin(p.z * 1.5 + p.y * 0.8 - t * 0.35);

  // Colors sampled from reference video:
  // - Pure alabaster milk white (#FFFDF8)
  // - Warm pastel apricot peach (#FFAF88)
  // - Soft glowing coral rose (#FF4B6E)
  // - Vibrant candy ruby (#FF2654)
  // - Muted soft lilac violet (#B965D8)
  vec3 colMilk = vec3(0.99, 0.985, 0.98);
  // The five tints come from the theme (Peach keeps the values above)
  vec3 colPeach = uPeach;
  vec3 colPink = uPink;
  vec3 colCoral = uCoral;
  vec3 colViolet = uViolet;
  vec3 colLilac = uLilac;

  // Buttery continuous gradient blending (wide smoothstep transitions)
  float blendPeach = smoothstep(-0.8, 0.4, marbleFold);
  float blendPink = smoothstep(-0.4, 0.6, marbleFold2);
  float blendCoral = smoothstep(0.1, 0.85, marbleFold * marbleFold2);
  float blendViolet = smoothstep(0.05, 0.75, violetFold);
  float blendLilac = smoothstep(-0.2, 0.6, h3);

  vec3 marbleColor = mix(colMilk, colPeach, blendPeach * 0.90);
  marbleColor = mix(marbleColor, colPink, blendPink * 0.85);
  marbleColor = mix(marbleColor, colCoral, blendCoral * 0.92);
  marbleColor = mix(marbleColor, colViolet, blendViolet * 0.75);
  marbleColor = mix(marbleColor, colLilac, blendLilac * 0.30);

  // Soft satin / matte lighting (diffuse wrap, zero specular sparkles)
  float NdotV = max(dot(N, V), 0.0);
  vec3 lightDir = normalize(vec3(0.5, 0.8, 1.0));
  float diffuse = max((dot(N, lightDir) + 0.4) / 1.4, 0.0);
  vec3 finalColor = marbleColor * (0.88 + 0.12 * diffuse);

  // Soft milky rim falloff (smooth 3D depth)
  float softRim = pow(1.0 - NdotV, 2.8);
  finalColor = mix(finalColor, colMilk, softRim * 0.32);

  gl_FragColor = vec4(finalColor, 1.0);
}
`;

const UNIFORMS = ["uPeach", "uPink", "uCoral", "uViolet", "uLilac"] as const;

/** Frame budget: 30 fps while busy, 15 fps idle. */
const frameMs = (speed: number) => (speed > 1 ? 1000 / 30 : 1000 / 15);
/** Hidden or under a sheet this long: give the WebGL context back and keep a picture of the last frame. */
const RELEASE_AFTER_MS = 30_000;

export default function MarbledFluidOrb({ className = "", size = 40, speed = 1.0, live = false, intro = 0, onPoster }: MarbledFluidOrbProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Refs, so changing speed or live does not rebuild the WebGL scene
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const liveRef = useRef(live);
  liveRef.current = live;
  const posterRef = useRef(onPoster);
  posterRef.current = onPoster;
  const kick = useRef<() => void>(() => {});

  useEffect(() => { kick.current(); }, [live, speed]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const dims = () => [container.clientWidth || size, container.clientHeight || size] as const;
    const [width, height] = dims();

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
    camera.position.set(0, 0, 4.4);
    let renderer: THREE.WebGLRenderer | null = null;

    const group = new THREE.Group();
    scene.add(group);
    const geometry = new THREE.SphereGeometry(1.22, 48, 48);
    const colors = () => orbColors(getTheme());
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uTime: { value: 0 },
        ...Object.fromEntries(UNIFORMS.map((name, i) => [name, { value: new THREE.Vector3(...colors()[i]) }])),
      },
    });
    group.add(new THREE.Mesh(geometry, material));

    const tmp = new THREE.Vector3();
    let target = colors();
    let shaderTime = 0;
    let last = performance.now();
    const introUntil = last + intro;
    let visible = true;
    let timer = 0;
    let raf = 0;
    let release = 0;
    let dragging = false;
    let prev = { x: 0, y: 0 };
    let spin = { x: 0, y: 0.0035 };

    const attach = () => {
      if (renderer) return;
      const [w, h] = dims();
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h);
      container.appendChild(renderer.domElement);
    };

    const draw = (blend: number) => {
      if (!renderer) return;
      UNIFORMS.forEach((name, i) => (material.uniforms[name].value as THREE.Vector3).lerp(tmp.set(...target[i]), blend));
      renderer.render(scene, camera);
    };

    const step = (now: number) => {
      raf = 0;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      shaderTime += dt * speedRef.current * 1.4;
      material.uniforms.uTime.value = shaderTime;
      if (!dragging) {
        group.rotation.y += spin.y;
        group.rotation.x += spin.x;
        spin = { x: THREE.MathUtils.lerp(spin.x, 0, 0.08), y: THREE.MathUtils.lerp(spin.y, 0.0035, 0.08) };
      }
      // Ease toward the theme colours, so theme and album changes blend instead of snapping
      draw(0.15);
      schedule();
    };

    // setTimeout paces frames, so idle seconds cost a handful of callbacks instead of 60
    function schedule() {
      if (timer || raf || !renderer) return;
      const wanted = liveRef.current || performance.now() < introUntil;
      if (!wanted || !visible || isStill() || isPowerSave()) return;
      timer = window.setTimeout(() => {
        timer = 0;
        raf = requestAnimationFrame(step);
      }, frameMs(speedRef.current));
    }
    const stop = () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      timer = raf = 0;
    };

    /** Frees the WebGL context; the caller shows the last frame as a picture until it comes back. */
    const detach = () => {
      if (!renderer) return;
      stop();
      // Read back in the same task as the render, so no preserveDrawingBuffer is needed
      renderer.render(scene, camera);
      posterRef.current?.(renderer.domElement.toDataURL());
      renderer.domElement.remove();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer = null;
    };

    /** Seen and asked to move (or just seen again): rebuild a released context first. */
    kick.current = () => {
      if (!renderer && !isStill()) {
        attach();
        draw(1);
      }
      last = performance.now();
      schedule();
    };

    /** Still for long (behind another app or under a sheet): release, keeping a picture of the last frame. */
    const onLifecycle = () => {
      clearTimeout(release);
      if (!isStill()) return kick.current();
      stop();
      release = window.setTimeout(() => isStill() && detach(), RELEASE_AFTER_MS);
    };

    attach();
    draw(1);
    schedule();

    const offTheme = subscribeTheme(() => {
      target = colors();
      // a still orb jumps straight to the new colours; a live one blends in its next frames
      if (!timer && !raf) draw(1);
    });
    const offLife = subscribeLifecycle(onLifecycle);
    // Android is short of memory: let go now, it comes back the next time home is shown
    const offTrim = on("trim", detach);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) kick.current();
      else stop();
    });
    io.observe(container);

    const ro = new ResizeObserver(() => {
      const [w, h] = dims();
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer?.setSize(w, h);
      draw(1);
    });
    ro.observe(container);

    const onDown = (e: PointerEvent) => {
      dragging = true;
      prev = { x: e.clientX, y: e.clientY };
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev = { x: e.clientX, y: e.clientY };
      group.rotation.y += dx * 0.01;
      group.rotation.x += dy * 0.01;
      spin = { x: dy * 0.003, y: dx * 0.003 };
      if (!timer && !raf) draw(1);
    };
    const onUp = () => {
      dragging = false;
    };
    container.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    return () => {
      stop();
      clearTimeout(release);
      offTheme();
      offLife();
      offTrim();
      io.disconnect();
      ro.disconnect();
      container.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (renderer) {
        renderer.domElement.remove();
        renderer.dispose();
        renderer.forceContextLoss();
      }
      geometry.dispose();
      material.dispose();
    };
  }, [size]);

  return (
    <div className={`relative flex items-center justify-center ${className}`} style={{ width: size, height: size }}>
      <div ref={containerRef} className="flex h-full w-full items-center justify-center overflow-hidden rounded-full" />
    </div>
  );
}
