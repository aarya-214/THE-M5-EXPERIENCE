import { useCallback, useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import gsap from 'gsap';

/**
 * Coordinates smooth GSAP camera preset transitions with OrbitControls.
 * Cancels active tweens immediately when the user interacts manually.
 */
export function useShowroomCamera(controlsRef) {
  const { camera } = useThree();
  const activeTweenRef = useRef(null);

  const cancelTransition = useCallback(() => {
    if (activeTweenRef.current) {
      activeTweenRef.current.kill();
      activeTweenRef.current = null;
    }
  }, []);

  const moveToPreset = useCallback(
    (preset, duration = 1.05) => {
      if (!preset) return;
      const controls = controlsRef.current;

      cancelTransition();

      if (!controls) {
        camera.position.set(...preset.position);
        camera.lookAt(...preset.target);
        return;
      }

      const tl = gsap.timeline({
        defaults: { duration, ease: 'power3.inOut' },
        onComplete: () => {
          activeTweenRef.current = null;
        },
      });

      tl.to(
        camera.position,
        {
          x: preset.position[0],
          y: preset.position[1],
          z: preset.position[2],
        },
        0
      );

      tl.to(
        controls.target,
        {
          x: preset.target[0],
          y: preset.target[1],
          z: preset.target[2],
          onUpdate: () => controls.update(),
        },
        0
      );

      activeTweenRef.current = tl;
    },
    [camera, controlsRef, cancelTransition]
  );

  useEffect(() => {
    return () => cancelTransition();
  }, [cancelTransition]);

  return { moveToPreset, cancelTransition };
}

