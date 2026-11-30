import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bounds,
  ContactShadows,
  Edges,
  Grid,
  Html,
  OrbitControls,
  RoundedBox,
  useBounds,
} from '@react-three/drei';
import { Canvas as ThreeCanvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { CITY_THEMES, type CityPalette } from './cityTheme';
import type { BuildingIcon, CityBuilding, CityDistrict } from './layout';

export type CityQuality = 'high' | 'low';

interface CitySceneProps {
  districts: CityDistrict[];
  buildings: CityBuilding[];
  selectedNodeId: string | null;
  pulsingIds: Set<string>;
  resetTick: number;
  isDark: boolean;
  quality: CityQuality;
  reducedMotion: boolean;
  onSelect: (id: string | null) => void;
  onHover: (b: CityBuilding | null) => void;
  onSlowFrame: () => void;
}

function colorsForBuilding(b: CityBuilding, p: CityPalette): { body: string; emissive: string; edge: string } {
  if (b.node.type === 'claim') {
    const c =
      b.status === 'supported'
        ? p.claim.supported
        : b.status === 'disputed'
          ? p.claim.disputed
          : b.status === 'stale'
            ? p.claim.stale
            : p.claim.untested;
    return { body: c.body, emissive: c.emissive, edge: '#ffffff' };
  }
  if (b.node.type === 'paper') return { body: p.paper.body, emissive: p.paper.rim, edge: p.paper.rim };
  if (b.node.type === 'scar') return { body: p.scar.body, emissive: p.scar.crack, edge: p.scar.crack };
  if (b.node.type === 'success') return { body: p.success.body, emissive: p.success.body, edge: p.success.cap };
  if (b.node.type === 'experiment') return { body: p.experiment.body, emissive: p.experiment.emissive, edge: p.experiment.body };
  return { body: b.color, emissive: b.color, edge: '#cbd5e1' };
}

const RoofMarker = memo(function RoofMarker({
  icon,
  y,
  color,
}: {
  icon: BuildingIcon;
  y: number;
  color: string;
}) {
  if (icon === 'check') {
    return (
      <group position={[0, y + 0.05, 0]}>
        <mesh position={[-0.08, 0, 0.04]} rotation={[0, 0.6, 0]}>
          <boxGeometry args={[0.18, 0.04, 0.06]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} />
        </mesh>
        <mesh position={[0.08, 0, -0.02]} rotation={[0, -0.75, 0]}>
          <boxGeometry args={[0.32, 0.04, 0.06]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} />
        </mesh>
      </group>
    );
  }
  if (icon === 'cross') {
    return (
      <group position={[0, y + 0.05, 0]}>
        <mesh rotation={[0, Math.PI / 4, 0]}>
          <boxGeometry args={[0.34, 0.04, 0.06]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} />
        </mesh>
        <mesh rotation={[0, -Math.PI / 4, 0]}>
          <boxGeometry args={[0.34, 0.04, 0.06]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} />
        </mesh>
      </group>
    );
  }
  if (icon === 'clock') {
    return (
      <group position={[0, y + 0.05, 0]}>
        <mesh position={[0, 0, -0.05]}>
          <boxGeometry args={[0.06, 0.04, 0.16]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <mesh position={[0.07, 0, 0]}>
          <boxGeometry args={[0.14, 0.04, 0.06]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
      </group>
    );
  }
  return (
    <mesh position={[0, y + 0.05, 0]}>
      <boxGeometry args={[0.14, 0.04, 0.14]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4} />
    </mesh>
  );
});

const DashedOutline = memo(function DashedOutline({
  w,
  h,
  d,
  color,
}: {
  w: number;
  h: number;
  d: number;
  color: string;
}) {
  const { geom, mat } = useMemo(() => {
    const box = new THREE.BoxGeometry(w, h, d);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    const material = new THREE.LineDashedMaterial({ color, dashSize: 0.2, gapSize: 0.12 });
    return { geom: edges, mat: material };
  }, [color, d, h, w]);

  useEffect(() => {
    return () => {
      geom.dispose();
      mat.dispose();
    };
  }, [geom, mat]);

  const ref = useRef<THREE.LineSegments>(null);
  useEffect(() => {
    ref.current?.computeLineDistances();
  }, [geom]);

  return <lineSegments ref={ref} geometry={geom} material={mat} />;
});

const BuildingMesh = memo(function BuildingMesh({
  building,
  index,
  palette,
  selected,
  hovered,
  pulsing,
  quality,
  reducedMotion,
  onSelect,
  onHover,
}: {
  building: CityBuilding;
  index: number;
  palette: CityPalette;
  selected: boolean;
  hovered: boolean;
  pulsing: boolean;
  quality: CityQuality;
  reducedMotion: boolean;
  onSelect: (id: string) => void;
  onHover: (b: CityBuilding | null) => void;
}) {
  const { width, height, depth, node, icon, simulated, confidence } = building;
  const { body, emissive, edge } = colorsForBuilding(building, palette);
  const { invalidate } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const animStartRef = useRef<number | null>(null);
  const lastHeightRef = useRef<number>(height);

  // Subtle rise-in animation on mount or confidence change (500ms, staggered 40ms)
  useEffect(() => {
    if (reducedMotion || !groupRef.current) return;
    if (lastHeightRef.current !== height || animStartRef.current === null) {
      lastHeightRef.current = height;
      animStartRef.current = performance.now() + Math.min(index, 24) * 40;
      groupRef.current.scale.y = 0.01;
      invalidate();
    }
  }, [height, index, invalidate, reducedMotion]);

  useFrame(() => {
    if (reducedMotion || !groupRef.current || animStartRef.current === null) return;
    const now = performance.now();
    const elapsed = now - animStartRef.current;
    if (elapsed < 0) {
      invalidate();
      return;
    }
    const t = Math.min(1, elapsed / 500);
    const eased = 1 - Math.pow(1 - t, 3);
    groupRef.current.scale.y = Math.max(0.01, eased);
    if (t < 1) {
      invalidate();
    } else {
      groupRef.current.scale.y = 1;
      animStartRef.current = null;
    }
  });

  const isClaim = node.type === 'claim';
  const isPaper = node.type === 'paper';
  const isScar = node.type === 'scar';
  const isSuccess = node.type === 'success';
  const isExp = node.type === 'experiment';
  const isRunningExp = isExp && node.metadata?.status === 'running';
  const showDetail = quality === 'high';
  const showGlowShell =
    showDetail && isClaim && (building.status === 'supported' || building.status === 'disputed');
  const windowCount = showDetail && isClaim ? (height > 2.2 ? 4 : 3) : 0;
  const windowEmissive = 0.25 + (confidence ?? 0.5) * 0.75;

  return (
    <group position={[building.x, 0, building.z]}>
      <group
        ref={groupRef}
        position={[0, building.y, 0]}
        scale={pulsing ? 1.07 : 1}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(building.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(building);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          onHover(null);
        }}
      >
        {/* Base plinth */}
        <mesh position={[0, -height / 2 + 0.03, 0]}>
          <boxGeometry args={[width + 0.16, 0.06, depth + 0.16]} />
          <meshStandardMaterial color={palette.districtSlab} roughness={0.7} />
        </mesh>

        {/* Main body */}
        <RoundedBox args={[width, height, depth]} radius={0.06} smoothness={2}>
          <meshStandardMaterial
            color={body}
            emissive={emissive}
            emissiveIntensity={
              isClaim && building.status === 'untested'
                ? palette.emissiveIntensity * 0.25
                : isRunningExp
                  ? 0.55
                  : palette.emissiveIntensity
            }
            roughness={0.45}
            metalness={0.1}
          />
          <Edges
            threshold={15}
            color={selected ? palette.selection : hovered ? palette.hover : edge}
          />
        </RoundedBox>

        {/* Claim details: roof cap, marker, lit window floors, additive glow shell */}
        {isClaim && (
          <>
            <RoundedBox
              args={[width + 0.05, 0.06, depth + 0.05]}
              radius={0.02}
              smoothness={2}
              position={[0, height / 2 + 0.02, 0]}
            >
              <meshStandardMaterial color={edge} roughness={0.35} />
            </RoundedBox>
            <RoofMarker icon={icon} y={height / 2 + 0.03} color="#ffffff" />
            {Array.from({ length: windowCount }).map((_, wi) => {
              const wy = -height / 2 + ((wi + 1) / (windowCount + 1)) * height;
              return (
                <mesh key={wi} position={[0, wy, depth / 2 + 0.008]}>
                  <planeGeometry args={[width * 0.72, 0.06]} />
                  <meshStandardMaterial
                    color="#ffffff"
                    emissive={emissive}
                    emissiveIntensity={windowEmissive}
                  />
                </mesh>
              );
            })}
            {showGlowShell && (
              <mesh>
                <boxGeometry args={[width + 0.18, height + 0.14, depth + 0.18]} />
                <meshBasicMaterial
                  color={emissive}
                  transparent
                  opacity={0.08}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>
            )}
          </>
        )}

        {/* Paper landmark spire / ring */}
        {isPaper && (
          <group position={[0, height / 2 + 0.04, 0]}>
            <RoundedBox args={[width * 0.6, 0.12, depth * 0.6]} radius={0.03} smoothness={2}>
              <meshStandardMaterial color={palette.paper.rim} roughness={0.4} />
            </RoundedBox>
            <mesh position={[0, 0.24, 0]}>
              <boxGeometry args={[0.16, 0.36, 0.16]} />
              <meshStandardMaterial
                color={palette.paper.rim}
                emissive={palette.paper.rim}
                emissiveIntensity={0.3}
              />
            </mesh>
          </group>
        )}

        {/* Scar jagged broken top + glowing crack strip */}
        {isScar && (
          <>
            <mesh position={[-0.14, height / 2 + 0.12, 0.08]} rotation={[0, 0, -0.14]}>
              <boxGeometry args={[width * 0.48, 0.24, depth * 0.55]} />
              <meshStandardMaterial color={palette.scar.body} roughness={0.5} />
            </mesh>
            <mesh position={[0.18, height / 2 + 0.05, -0.1]} rotation={[0, 0, 0.22]}>
              <boxGeometry args={[width * 0.42, 0.14, depth * 0.48]} />
              <meshStandardMaterial color="#4c1d95" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0, depth / 2 + 0.014]} rotation={[0, 0, 0.32]}>
              <boxGeometry args={[0.09, height * 0.88, 0.025]} />
              <meshStandardMaterial
                color={palette.scar.crack}
                emissive={palette.scar.crack}
                emissiveIntensity={0.85}
              />
            </mesh>
          </>
        )}

        {/* Success white roof cap + check */}
        {isSuccess && (
          <>
            <RoundedBox
              args={[width + 0.04, 0.06, depth + 0.04]}
              radius={0.02}
              smoothness={2}
              position={[0, height / 2 + 0.02, 0]}
            >
              <meshStandardMaterial color={palette.success.cap} roughness={0.3} />
            </RoundedBox>
            <RoofMarker icon="check" y={height / 2 + 0.03} color={palette.success.body} />
          </>
        )}

        {simulated && (
          <DashedOutline w={width + 0.22} h={height + 0.22} d={depth + 0.22} color="#e879f9" />
        )}
      </group>

      {/* Selection light beam + ground ring */}
      {selected && (
        <group>
          <mesh position={[0, height + 1.8, 0]}>
            <cylinderGeometry args={[0.06, 0.45, 3.6, 16, 1, true]} />
            <meshBasicMaterial
              color={palette.selection}
              transparent
              opacity={0.22}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
            <ringGeometry args={[width * 0.72, width * 0.92, 24]} />
            <meshBasicMaterial
              color={palette.selection}
              transparent
              opacity={0.75}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      )}
    </group>
  );
});

