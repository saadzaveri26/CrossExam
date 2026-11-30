import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Html, OrbitControls } from '@react-three/drei';
import { Canvas as ThreeCanvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { BuildingIcon, CityBuilding, CityDistrict } from './layout';

interface CitySceneProps {
  districts: CityDistrict[];
  buildings: CityBuilding[];
  selectedNodeId: string | null;
  hovered: CityBuilding | null;
  pulsingIds: Set<string>;
  resetTick: number;
  isDark: boolean;
  reducedMotion: boolean;
  onSelect: (id: string | null) => void;
  onHover: (b: CityBuilding | null) => void;
}

const RoofMarker = memo(function RoofMarker({
  icon,
  y,
}: {
  icon: BuildingIcon;
  y: number;
}) {
  if (icon === 'check') {
    return (
      <group position={[0, y + 0.06, 0]}>
        <mesh position={[-0.08, 0, 0.04]} rotation={[0, 0.6, 0]}>
          <boxGeometry args={[0.18, 0.05, 0.06]} />
          <meshStandardMaterial color="#e7e2d6" />
        </mesh>
        <mesh position={[0.08, 0, -0.02]} rotation={[0, -0.75, 0]}>
          <boxGeometry args={[0.3, 0.05, 0.06]} />
          <meshStandardMaterial color="#e7e2d6" />
        </mesh>
      </group>
    );
  }
  if (icon === 'cross') {
    return (
      <group position={[0, y + 0.06, 0]}>
        <mesh rotation={[0, Math.PI / 4, 0]}>
          <boxGeometry args={[0.34, 0.05, 0.06]} />
          <meshStandardMaterial color="#e7e2d6" />
        </mesh>
        <mesh rotation={[0, -Math.PI / 4, 0]}>
          <boxGeometry args={[0.34, 0.05, 0.06]} />
          <meshStandardMaterial color="#e7e2d6" />
        </mesh>
      </group>
    );
  }
  if (icon === 'clock') {
    return (
      <group position={[0, y + 0.06, 0]}>
        <mesh position={[0, 0, -0.05]}>
          <boxGeometry args={[0.06, 0.05, 0.16]} />
          <meshStandardMaterial color="#111111" />
        </mesh>
        <mesh position={[0.07, 0, 0]}>
          <boxGeometry args={[0.14, 0.05, 0.06]} />
          <meshStandardMaterial color="#111111" />
        </mesh>
      </group>
    );
  }
  return (
    <mesh position={[0, y + 0.06, 0]}>
      <boxGeometry args={[0.14, 0.05, 0.14]} />
      <meshStandardMaterial color="#e7e2d6" />
    </mesh>
  );
});

const WireframeBox = memo(function WireframeBox({
  w,
  h,
  d,
  color,
  dashed = false,
}: {
  w: number;
  h: number;
  d: number;
  color: string;
  dashed?: boolean;
}) {
  const { geom, mat } = useMemo(() => {
    const box = new THREE.BoxGeometry(w, h, d);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    const material = dashed
      ? new THREE.LineDashedMaterial({ color, dashSize: 0.2, gapSize: 0.12 })
      : new THREE.LineBasicMaterial({ color });
    return { geom: edges, mat: material };
  }, [color, d, dashed, h, w]);

  useEffect(() => {
    return () => {
      geom.dispose();
      mat.dispose();
    };
  }, [geom, mat]);

  const ref = useRef<THREE.LineSegments>(null);
  useEffect(() => {
    if (dashed && ref.current) {
      ref.current.computeLineDistances();
    }
  }, [dashed, geom]);

  return <lineSegments ref={ref} geometry={geom} material={mat} />;
});

const BuildingMesh = memo(function BuildingMesh({
  building,
  selected,
  pulsing,
  onSelect,
  onHover,
}: {
  building: CityBuilding;
  selected: boolean;
  pulsing: boolean;
  onSelect: (id: string) => void;
  onHover: (b: CityBuilding | null) => void;
}) {
  const { width, height, depth, color, node, icon, simulated } = building;
  const isScar = node.type === 'scar';

  return (
    <group
      position={[building.x, building.y, building.z]}
      scale={pulsing ? 1.08 : 1}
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
      <mesh>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial
          color={color}
          emissive={selected ? '#ffffff' : pulsing ? color : '#000000'}
          emissiveIntensity={selected ? 0.28 : pulsing ? 0.35 : 0}
          roughness={0.65}
        />
      </mesh>

      {isScar && (
        <>
          {/* Broken top cap + violet crack strip */}
          <mesh position={[0.12, height / 2 + 0.08, -0.1]}>
            <boxGeometry args={[width * 0.55, 0.16, depth * 0.55]} />
            <meshStandardMaterial color="#1d1418" />
          </mesh>
          <mesh position={[0, 0, depth / 2 + 0.015]} rotation={[0, 0, 0.35]}>
            <boxGeometry args={[0.1, height * 0.85, 0.03]} />
            <meshStandardMaterial color="#b392e8" emissive="#b392e8" emissiveIntensity={0.4} />
          </mesh>
        </>
      )}

      {node.type === 'claim' && <RoofMarker icon={icon} y={height / 2} />}
      {node.type === 'success' && <RoofMarker icon="check" y={height / 2} />}

      {selected && <WireframeBox w={width + 0.14} h={height + 0.14} d={depth + 0.14} color="#ffffff" />}
      {simulated && (
        <WireframeBox
          w={width + 0.22}
          h={height + 0.22}
          d={depth + 0.22}
          color="#b392e8"
          dashed
        />
      )}
    </group>
  );
});

function CameraRig({
  selectedBuilding,
  resetTick,
  reducedMotion,
}: {
  selectedBuilding: CityBuilding | null;
  resetTick: number;
  reducedMotion: boolean;
}) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, invalidate } = useThree();
  const animRef = useRef<{
    active: boolean;
    camTarget: THREE.Vector3;
    lookTarget: THREE.Vector3;
  }>({
    active: false,
    camTarget: new THREE.Vector3(0, 14, 22),
    lookTarget: new THREE.Vector3(0, 0, 0),
  });

  useEffect(() => {
    if (!selectedBuilding) return;
    const look = new THREE.Vector3(selectedBuilding.x, selectedBuilding.y, selectedBuilding.z);
    const cam = new THREE.Vector3(
      selectedBuilding.x + 6.5,
      Math.max(5.5, selectedBuilding.height + 5),
      selectedBuilding.z + 8.5,
    );
    if (reducedMotion) {
      camera.position.copy(cam);
      controlsRef.current?.target.copy(look);
      controlsRef.current?.update();
      invalidate();
    } else {
      animRef.current = { active: true, camTarget: cam, lookTarget: look };
      invalidate();
    }
  }, [camera, invalidate, reducedMotion, selectedBuilding]);

  useEffect(() => {
    if (resetTick === 0) return;
    const look = new THREE.Vector3(0, 0, 0);
    const cam = new THREE.Vector3(0, 14, 22);
    if (reducedMotion) {
      camera.position.copy(cam);
      controlsRef.current?.target.copy(look);
      controlsRef.current?.update();
      invalidate();
    } else {
      animRef.current = { active: true, camTarget: cam, lookTarget: look };
      invalidate();
    }
  }, [camera, invalidate, reducedMotion, resetTick]);

  useFrame((_, delta) => {
    if (!animRef.current.active || !controlsRef.current) return;
    const alpha = Math.min(1, delta * 7);
    camera.position.lerp(animRef.current.camTarget, alpha);
    controlsRef.current.target.lerp(animRef.current.lookTarget, alpha);
    controlsRef.current.update();
    if (
      camera.position.distanceTo(animRef.current.camTarget) < 0.08 &&
      controlsRef.current.target.distanceTo(animRef.current.lookTarget) < 0.08
    ) {
      camera.position.copy(animRef.current.camTarget);
      controlsRef.current.target.copy(animRef.current.lookTarget);
      controlsRef.current.update();
      animRef.current.active = false;
    } else {
      invalidate();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping={false}
      minDistance={5}
      maxDistance={75}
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
  reducedMotion,
  onSelect,
  onHover,
}: CitySceneProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const selectedBuilding = useMemo(
    () => buildings.find((b) => b.id === selectedNodeId) ?? null,
    [buildings, selectedNodeId],
  );

  const bg = isDark ? '#0f1419' : '#ebe7de';
  const ground = isDark ? '#141a22' : '#ded8cc';
  const padColor = isDark ? '#1b232e' : '#cfc8ba';

  return (
    <ThreeCanvas
      frameloop="demand"
      dpr={[1, 1.5]}
      camera={{ position: [0, 14, 22], fov: 45 }}
      onPointerMissed={() => onSelect(null)}
    >
      <color attach="background" args={[bg]} />
      <fog attach="fog" args={[bg, 38, 95]} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[14, 24, 12]} intensity={0.95} />

      {/* Ground plane */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.02, 0]}
        onClick={() => onSelect(null)}
      >
        <planeGeometry args={[180, 180]} />
        <meshStandardMaterial color={ground} roughness={0.95} />
      </mesh>

      {/* Districts */}
      {districts.map((d) => (
        <group key={d.key} position={[d.x, 0, d.z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
            <planeGeometry args={[d.width, d.depth]} />
            <meshStandardMaterial color={padColor} roughness={0.9} />
          </mesh>
          <Html position={[0, 0.15, d.depth / 2 - 0.7]} center distanceFactor={22}>
            <div
              className={`pointer-events-none whitespace-nowrap rounded-md border px-2.5 py-0.5 text-sm font-semibold shadow ${
                isDark
                  ? 'border-[#2a323d] bg-[#171d25]/90 text-[#e7e2d6]'
                  : 'border-[#c5beb0] bg-[#f5f3ee]/90 text-[#1a1f26]'
              }`}
            >
              {d.label}
            </div>
          </Html>
        </group>
      ))}

      {/* Buildings */}
      {buildings.map((b) => (
        <BuildingMesh
          key={b.id}
          building={b}
          selected={b.id === selectedNodeId || b.id === hoveredId}
          pulsing={!reducedMotion && pulsingIds.has(b.id)}
          onSelect={onSelect}
          onHover={(item) => {
            setHoveredId(item?.id ?? null);
            onHover(item);
          }}
        />
      ))}

      <CameraRig
        selectedBuilding={selectedBuilding}
        resetTick={resetTick}
        reducedMotion={reducedMotion}
      />
    </ThreeCanvas>
  );
}
