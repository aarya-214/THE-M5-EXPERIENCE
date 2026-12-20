import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { STUDIO_THEMES } from '../../data/vehicleManifest';

/**
 * Architectural BMW studio stage & lighting rig.
 * - Studio Environment Lightformers combine overhead softboxes with dark negative-fill
 *   horizon strips (key to realistic metallic car reflections without washing out).
 * - Bakes once (frames={1}) for smooth performance on integrated graphics.
 */
export default function ShowroomEnvironment({ quality, modelReady, studioThemeId = 'dark' }) {
  const theme = STUDIO_THEMES[studioThemeId] || STUDIO_THEMES.dark;
  const isLight = theme.id === 'light';

  return (
    <>
      <color attach="background" args={[theme.background]} />
      <fog attach="fog" args={[theme.background, 16, 38]} />

      {/* Baked studio reflections (1 frame at mount -> zero per-frame cubemap cost) */}
      <Environment key={theme.id} resolution={quality.envResolution} frames={1}>
        <group>
          {/* Ambient studio dome fill */}
          <Lightformer
            form="ring"
            intensity={isLight ? 0.95 : 0.3}
            color={isLight ? '#f4f6fa' : '#2a3548'}
            position={[0, 8, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[22, 22, 1]}
          />
          {/* Primary overhead softbox strip — creates crisp highlight along hood & roof */}
          <Lightformer
            form="rect"
            intensity={isLight ? 2.5 : 2.3}
            color="#ffffff"
            position={[0, 6.2, 0.5]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[10, 3.2, 1]}
          />
          {/* Forward upper key strip — illuminates front bumper, grille & vented bonnet */}
          <Lightformer
            form="rect"
            intensity={isLight ? 1.75 : 1.35}
            color="#fffcf7"
            position={[0, 3.4, 7.0]}
            rotation={[Math.PI / 5, Math.PI, 0]}
            scale={[9, 2.2, 1]}
          />
          {/* Left & Right studio softboxes for clean fender & door shoulder sculpting */}
          <Lightformer
            form="rect"
            intensity={isLight ? 1.85 : 1.5}
            color="#f5f8ff"
            position={[-7.2, 2.8, 0]}
            rotation={[0, Math.PI / 2, 0]}
            scale={[11, 1.8, 1]}
          />
          <Lightformer
            form="rect"
            intensity={isLight ? 1.85 : 1.5}
            color="#f5f8ff"
            position={[7.2, 2.8, 0]}
            rotation={[0, -Math.PI / 2, 0]}
            scale={[11, 1.8, 1]}
          />
          {/* Negative-fill horizon bands — prevents flat whitewash on metallic silver/champagne */}
          <Lightformer
            form="rect"
            intensity={0.18}
            color="#1e232c"
            position={[-6.5, 0.5, 0]}
            rotation={[0, Math.PI / 2, 0]}
            scale={[14, 1.2, 1]}
          />
          <Lightformer
            form="rect"
            intensity={0.18}
            color="#1e232c"
            position={[6.5, 0.5, 0]}
            rotation={[0, -Math.PI / 2, 0]}
            scale={[14, 1.2, 1]}
          />
          {/* Rear soft fill */}
          <Lightformer
            form="rect"
            intensity={isLight ? 1.25 : 0.9}
            color="#e9eff8"
            position={[0, 2.6, -7.2]}
            scale={[8, 2.0, 1]}
          />
        </group>
      </Environment>

      {/* Controlled lighting rig optimized for Intel UHD */}
      <ambientLight intensity={isLight ? 0.34 : 0.14} color="#eef2f8" />
      <hemisphereLight
        args={[isLight ? '#ffffff' : '#cfdcf2', isLight ? '#c8cdd6' : '#0b0d12', isLight ? 0.65 : 0.34]}
      />

      <directionalLight
        key={quality.shadowMapSize}
        position={[4.8, 9.6, 6.4]}
        intensity={isLight ? 1.65 : 1.55}
        color="#fffcf7"
        castShadow={quality.shadowsEnabled}
        shadow-mapSize-width={quality.shadowMapSize}
        shadow-mapSize-height={quality.shadowMapSize}
        shadow-camera-near={1}
        shadow-camera-far={24}
        shadow-camera-left={-4.4}
        shadow-camera-right={4.4}
        shadow-camera-top={4.4}
        shadow-camera-bottom={-4.4}
        shadow-bias={-0.0003}
      />

      {/* Secondary cool fill/rim light (no shadow map) */}
      <directionalLight
        position={[-6.0, 4.6, -5.2]}
        intensity={isLight ? 0.72 : 0.95}
        color="#d4e2fa"
      />

      {/* Seamless studio floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
        <circleGeometry args={[30, 48]} />
        <meshStandardMaterial
          color={theme.floorColor}
          metalness={isLight ? 0.04 : 0.35}
          roughness={isLight ? 0.86 : 0.44}
          envMapIntensity={isLight ? 0.35 : 0.75}
        />
      </mesh>

      {/* Subtle turntable accent ring (visible in obsidian, ultra-subtle in light studio) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0008, 0]} receiveShadow>
        <ringGeometry args={[3.42, 3.445, 64]} />
        <meshBasicMaterial
          color={theme.ringColor}
          transparent
          opacity={isLight ? 0.32 : 0.55}
        />
      </mesh>

      {/* One-shot baked ground ambient occlusion / contact shadow */}
      {modelReady && quality.contactShadows && (
        <ContactShadows
          key={`${theme.id}-${quality.shadowMapSize}`}
          position={[0, 0.002, 0]}
          opacity={theme.shadowOpacity}
          scale={8.6}
          blur={2.0}
          far={2.2}
          resolution={256}
          frames={1}
          color={theme.shadowColor}
        />
      )}
    </>
  );
}
