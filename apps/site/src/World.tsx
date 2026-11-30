import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as T from "three";

function rand(i: number) {
  const x = Math.sin(i * 123.37 + 42) * 43758.5453;
  return x - Math.floor(x);
}
const n = 30;
const radius = (i: number) =>
  1 + 0.085 * Math.sin(i * 0.91) + 0.044 * Math.cos(i * 2.42);
function land() {
  const rings = [
    [0.97, 0],
    [1.03, -0.23],
    [0.93, -0.67],
    [0.82, -1.57],
    [0.59, -2.43],
    [0.15, -2.96],
  ];
  const pts = rings.map(([s, y], j) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return [
        Math.cos(a) * 4.75 * radius(i) * s,
        y + (j ? (rand(i + j * 30) - 0.5) * 0.34 : 0),
        Math.sin(a) * 3.68 * radius(i) * s,
      ];
    }),
  );
  const vertices: number[] = [],
    colors: number[] = [];
  const palette = ["#66703c", "#737a45", "#80834c", "#6b7541", "#797f46"];
  const rock = ["#5c5440", "#645c48", "#4b473a", "#746850", "#51493b"];
  function tri(a: number[], b: number[], c: number[], color: string) {
    vertices.push(...a, ...b, ...c);
    const v = new T.Color(color);
    for (let j = 0; j < 3; j++) colors.push(v.r, v.g, v.b);
  }
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n;
    tri([0, 0, 0], pts[0][k], pts[0][i], palette[i % 5]);
    for (let j = 0; j < rings.length - 1; j++) {
      tri(pts[j][i], pts[j][k], pts[j + 1][i], rock[(i + j) % 5]);
      tri(
        pts[j][k],
        pts[j + 1][k],
        pts[j + 1][i],
        rock[Math.floor(rand(i + 11 * j) * 5)],
      );
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}
const box = new T.BoxGeometry(),
  pine = new T.ConeGeometry(1, 1, 6),
  stone = new T.DodecahedronGeometry(1, 0),
  circle = new T.CircleGeometry(1, 36);
