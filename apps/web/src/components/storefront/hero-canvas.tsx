"use client";

import { useEffect, useRef } from "react";
import type * as ThreeTypes from "three";

/**
 * Subtle Three.js "signal network" used as the hero backdrop: drifting nodes
 * and links in the current theme colors. Decorative only (aria-hidden),
 * lazy-loaded after mount, paused off-screen or in a hidden tab, and a
 * single still frame when the user prefers reduced motion.
 */
export function HeroCanvas() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let disposed = false;
    let raf = 0;
    let running = false;
    let visible = true;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let tick = () => {};
    let cleanup = () => {};

    (async () => {
      let THREE: typeof import("three");
      try {
        THREE = await import("three");
      } catch {
        return; // WebGL unavailable: the card background still carries the hero.
      }
      if (disposed) return;

      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
      camera.position.set(0, 0, 7);

      const group = new THREE.Group();
      group.rotation.x = 0.16;
      scene.add(group);

      // Deterministic scatter so the field is stable between visits.
      const rand = (() => {
        let seed = 42;
        return () => {
          seed |= 0;
          seed = (seed + 0x6d2b79f5) | 0;
          let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      })();

      const count = 135;
      const spread = { x: 5.4, y: 2.1, z: 2.2 };
      const positions = new Float32Array(count * 3);
      const points: ThreeTypes.Vector3[] = [];
      for (let i = 0; i < count; i++) {
        const p = new THREE.Vector3(
          (rand() - 0.5) * 2 * spread.x,
          (rand() - 0.5) * 2 * spread.y,
          (rand() - 0.5) * 2 * spread.z,
        );
        points.push(p);
        positions.set([p.x, p.y, p.z], i * 3);
      }

      const pointsGeo = new THREE.BufferGeometry();
      pointsGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const pointsMat = new THREE.PointsMaterial({
        size: 0.055,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const pointsObj = new THREE.Points(pointsGeo, pointsMat);
      group.add(pointsObj);

      const linePositions: number[] = [];
      for (let i = 0; i < count; i++) {
        for (let j = i + 1; j < count; j++) {
          if (points[i].distanceTo(points[j]) < 1.35) {
            linePositions.push(points[i].x, points[i].y, points[i].z, points[j].x, points[j].y, points[j].z);
          }
        }
      }
      const linesGeo = new THREE.BufferGeometry();
      linesGeo.setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(linePositions), 3),
      );
      const linesMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.16 });
      const linesObj = new THREE.LineSegments(linesGeo, linesMat);
      group.add(linesObj);

      const readColors = () => {
        const css = getComputedStyle(document.documentElement);
        const primary = css.getPropertyValue("--primary").trim() || "#2563eb";
        const signal = css.getPropertyValue("--chart-2").trim() || "#22d3ee";
        pointsMat.color.set(primary);
        linesMat.color.set(signal);
      };
      readColors();

      const themeObserver = new MutationObserver(readColors);
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

      const resize = () => {
        const w = wrap.clientWidth;
        const h = wrap.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        if (reduced) renderer.render(scene, camera);
      };
      resize();
      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(wrap);

      let pointerX = 0;
      let pointerY = 0;
      const onPointer = (e: PointerEvent) => {
        pointerX = e.clientX / window.innerWidth - 0.5;
        pointerY = e.clientY / window.innerHeight - 0.5;
      };
      if (!reduced) window.addEventListener("pointermove", onPointer, { passive: true });

      let last = performance.now();
      tick = () => {
        const now = performance.now();
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        group.rotation.y += dt * 0.035 + pointerX * 0.0004;
        group.rotation.x += (0.16 + pointerY * 0.12 - group.rotation.x) * 0.04;
        renderer.render(scene, camera);
        raf = requestAnimationFrame(tick);
      };

      const start = () => {
        if (running || reduced || disposed) return;
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(tick);
      };
      const stop = () => {
        running = false;
        cancelAnimationFrame(raf);
      };

      const intersection = new IntersectionObserver(
        (entries) => {
          visible = entries[0]?.isIntersecting ?? true;
          if (visible && !document.hidden) start();
          else stop();
        },
        { threshold: 0.05 },
      );
      intersection.observe(wrap);

      const onVisibility = () => {
        if (document.hidden) stop();
        else if (visible) start();
      };
      document.addEventListener("visibilitychange", onVisibility);

      if (reduced) {
        group.rotation.y = 0.4;
        renderer.render(scene, camera);
      } else {
        start();
      }

      cleanup = () => {
        stop();
        themeObserver.disconnect();
        resizeObserver.disconnect();
        intersection.disconnect();
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("pointermove", onPointer);
        scene.traverse((obj) => {
          const mesh = obj as ThreeTypes.Mesh;
          mesh.geometry?.dispose?.();
          const mat = (mesh as unknown as { material?: ThreeTypes.Material | ThreeTypes.Material[] }).material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        });
        renderer.dispose();
      };
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      cleanup();
    };
  }, []);

  return (
    <div ref={wrapRef} aria-hidden="true" className="pointer-events-none absolute inset-0">
      <canvas ref={canvasRef} className="h-full w-full opacity-50 dark:opacity-60" />
    </div>
  );
}