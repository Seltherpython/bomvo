import { useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { gsap } from 'gsap';
import type { Focus } from '@/stores/useFocusStore';
import { focusActions, useFocus, useFocusNonce, useFocusStore, useZoomNonce } from '@/stores/useFocusStore';
import type { CameraSettings } from '@/stores/useSettingsStore';
import { clamp, damp } from '@/lib/math';
import { ClickGesture } from '@/lib/clickGesture';
import { WORLD_UP, cameraBasis, dragRotation, focusRotation } from '@/lib/globe';

export interface FocusDestination {
  /** Globe-local direction to swing to the front; `null` keeps the orientation. */
  normal: THREE.Vector3 | null;
  /** Globe-local direction that should end up pointing up the screen. */
  tangent?: THREE.Vector3;
  /** Camera distance from the globe centre. */
  distance: number;
}

interface GlobeRigProps {
  radius: number;
  /** The group that holds the ocean and every island — this is what spins. */
  globeRef: RefObject<THREE.Group | null>;
  settings: CameraSettings;
  reduceMotion: boolean;
  resolveFocus: (focus: Focus) => FocusDestination | null;
}

/** Camera distance factors relative to the globe radius. */
export const UNIVERSE_DISTANCE_FACTOR = 4;
const UNIVERSE_DISTANCE = UNIVERSE_DISTANCE_FACTOR;
const MAX_DISTANCE = 5.5;
const SURFACE_CLEARANCE = 5;
const INERTIA_LAMBDA = 3.2;
const IDLE_DELAY_MS = 2500;
const IDLE_SPEED = 0.07;
/** A drag follows the globe 1:1 (the surface stays under the pointer) at "1.0". */
const DRAG_GAIN = 1.15;
/** Releasing after a pause of this long throws nothing. */
const FLICK_WINDOW_MS = 90;

/**
 * A big sphere you drag to spin. The camera stays on a fixed line towards the
 * globe centre and only dollies; all rotation happens on the globe itself, so
 * the lit side always faces you. Selecting an island swings it to the front
 * (shortest-path slerp) while the camera glides in — the "swoosh". Any drag
 * or wheel input cancels an animation so the globe never fights the user.
 */
export function GlobeRig({ radius, globeRef, settings, reduceMotion, resolveFocus }: GlobeRigProps) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const focus = useFocus();
  const nonce = useFocusNonce();
  const zoomNonce = useZoomNonce();
  const basis = useMemo(() => cameraBasis(), []);

  const q = useRef(new THREE.Quaternion()); // globe orientation — source of truth
  const distance = useRef(radius * UNIVERSE_DISTANCE);
  const targetDistance = useRef(radius * UNIVERSE_DISTANCE);
  const velocity = useRef({ x: 0, y: 0 }); // rad/s on the screen axes
  const dragging = useRef(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const last = useRef({ x: 0, y: 0, t: 0 });
  const pinch = useRef(0);
  const lastMoveAt = useRef(0);
  const lastInteraction = useRef(0);
  const userMoved = useRef(false);
  const lastFocusNonce = useRef(-1);
  const tweening = useRef(false);
  const tweens = useRef<gsap.core.Tween[]>([]);
  const initialised = useRef(false);
  const dq = useMemo(() => new THREE.Quaternion(), []);

  const minDistance = radius + SURFACE_CLEARANCE;
  const maxDistance = radius * MAX_DISTANCE;
  // Latest settings for the DOM event handlers (registered once).
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Keep the star field inside the far plane however large the globe grows.
  useEffect(() => {
    camera.far = Math.max(900, radius * 9);
    camera.updateProjectionMatrix();
  }, [camera, radius]);

  const killTweens = () => {
    if (tweening.current) targetDistance.current = distance.current;
    for (const t of tweens.current) t.kill();
    if (tweens.current.length) {
      tweens.current = [];
      tweening.current = false;
      focusActions.setTransitioning(false);
    }
  };

  // --- pointer: drag to spin, pinch to zoom -----------------------------------
  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = 'none';
    const clicks = new ClickGesture();
    // R3F forwards click hits even after a drag; track the full gesture in the
    // capture phase and block the browser's subsequent click before raycasting.
    const clickDown = (e: PointerEvent) => clicks.down(e.pointerId, e.clientX, e.clientY, e.button);
    const clickMove = (e: PointerEvent) => clicks.move(e.pointerId, e.clientX, e.clientY);
    const clickUp = (e: PointerEvent) => clicks.up(e.pointerId, e.clientX, e.clientY, e.type === 'pointercancel');
    const filterClick = (e: MouseEvent) => {
      if (!clicks.consume()) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    el.addEventListener('pointerdown', clickDown, true);
    window.addEventListener('pointermove', clickMove, true);
    window.addEventListener('pointerup', clickUp, true);
    window.addEventListener('pointercancel', clickUp, true);
    el.addEventListener('click', filterClick, true);
    // Radians per pixel so the globe's surface follows the pointer 1:1: the
    // globe's projected radius on screen is (R / distance) × viewport/2 / tan(fov/2).
    const radiansPerPixel = () => {
      const fov = (camera as THREE.PerspectiveCamera).fov;
      const halfFovTan = Math.tan(((fov || 42) * Math.PI) / 360);
      const viewport = Math.max(200, el.clientHeight || size.height);
      const projected = (radius / Math.max(1, distance.current)) * (viewport / 2 / halfFovTan);
      return (DRAG_GAIN * settingsRef.current.rotateSpeed) / Math.max(20, projected);
    };

    const applyDrag = (dx: number, dy: number) => {
      dragRotation(dx, dy, radiansPerPixel(), basis, dq);
      q.current.premultiply(dq);
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      lastInteraction.current = performance.now();
      killTweens();
      userMoved.current = true;
      if (pointers.current.size === 1) {
        dragging.current = true;
        velocity.current = { x: 0, y: 0 };
        lastMoveAt.current = 0;
        last.current = { x: e.clientX, y: e.clientY, t: performance.now() };
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          /* not supported */
        }
      } else if (pointers.current.size === 2) {
        dragging.current = false;
        const [a, b] = [...pointers.current.values()];
        pinch.current = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      }
    };

    const onMove = (e: PointerEvent) => {
      const p = pointers.current.get(e.pointerId);
      if (!p) return;
      p.x = e.clientX;
      p.y = e.clientY;
      lastInteraction.current = performance.now();
      if (dragging.current) {
        const now = performance.now();
        const dx = e.clientX - last.current.x;
        const dy = e.clientY - last.current.y;
        applyDrag(dx, dy);
        // Flick velocity from a frame-sized window; never from a single event's
        // micro-delta (that made the inertia erratic).
        const dt = Math.max(16, now - last.current.t) / 1000;
        const k = radiansPerPixel();
        velocity.current = {
          x: clamp(velocity.current.x * 0.35 + ((dx * k) / dt) * 0.65, -2, 2),
          y: clamp(velocity.current.y * 0.35 + ((dy * k) / dt) * 0.65, -2, 2),
        };
        last.current = { x: e.clientX, y: e.clientY, t: now };
        lastMoveAt.current = now;
      } else if (pointers.current.size === 2) {
        const [a, b] = [...pointers.current.values()];
        const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        if (pinch.current > 0 && d > 0) {
          targetDistance.current = clamp(targetDistance.current * (pinch.current / d), minDistance, maxDistance);
        }
        pinch.current = d;
      }
    };

    const onUp = (e: PointerEvent) => {
      if (!pointers.current.has(e.pointerId)) return;
      pointers.current.delete(e.pointerId);
      if (pointers.current.size === 0) {
        dragging.current = false;
        // Held still before letting go → no flick.
        if (e.type === 'pointercancel' || performance.now() - lastMoveAt.current > FLICK_WINDOW_MS) velocity.current = { x: 0, y: 0 };
      } else if (pointers.current.size === 1) {
        const [rest] = [...pointers.current.values()];
        dragging.current = true;
        velocity.current = { x: 0, y: 0 };
        pinch.current = 0;
        last.current = { x: rest!.x, y: rest!.y, t: performance.now() };
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      lastInteraction.current = performance.now();
      killTweens();
      userMoved.current = true;
      const factor = Math.exp(clamp(e.deltaY, -120, 120) * 0.0016 * settingsRef.current.zoomSpeed);
      targetDistance.current = clamp(targetDistance.current * factor, minDistance, maxDistance);
    };

    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', clickDown, true);
      window.removeEventListener('pointermove', clickMove, true);
      window.removeEventListener('pointerup', clickUp, true);
      window.removeEventListener('pointercancel', clickUp, true);
      el.removeEventListener('click', filterClick, true);
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      el.removeEventListener('wheel', onWheel);
      pointers.current.clear();
      dragging.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, basis, dq, camera, size, radius, minDistance, maxDistance]);

  // --- HUD zoom buttons --------------------------------------------------------
  const lastZoom = useRef(0);
  useEffect(() => {
    if (zoomNonce === lastZoom.current) return;
    lastZoom.current = zoomNonce;
    const wasTweening = tweening.current;
    killTweens();
    userMoved.current = true;
    lastInteraction.current = performance.now();
    const factor = useFocusStore.getState().zoomFactor;
    // Zoom relative to where the camera actually is, not where it was heading.
    const base = wasTweening ? distance.current : targetDistance.current;
    targetDistance.current = clamp(base * factor, minDistance, maxDistance);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomNonce]);

  // --- focus: swing the globe + dolly ("swoosh") ------------------------------
  useEffect(() => {
    const dest = resolveFocus(focus);
    if (!dest) return;
    const isRequest = nonce !== lastFocusNonce.current;
    lastFocusNonce.current = nonce;
    // A layout change re-frames the current target — unless the user has moved
    // the globe since the last explicit request.
    if (!isRequest && userMoved.current) return;
    userMoved.current = false;
    killTweens();
    // A focus request takes over from any residual drag momentum.
    velocity.current = { x: 0, y: 0 };

    const destDistance = clamp(dest.distance, minDistance, maxDistance);
    const instant = !initialised.current || reduceMotion || !settings.smoothTransitions;
    const orientation = dest.normal ? focusRotation(dest.normal, dest.tangent ?? WORLD_UP, basis) : null;

    if (instant) {
      if (orientation) q.current.copy(orientation);
      distance.current = targetDistance.current = destDistance;
      initialised.current = true;
      focusActions.setTransitioning(false);
      return;
    }

    focusActions.setTransitioning(true);
    const travel = Math.abs(destDistance - distance.current) / radius;
    const duration = orientation ? 1.55 : clamp(0.8 + travel * 0.35, 0.9, 1.4);

    if (orientation) {
      const start = q.current.clone();
      const proxy = { p: 0 };
      tweens.current.push(
        gsap.to(proxy, {
          p: 1,
          duration,
          ease: 'sine.inOut',
          onUpdate: () => q.current.copy(start).slerp(orientation, proxy.p),
        }),
      );
    }
    const dProxy = { d: distance.current };
    targetDistance.current = destDistance;
    tweening.current = true;
    tweens.current.push(
      gsap.to(dProxy, {
        d: destDistance,
        // Rotate first, then ease the camera in; avoid diving toward the
        // horizon while the selected island is still turning into view.
        ease: orientation ? 'sine.inOut' : 'power2.inOut',
        delay: orientation ? 0.2 : 0,
        duration: orientation ? duration - 0.2 : duration,
        onUpdate: () => {
          distance.current = dProxy.d;
        },
        onComplete: () => {
          tweening.current = false;
          focusActions.setTransitioning(false);
        },
      }),
    );
    initialised.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce, radius]);

  useEffect(
    () => () => {
      for (const t of tweens.current) t.kill();
      tweens.current = [];
    },
    [],
  );

  // --- frame loop ---------------------------------------------------------------
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);

    // Inertia after a drag.
    const v = velocity.current;
    if (!dragging.current && !tweening.current && (Math.abs(v.x) > 0.02 || Math.abs(v.y) > 0.02)) {
      if (settings.damping && !reduceMotion) {
        dq.setFromAxisAngle(basis.up, v.x * dt);
        q.current.premultiply(dq);
        dq.setFromAxisAngle(basis.right, v.y * dt);
        q.current.premultiply(dq);
        v.x = damp(v.x, 0, INERTIA_LAMBDA, dt);
        v.y = damp(v.y, 0, INERTIA_LAMBDA, dt);
      } else {
        v.x = 0;
        v.y = 0;
      }
    }

    // Idle auto-spin while looking at the whole globe.
    if (
      settings.idleAutoRotate &&
      !reduceMotion &&
      !dragging.current &&
      !tweening.current &&
      focus.kind === 'universe' &&
      performance.now() - lastInteraction.current > IDLE_DELAY_MS
    ) {
      dq.setFromAxisAngle(WORLD_UP, IDLE_SPEED * dt);
      q.current.premultiply(dq);
    }

    // Smooth zoom towards the target (wheel, pinch, HUD).
    targetDistance.current = clamp(targetDistance.current, minDistance, maxDistance);
    if (tweening.current) {
      distance.current = clamp(distance.current, minDistance, maxDistance);
    } else if (settings.damping) {
      distance.current = damp(distance.current, targetDistance.current, 9, dt);
    } else {
      distance.current = targetDistance.current;
    }

    const globe = globeRef.current;
    if (globe) globe.quaternion.copy(q.current);
    camera.up.copy(WORLD_UP);
    camera.position.copy(basis.direction).multiplyScalar(distance.current);
    camera.lookAt(0, 0, 0);
  });

  return null;
}