const roofShape = new T.Shape();
roofShape.moveTo(-0.5, 0);
roofShape.lineTo(0.5, 0);
roofShape.lineTo(0, 1);
roofShape.closePath();
const roof = new T.ExtrudeGeometry(roofShape, {
  depth: 1,
  bevelEnabled: false,
});
roof.translate(0, 0, -0.5);
const ripple = new T.RingGeometry(0.95, 1, 42);
function Shore() {
  const geo = useMemo(() => {
    const vertices: number[] = [],
      colors: number[] = [];
    const point = (i: number, s: number) => {
      const a = (i / n) * Math.PI * 2;
      return [
        Math.cos(a) * 4.75 * (radius(i) * 0.55 + 0.45) * s,
        -0.33,
        Math.sin(a) * 3.68 * (radius(i) * 0.55 + 0.45) * s,
      ];
    };
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      const a = point(i, 0.74),
        b = point(k, 0.74),
        c = point(i, 1.17 + rand(i + 30) * 0.06),
        d = point(k, 1.17 + rand(k + 30) * 0.06);
      const color = new T.Color(
        ["#425b4a", "#48604f", "#4d6654", "#536957"][i % 4],
      );
      vertices.push(...a, ...b, ...c, ...c, ...b, ...d);
      for (let j = 0; j < 6; j++) colors.push(color.r, color.g, color.b);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <>
      <mesh geometry={geo}>
        <meshStandardMaterial
          vertexColors
          side={T.DoubleSide}
          roughness={0.55}
          transparent
          opacity={0.73}
          depthWrite={false}
        />
      </mesh>
      {Array.from({ length: 28 }, (_, i) => {
        const a = (i / n) * Math.PI * 2,
          s = 1.02 + rand(i + 30) * 0.1;
        return (
          <Block
            key={i}
            p={[Math.cos(a) * 4.75 * s, -0.32, Math.sin(a) * 3.68 * s]}
            s={[0.08 + rand(i + 100) * 0.32, 0.005, 0.014]}
            c={i % 4 ? "#71846b" : "#8b9a76"}
          />
        );
      })}
    </>
  );
}
const mats = new Map<string, T.MeshStandardMaterial>();
function mat(color: string) {
  if (!mats.has(color))
    mats.set(color, new T.MeshStandardMaterial({ color, flatShading: true }));
  return mats.get(color)!;
}
type V = [number, number, number];
function Block({
  p,
  s,
  c,
  g = box,
  r = [0, 0, 0],
}: {
  p: V;
  s: V;
  c: string;
  g?: T.BufferGeometry;
  r?: V;
}) {
  return (
    <mesh position={p} scale={s} rotation={r} geometry={g} material={mat(c)} />
  );
}
function House({
  x,
  z,
  w,
  h,
  d,
  angle = 0,
  tower = false,
}: {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  angle?: number;
  tower?: boolean;
}) {
  return (
    <group position={[x, 0, z]} rotation-y={angle}>
      <Block
        p={[0.11, 0.008, -0.15]}
        s={[w * 0.82, d * 0.83, 1]}
        g={circle}
        r={[-Math.PI / 2, 0, 0]}
        c="#545637"
      />
      <Block p={[0, 0.06, 0]} s={[w + 0.16, 0.14, d + 0.17]} c="#a39778" />
      <Block
        p={[0, h / 2 + 0.1, 0]}
        s={[w, h, d]}
        c={tower ? "#d7c5a1" : "#d9c79f"}
      />
      <Block
        p={[0, h + 0.1, 0]}
        s={[w + 0.2, 0.26, d + 0.18]}
        g={roof}
        c={tower ? "#986045" : "#a4603d"}
      />
      <Block
        p={[-w * 0.29, h + 0.32, -d * 0.25]}
        s={[0.12, 0.39, 0.13]}
        c="#665444"
      />
      <Block
        p={[0, 0.24, d / 2 + 0.015]}
        s={[w * 0.24, 0.33, 0.034]}
        c="#514539"
      />
      {Array.from({ length: tower ? 3 : 1 }, (_, i) => (
        <group key={i}>
          {[-0.29, 0.29].map((j) => (
            <group key={j}>
              <Block
                p={[w * j, 0.35 + i * 0.29, d / 2 + 0.02]}
                s={[0.17, 0.19, 0.032]}
                c="#594b37"
              />
              <Block
                p={[w * j, 0.35 + i * 0.29, d / 2 + 0.041]}
                s={[0.105, 0.128, 0.015]}
                c="#e7ad5e"
              />
              <Block
                p={[w / 2 + 0.018, 0.35 + i * 0.29, d * j]}
                s={[0.035, 0.15, 0.14]}
                c="#8d7546"
              />
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}
function Tree({ x, z, s, i }: { x: number; z: number; s: number; i: number }) {
  return (
    <group position={[x, 0, z]} scale={s} rotation-y={i}>
      <Block p={[0, 0.18, 0]} s={[0.075, 0.36, 0.075]} c="#685038" />
      {[0, 1, 2].map((j) => (
        <Block
          key={j}
          p={[0, 0.41 + j * 0.19, 0]}
          s={[0.25 - j * 0.042, 0.47, 0.25 - j * 0.042]}
          g={pine}
          c={["#394d2a", "#526436", "#657443"][(i + j) % 3]}
        />
      ))}
    </group>
  );
}
function Path({
  a,
  b,
  w = 0.26,
}: {
  a: [number, number];
  b: [number, number];
  w?: number;
}) {
  return (
    <Block
      p={[(a[0] + b[0]) / 2, 0.012, (a[1] + b[1]) / 2]}
      s={[w, 0.028, Math.hypot(a[0] - b[0], a[1] - b[1]) + 0.03]}
      r={[0, Math.atan2(b[0] - a[0], b[1] - a[1]), 0]}
      c="#b5a77a"
    />
  );
}
const houses = [
  { x: 0.38, z: -0.62, w: 1, h: 1.23, d: 0.77, tower: true },
  { x: 1.73, z: 1.31, w: 0.74, h: 0.55, d: 0.65, angle: -0.2 },
  { x: 0.56, z: 1.79, w: 0.64, h: 0.53, d: 0.56, angle: 0.12 },
  { x: -1.3, z: 1.35, w: 0.74, h: 0.53, d: 0.64, angle: 0.3 },
  { x: 2.35, z: 0.18, w: 0.72, h: 0.62, d: 0.66, angle: -0.15 },
  { x: -0.94, z: -1.32, w: 0.68, h: 0.59, d: 0.62, angle: -0.22 },
  { x: 1.57, z: -1.51, w: 0.67, h: 0.56, d: 0.64, angle: 0.19 },
];
function Island({
  simple = false,
  stage = 0,
  task = 0,
}: {
  simple?: boolean;
  stage?: number;
  task?: number;
}) {
  const geo = useMemo(land, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <>
      <Shore />
      <mesh geometry={geo}>
        <meshStandardMaterial vertexColors flatShading side={T.DoubleSide} />
      </mesh>
      <Block
        p={[-2.58, 0.013, -0.36]}
        s={[1.37, 1.23, 1]}
        r={[-Math.PI / 2, 0, 0.17]}
        g={circle}
        c="#394e34"
      />
      <Block
        p={[-2.58, 0.018, -0.36]}
        s={[1.25, 1.1, 1]}
        r={[-Math.PI / 2, 0, 0.17]}
        g={circle}
        c="#50664b"
      />
      {Array.from({ length: simple ? 0 : 16 }, (_, i) => (
        <Block
          key={i}
          p={[
            -2.6 + (rand(i + 91) - 0.5) * 1.5,
            0.022,
            -0.36 + (rand(i + 39) - 0.5) * 1.32,
          ]}
          s={[0.12 + rand(i + 20) * 0.27, 0.006, 0.018]}
          c={i % 2 ? "#65785a" : "#758467"}
        />
      ))}
      {[
        [
          [-2.45, 1.29],
          [-0.38, 0.63],
        ],
        [
          [-0.38, 0.63],
          [1.33, 0.67],
        ],
        [
          [1.33, 0.67],
          [2.8, 0.68],
        ],
        [
          [-0.38, 0.63],
          [-0.18, -0.75],
        ],
        [
          [-0.18, -0.75],
          [0.0, -1.96],
        ],
        [
          [1.33, 0.67],
          [1.1, 1.96],
        ],
        [
          [1.33, 0.67],
          [1.57, -1.9],
        ],
        [
          [-0.18, -0.75],
          [1.52, -0.75],
        ],
      ].map(([a, b], i) => (
        <Path key={i} a={a as [number, number]} b={b as [number, number]} />
      ))}
      {stage === 3 && (
        <group position={[3.35, -0.24, -1.9]} rotation-y={0.42}>
          <Block p={[0, 0, 0]} s={[1.38, 0.37, 1.17]} g={stone} c="#6b7750" />
          <Block
            p={[0.25, 0.23, -0.2]}
            s={[0.64, 0.48, 0.55]}
            g={pine}
            c="#576c3f"
          />
        </group>
      )}
      {(stage === 2 || stage === 4) && (
        <Block
          p={[houses[task].x, 0.032, houses[task].z]}
          s={[0.7, 0.61, 1]}
          r={[-Math.PI / 2, 0, 0]}
          g={ripple}
          c="#e6d072"
        />
      )}
      {houses.slice(0, simple ? 3 : 7).map((h) => (
        <House key={h.x} {...h} />
      ))}
      {Array.from({ length: simple ? 17 : 65 }, (_, i) => {
        const a = i * 2.39996,
          r = 0.28 + rand(i + 22) * 0.65,
          x = Math.cos(a) * r * 4.58,
          z = Math.sin(a) * r * 3.3;
        if (
          (x > -3.95 && x < -1.38 && z > -1.63 && z < 0.89) ||
          houses.some((h) => Math.hypot(x - h.x, z - h.z) < 0.69) ||
          (Math.abs(z - 0.66) < 0.29 && x > -2.5 && x < 2.9) ||
          Math.abs(x + 0.2) < 0.38
        )
          return null;
        return <Tree key={i} x={x} z={z} s={0.54 + rand(i + 5) * 0.65} i={i} />;
      })}
      {Array.from({ length: simple ? 0 : 44 }, (_, i) => {
        const a = i * 2.39996,
          r = 0.67 + rand(i + 2) * 0.26;
        return (
          <Block
            key={i}
            p={[Math.cos(a) * r * 4.55, 0.06, Math.sin(a) * r * 3.36]}
            s={[
              0.08 + rand(i) * 0.21,
              0.07 + rand(i + 10) * 0.14,
              0.09 + rand(i + 20) * 0.17,
            ]}
            r={[i, i, 0]}
            c={i % 2 ? "#9b9072" : "#535d35"}
            g={stone}
          />
        );
      })}
    </>
  );
}
function System({
  stage,
  task,
  turn,
  motion,
}: {
  stage: number;
  task: number;
  turn: number;
  motion: boolean;
}) {
  const main = useRef<T.Group>(null),
    satellites = useRef<T.Group>(null);
  const aspect = useThree(({ size }) => size.width / Math.max(size.height, 1));
  const frame = Math.min(1.05, Math.max(0.58, aspect));
  const invalidate = useThree(({ invalidate }) => invalidate);
  useEffect(() => {
    invalidate();
  }, [stage, task, turn, frame, motion, invalidate]);
  useFrame(({ clock }, dt) => {
    if (!main.current || !satellites.current) return;
    const heading = [0, 0.24, -0.2, 0.39, -0.32, 0.09][stage] ?? 0;
    const k = motion ? 1 - Math.exp(-Math.max(dt, 0.008) * 4) : 1;
    main.current.rotation.y = T.MathUtils.lerp(
      main.current.rotation.y,
      heading +
        (turn * Math.PI) / 6 +
        (motion ? Math.sin(clock.elapsedTime * 0.36) * 0.045 : 0),
      k,
    );
    main.current.position.y =
      0.34 + (motion ? Math.sin(clock.elapsedTime * 0.67) * 0.08 : 0);
    const size =
      (stage === 5 ? 0.67 : stage === 2 || stage === 4 ? 1.1 : 1) * frame;
    main.current.scale.setScalar(
      T.MathUtils.lerp(main.current.scale.x, size, k),
    );
    satellites.current.scale.setScalar(
      T.MathUtils.lerp(satellites.current.scale.x, stage === 5 ? frame : 0, k),
    );
  });
  return (
    <>
      <group ref={main} scale={frame} position-y={0.34}>
        <Island stage={stage} task={task} />
      </group>
      <group ref={satellites} scale={0} visible={stage === 5}>
        <group position={[-4.5, 0.85, -2.1]} scale={0.27}>
          <Island simple />
        </group>
        <group position={[4.6, -0.5, 1.3]} scale={0.29}>
          <Island simple />
        </group>
      </group>
    </>
  );
}
export default function World({
  stage,
  task,
  turn,
  motion,
  visible,
  onReady,
  onFail,
}: {
  stage: number;
  task: number;
  turn: number;
  motion: boolean;
  visible: boolean;
  onReady: () => void;
  onFail: () => void;
}) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={motion && visible ? "always" : "demand"}
      camera={{ position: [8, 6.7, 12.5], fov: 37, near: 0.1, far: 100 }}
      fallback={null}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", onFail, {
          once: true,
        });
        onReady();
      }}
      aria-hidden="true"
    >
      <ambientLight intensity={0.65} color="#e6ddbd" />
      <hemisphereLight args={["#fff0d3", "#696454", 1.48]} />
      <directionalLight
        position={[-5, 8, 5]}
        intensity={1.85}
        color="#ffdfad"
      />
      <directionalLight
        position={[5, 3, -5]}
        intensity={0.76}
        color="#c9c797"
      />
      <System
        stage={stage}
        task={task}
        turn={turn}
        motion={motion && visible}
      />
      <OrbitControls
        enablePan={false}
        enableZoom={false}
        enableDamping={motion}
        minPolarAngle={0.51}
        maxPolarAngle={1.23}
      />
    </Canvas>
  );
}