/** Fallback instanced renderer when a workspace exceeds 150 buildings. */
function InstancedCity({
  buildings,
  palette,
  onSelect,
}: {
  buildings: CityBuilding[];
  palette: CityPalette;
  onSelect: (id: string) => void;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    if (!ref.current) return;
    buildings.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.scale.set(b.width, b.height, b.depth);
      dummy.updateMatrix();
      ref.current!.setMatrixAt(i, dummy.matrix);
      color.set(colorsForBuilding(b, palette).body);
      ref.current!.setColorAt(i, color);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [buildings, color, dummy, palette]);

  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, buildings.length]}
      onClick={(e) => {
        e.stopPropagation();
        if (e.instanceId !== undefined && buildings[e.instanceId]) {
          onSelect(buildings[e.instanceId].id);
        }
      }}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={0.45} metalness={0.1} />
    </instancedMesh>
  );
}

function BoundsRefitter({
  resetTick,
  countKey,
}: {
  resetTick: number;
  countKey: string;
}) {
  const bounds = useBounds();
  useEffect(() => {
    bounds.refresh().fit();
  }, [bounds, countKey, resetTick]);
  return null;
}

function CameraRig({
  selectedBuilding,
  reducedMotion,
  onSlowFrame,
}: {
  selectedBuilding: CityBuilding | null;
  reducedMotion: boolean;
  onSlowFrame: () => void;
}) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, invalidate } = useThree();
  const slowCountRef = useRef(0);
  const animRef = useRef<{
    active: boolean;
    startTime: number;
    fromCam: THREE.Vector3;
    fromLook: THREE.Vector3;
    toCam: THREE.Vector3;
    toLook: THREE.Vector3;
  }>({
    active: false,
    startTime: 0,
    fromCam: new THREE.Vector3(),
    fromLook: new THREE.Vector3(),
    toCam: new THREE.Vector3(),
    toLook: new THREE.Vector3(),
  });

  useEffect(() => {
    if (!selectedBuilding || !controlsRef.current) return;
    const look = new THREE.Vector3(selectedBuilding.x, selectedBuilding.y, selectedBuilding.z);
    const cam = new THREE.Vector3(
      selectedBuilding.x + 6.5,
      Math.max(5.5, selectedBuilding.height + 5),
      selectedBuilding.z + 6.5,
    );
    if (reducedMotion) {
      camera.position.copy(cam);
      controlsRef.current.target.copy(look);
      controlsRef.current.update();
      invalidate();
    } else {
      animRef.current = {
        active: true,
        startTime: performance.now(),
        fromCam: camera.position.clone(),
        fromLook: controlsRef.current.target.clone(),
        toCam: cam,
        toLook: look,
      };
      invalidate();
    }
  }, [camera, invalidate, reducedMotion, selectedBuilding]);

  useFrame((_, delta) => {
    if (delta > 0.12) {
      slowCountRef.current += 1;
      if (slowCountRef.current >= 6) {
        slowCountRef.current = 0;
        onSlowFrame();
      }
    } else {
      slowCountRef.current = 0;
    }

    if (!animRef.current.active || !controlsRef.current) return;
    const t = Math.min(1, (performance.now() - animRef.current.startTime) / 600);
    const eased = 1 - Math.pow(1 - t, 3);
    camera.position.lerpVectors(animRef.current.fromCam, animRef.current.toCam, eased);
    controlsRef.current.target.lerpVectors(animRef.current.fromLook, animRef.current.toLook, eased);
    controlsRef.current.update();
    if (t < 1) {
      invalidate();
    } else {
      animRef.current.active = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={5}
      maxDistance={85}
      maxPolarAngle={Math.PI / 2 - 0.06}
      onChange={() => invalidate()}
    />
  );
}

export function CityScene({
  districts,
  buildings,
  selectedNodeId,
  pulsingIds,
  resetTick,
  isDark,
  quality,
  reducedMotion,
  onSelect,
  onHover,
  onSlowFrame,
}: CitySceneProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const palette = CITY_THEMES[isDark ? 'dark' : 'light'];

  const selectedBuilding = useMemo(
    () => buildings.find((b) => b.id === selectedNodeId) ?? null,
    [buildings, selectedNodeId],
  );

  const plateRadius = useMemo(() => {
    if (districts.length === 0) return 22;
    let maxR = 16;
    for (const d of districts) {
      maxR = Math.max(maxR, Math.hypot(d.x, d.z) + d.width * 0.85);
    }
    return maxR;
  }, [districts]);

  return (
    <ThreeCanvas
      frameloop="demand"
      dpr={[1, 1.5]}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: [24, 26, 24], fov: 35 }}
      onPointerMissed={() => onSelect(null)}
    >
      <fog attach="fog" args={[palette.fog, 25, 70]} />
      <hemisphereLight args={[palette.hemiSky, palette.hemiGround, 0.7]} />
      <directionalLight position={[-16, 26, 14]} intensity={1.1} color={palette.dirWarm} />
      <directionalLight position={[14, 12, -20]} intensity={0.4} color={palette.dirCool} />

      {/* Circular base plate */}
      <mesh position={[0, -0.14, 0]} onClick={() => onSelect(null)}>
        <cylinderGeometry args={[plateRadius, plateRadius + 0.4, 0.24, 48]} />
        <meshStandardMaterial color={palette.groundPlate} roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <ringGeometry args={[plateRadius - 0.12, plateRadius, 64]} />
        <meshBasicMaterial
          color={palette.plateBorder}
          transparent
          opacity={0.25}
          side={THREE.DoubleSide}
        />
      </mesh>

      {quality === 'high' && (
        <>
          <Grid
            position={[0, 0.002, 0]}
            args={[plateRadius * 1.8, plateRadius * 1.8]}
            infiniteGrid={false}
            fadeDistance={plateRadius * 1.4}
            fadeStrength={1.5}
            cellSize={1.5}
            sectionSize={6}
            cellColor={palette.gridLine}
            sectionColor={palette.gridLine}
            cellThickness={0.5}
            sectionThickness={0.8}
          />
          <ContactShadows
            position={[0, 0.005, 0]}
            opacity={0.45}
            blur={2.5}
            frames={1}
            scale={plateRadius * 2}
          />
        </>
      )}

      <Bounds fit clip observe margin={1.4}>
        <BoundsRefitter
          resetTick={resetTick}
          countKey={`${districts.length}-${buildings.length}`}
        />

        {/* District slabs + walkway connectors + glass <Html> chips */}
        {districts.map((d, di) => (
          <group key={d.key} position={[d.x, 0, d.z]}>
            <RoundedBox
              args={[d.width, 0.12, d.depth]}
              radius={0.18}
              smoothness={2}
              position={[0, 0.04, 0]}
            >
              <meshStandardMaterial color={palette.districtSlab} roughness={0.85} />
              <Edges threshold={15} color={palette.districtEdge} />
            </RoundedBox>

            {di > 0 && (
              <mesh
                position={[
                  (districts[di - 1].x - d.x) / 2,
                  0.015,
                  (districts[di - 1].z - d.z) / 2,
                ]}
                rotation={[
                  0,
                  -Math.atan2(districts[di - 1].z - d.z, districts[di - 1].x - d.x),
                  0,
                ]}
              >
                <boxGeometry
                  args={[
                    Math.hypot(districts[di - 1].x - d.x, districts[di - 1].z - d.z),
                    0.02,
                    0.22,
                  ]}
                />
                <meshBasicMaterial color={palette.walkway} transparent opacity={0.5} />
              </mesh>
            )}

            <Html position={[0, 0.25, d.depth / 2 - 0.55]} center distanceFactor={22}>
              <div
                className={`pointer-events-none flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-sm font-medium backdrop-blur-md shadow ${
                  isDark
                    ? 'border-[#3b4682]/80 bg-[#0b1020]/75 text-[#e7e2d6]'
                    : 'border-[#94a3b8]/80 bg-[#ffffff]/80 text-[#1a1f26]'
                }`}
              >
                <span>{d.label}</span>
                <span className="rounded-full bg-[#6366f1]/25 px-1.5 py-0.2 font-mono text-xs">
                  {d.claimCount}
                </span>
              </div>
            </Html>
          </group>
        ))}

        {/* Buildings (InstancedMesh if > 150, otherwise rich RoundedBox meshes) */}
        {buildings.length > 150 ? (
          <InstancedCity buildings={buildings} palette={palette} onSelect={onSelect} />
        ) : (
          buildings.map((b, i) => (
            <BuildingMesh
              key={b.id}
              building={b}
              index={i}
              palette={palette}
              selected={b.id === selectedNodeId}
              hovered={b.id === hoveredId}
              pulsing={!reducedMotion && pulsingIds.has(b.id)}
              quality={quality}
              reducedMotion={reducedMotion}
              onSelect={onSelect}
              onHover={(item) => {
                setHoveredId(item?.id ?? null);
                onHover(item);
              }}
            />
          ))
        )}
      </Bounds>

      <CameraRig
        selectedBuilding={selectedBuilding}
        reducedMotion={reducedMotion}
        onSlowFrame={onSlowFrame}
      />
    </ThreeCanvas>
  );
}
