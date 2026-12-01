import { useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import type { IslandModel } from './islandModel';
import { SESSION_STATUS_COLORS } from '@/lib/palette';
import { focusActions } from '@/stores/useFocusStore';
import { uiActions } from '@/stores/useUiStore';
import { ClickGesture } from '@/lib/clickGesture';
import { setLabelInteractivity } from './labelVisibility';

const tmp = new THREE.Vector3();
const toCamera = new THREE.Vector3();
const normal = new THREE.Vector3();

const STATUS_LABEL = {
  active: 'Active',
  idle: 'Idle',
  completed: 'Completed',
  disconnected: 'Disconnected',
} as const;

interface PlanetLabelProps {
  island: IslandModel;
  portal: RefObject<HTMLElement>;
  maxHeight: number;
  /** Globe radius; labels fade out beyond ~3.4 radii of camera distance. */
  globeRadius: number;
}

/**
 * Floating name plate above an island, rendered into the DOM overlay. Hidden
 * when the island is around the back of the globe or too far away to matter.
 */
export function PlanetLabel({ island, portal, maxHeight, globeRadius }: PlanetLabelProps) {
  const anchor = useRef<THREE.Group>(null);
  const el = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const gesture = useRef(new ClickGesture());
  const { session, project } = island;
  const status = SESSION_STATUS_COLORS[session.status];
  const farAt = globeRadius * 3.5;
  const fadeFrom = globeRadius * 2.9;

  useFrame(({ camera }) => {
    const node = el.current;
    const a = anchor.current;
    if (!node || !a) return;
    a.getWorldPosition(tmp);
    const d = camera.position.distanceTo(tmp);
    // Facing ratio: 1 = island dead centre, 0 = on the horizon, <0 = behind.
    const facing = normal.copy(tmp).normalize().dot(toCamera.copy(camera.position).normalize());
    let opacity = d > farAt ? 0 : d > fadeFrom ? 1 - (d - fadeFrom) / (farAt - fadeFrom) : 1;
    if (facing < 0.12) opacity = 0;
    node.style.opacity = String(Math.max(0, opacity));
    // The button has pointer-events:auto in CSS, which overrides its parent.
    // Disable the button itself when hidden; otherwise invisible labels on the
    // far side can intercept clicks intended for a visible island.
    if (button.current) setLabelInteractivity(button.current, opacity);
  });

  return (
    <group ref={anchor} position={[0, maxHeight + 2.2, 0]}>
      <Html portal={portal} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
        <div ref={el} className="planet-label" style={{ transition: 'opacity 200ms ease' }}>
          <button
            type="button"
            ref={button}
            className="planet-label__button"
            style={{ pointerEvents: 'none' }}
            tabIndex={-1}
            aria-hidden="true"
            onPointerDown={(e) => {
              gesture.current.down(e.pointerId, e.clientX, e.clientY, e.button);
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => gesture.current.move(e.pointerId, e.clientX, e.clientY)}
            onPointerUp={(e) => gesture.current.up(e.pointerId, e.clientX, e.clientY)}
            onPointerCancel={(e) => gesture.current.up(e.pointerId, e.clientX, e.clientY, true)}
            onClick={(e) => {
              e.stopPropagation();
              // Keyboard activation has detail 0 and must remain accessible.
              if (e.detail !== 0 && !gesture.current.consume()) return;
              focusActions.focusSession(session.id);
              uiActions.openInspector({ kind: 'session', id: session.id });
            }}
            aria-label={`Focus ${project.name} — ${session.name}`}
          >
            <span className="planet-label__dot" style={{ background: status }} aria-hidden="true" />
            <span className="planet-label__text">
              <span className="planet-label__project">{project.name}</span>
              <span className="planet-label__session">{session.name}</span>
            </span>
            <span className="planet-label__status">{STATUS_LABEL[session.status]}</span>
          </button>
          <span className="planet-label__pin" aria-hidden="true" />
        </div>
      </Html>
    </group>
  );
}
