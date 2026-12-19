'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Move3d, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { clampTilt, orbitTransform, wrapYaw } from '@/lib/scene3d';

interface OrbitSceneProps {
  children: React.ReactNode;
  /** Short accessible name, e.g. "TCP three-way handshake in 3D". */
  label: string;
  /** Spoken description of what the scene shows. */
  summary: string;
  initialTilt?: number;
  initialYaw?: number;
  stageClassName?: string;
  /** Design width of the scene in px; narrower stages scale it down to fit. */
  sceneWidth?: number;
}

/**
 * Pointer- and keyboard-driven orbit camera around a preserve-3d scene.
 *
 * Deliberately not auto-rotating: the scenes carry labels that have to stay
 * readable, and a permanently moving canvas is hostile to motion sensitivity.
 * Dragging is the animation. Reset is one button away.
 */
export default function OrbitScene({
  children,
  label,
  summary,
  initialTilt = 12,
  initialYaw = -18,
  stageClassName = 'h-[300px] sm:h-[360px]',
  sceneWidth = 560,
}: OrbitSceneProps) {
  const [tilt, setTilt] = useState(initialTilt);
  const [yaw, setYaw] = useState(initialYaw);
  const [zoom, setZoom] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [stageWidth, setStageWidth] = useState(0);
  const dragRef = useRef<{ x: number; y: number; tilt: number; yaw: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const instructionsId = useId();

  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;

    const measure = () => setStageWidth(element.clientWidth);
    measure();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Fit the design width into the stage, never magnifying past 1x.
  const fit = stageWidth > 0 && sceneWidth > 0 ? Math.min(1, stageWidth / sceneWidth) : 1;

  const reset = useCallback(() => {
    setTilt(initialTilt);
    setYaw(initialYaw);
    setZoom(1);
  }, [initialTilt, initialYaw]);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragRef.current = { x: event.clientX, y: event.clientY, tilt, yaw };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    setYaw(wrapYaw(drag.yaw + (event.clientX - drag.x) * 0.45));
    setTilt(clampTilt(drag.tilt + (event.clientY - drag.y) * 0.3));
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 24 : 8;

    switch (event.key) {
      case 'ArrowLeft':
        setYaw((value) => wrapYaw(value - step));
        break;
      case 'ArrowRight':
        setYaw((value) => wrapYaw(value + step));
        break;
      case 'ArrowUp':
        setTilt((value) => clampTilt(value + 6));
        break;
      case 'ArrowDown':
        setTilt((value) => clampTilt(value - 6));
        break;
      case 'Home':
        reset();
        break;
      default:
        return;
    }

    event.preventDefault();
  };

  const adjustZoom = (delta: number) => {
    setZoom((value) => Math.min(1.5, Math.max(0.75, Number((value + delta).toFixed(2)))));
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <div
          ref={stageRef}
          role="group"
          aria-roledescription="interactive 3D scene"
          aria-label={label}
          aria-describedby={instructionsId}
          tabIndex={0}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={handleKeyDown}
          className={`relative touch-pan-y select-none overflow-hidden border border-console-line bg-[radial-gradient(circle_at_50%_30%,#0d1a22_0%,#05080b_70%)] focus:outline-none focus-visible:ring-2 focus-visible:ring-console-lime/60 ${
            dragging ? 'cursor-grabbing' : 'cursor-grab'
          } ${stageClassName}`}
          style={{ perspective: '1150px', perspectiveOrigin: '50% 42%' }}
        >
          <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-20" aria-hidden="true" />

          <div className="absolute inset-0" style={{ transformStyle: 'preserve-3d' }}>
            <div
              className="absolute inset-0"
              style={{
                transformStyle: 'preserve-3d',
                transform: orbitTransform(tilt, yaw, zoom * fit),
                transition: dragging ? 'none' : 'transform 160ms ease-out',
              }}
            >
              {children}
            </div>
          </div>

          <div className="pointer-events-none absolute bottom-2 left-2.5 hidden items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-console-dim sm:flex">
            <Move3d className="h-3 w-3" aria-hidden="true" />
            <span>Drag to orbit · arrows tilt</span>
          </div>
        </div>

        <div className="absolute right-2 top-2 flex items-center gap-1">
          <button
            type="button"
            onClick={() => adjustZoom(-0.1)}
            aria-label="Zoom out"
            title="Zoom out"
            className="flex h-8 w-8 items-center justify-center border border-console-line bg-console-panel/90 text-console-muted transition-colors hover:border-console-strong hover:text-console-text"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => adjustZoom(0.1)}
            aria-label="Zoom in"
            title="Zoom in"
            className="flex h-8 w-8 items-center justify-center border border-console-line bg-console-panel/90 text-console-muted transition-colors hover:border-console-strong hover:text-console-text"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={reset}
            aria-label="Reset the 3D view"
            title="Reset view (Home)"
            className="flex h-8 w-8 items-center justify-center border border-console-line bg-console-panel/90 text-console-muted transition-colors hover:border-console-strong hover:text-console-lime"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p id={instructionsId} className="sr-only">
        {summary} Use the arrow keys to rotate, Shift plus an arrow key to rotate further, and Home to reset the
        view.
      </p>
    </div>
  );
}
