import { useMemo } from 'react';

/**
 * Physical 3D automotive number plate assembly with metallic backing frame,
 * clearcoated acrylic face, and 4 corner mounting fasteners.
 * Faces +Z in its local coordinate space.
 */
export default function PhysicalNumberPlate({
  textures,
  width = 0.49,
  height = 0.116,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
}) {
  const screwOffsets = useMemo(() => {
    const sx = width * 0.44;
    const sy = height * 0.34;
    return [
      [-sx, sy],
      [sx, sy],
      [-sx, -sy],
      [sx, -sy],
    ];
  }, [width, height]);

  if (!textures) return null;

  return (
    <group position={position} rotation={rotation}>
      {/* Brushed metallic plate backing & perimeter frame */}
      <mesh position={[0, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[width + 0.012, height + 0.012, 0.004]} />
        <meshPhysicalMaterial
          color="#1b1f27"
          metalness={0.78}
          roughness={0.28}
          clearcoat={0.45}
          clearcoatRoughness={0.14}
          envMapIntensity={1.15}
        />
      </mesh>

      {/* Clearcoated acrylic plate face with "THE M5 EXPERIENCE" */}
      <mesh position={[0, 0, 0.0024]}>
        <planeGeometry args={[width, height]} />
        <meshPhysicalMaterial
          map={textures.map}
          roughnessMap={textures.roughnessMap}
          roughness={0.55}
          metalness={0.14}
          clearcoat={0.92}
          clearcoatRoughness={0.08}
          specularIntensity={0.9}
          envMapIntensity={1.15}
        />
      </mesh>

      {/* Four physical corner mounting screw caps */}
      {screwOffsets.map(([sx, sy], idx) => (
        <mesh key={idx} position={[sx, sy, 0.0028]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.0038, 0.0038, 0.002, 12]} />
          <meshStandardMaterial
            color="#4a505c"
            metalness={0.85}
            roughness={0.25}
            envMapIntensity={1.2}
          />
        </mesh>
      ))}
    </group>
  );
}
