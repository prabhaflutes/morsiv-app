import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ROOM_THEME_PRESETS, WOOD_STYLE_COLORS } from '../../services/libraryService';
import type { LibraryItem, LibraryRoom, RoomShelf } from '../../types';

interface Library3DSceneProps {
  room: LibraryRoom;
  selectedShelfId: string | null;
  onSelectShelf: (shelf: RoomShelf) => void;
  onSelectItem: (shelf: RoomShelf, item: LibraryItem) => void;
  onFallbackTo2D: () => void;
}

class SceneErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function makeLabelTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = fg;
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 18), canvas.width / 2, canvas.height / 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const ThreeCanvas: React.FC<Library3DSceneProps> = ({
  room,
  selectedShelfId,
  onSelectShelf,
  onSelectItem,
  onFallbackTo2D,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 420;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    } catch {
      setContextLost(true);
      onFallbackTo2D();
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
      onFallbackTo2D();
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost, false);

    const preset = ROOM_THEME_PRESETS[room.theme] ?? ROOM_THEME_PRESETS['warm-wood'];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(preset.skyColor);
    scene.fog = new THREE.Fog(preset.skyColor, 10, 22);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 40);

    // Orbit state
    let theta = 0.0;
    let phi = 1.28;
    let radius = 7.4;
    let targetX = 0;
    let targetY = 1.35;
    let targetZ = -0.3;

    const updateCamera = () => {
      const clampedPhi = Math.max(0.85, Math.min(1.52, phi));
      const clampedR = Math.max(3.6, Math.min(11.0, radius));
      camera.position.set(
        targetX + clampedR * Math.sin(clampedPhi) * Math.sin(theta),
        targetY + clampedR * Math.cos(clampedPhi),
        targetZ + clampedR * Math.sin(clampedPhi) * Math.cos(theta)
      );
      camera.lookAt(targetX, targetY, targetZ);
    };
    updateCamera();

    // Lighting
    const ambient = new THREE.AmbientLight(preset.ambientColor, 1.15);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight('#FFFFFF', 0.95);
    keyLight.position.set(3.5, 6.5, 4.5);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(preset.accentColor, 0.25);
    fillLight.position.set(-4, 2.5, 2);
    scene.add(fillLight);

    // Floor
    const floorMat = new THREE.MeshStandardMaterial({
      color: preset.floorColor,
      roughness: 0.78,
      metalness: 0.05,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(9, 0.16, 7.6), floorMat);
    floor.position.set(0, -0.08, -0.2);
    scene.add(floor);

    // Walls
    const wallMat = new THREE.MeshStandardMaterial({
      color: room.wallColor || preset.wallColor,
      roughness: 0.9,
      metalness: 0.02,
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(9, 4.2, 0.18), wallMat);
    backWall.position.set(0, 2.0, -3.1);
    scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.2, 7.6), wallMat);
    leftWall.position.set(-4.4, 2.0, -0.2);
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.2, 7.6), wallMat);
    rightWall.position.set(4.4, 2.0, -0.2);
    scene.add(rightWall);

    // Daylight Window on left wall
    const winFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 1.9, 2.1),
      new THREE.MeshBasicMaterial({ color: '#FFFFFF' })
    );
    winFrame.position.set(-4.35, 2.25, -0.9);
    scene.add(winFrame);
    const winGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 1.65, 1.85),
      new THREE.MeshBasicMaterial({ color: preset.skyColor })
    );
    winGlow.position.set(-4.33, 2.25, -0.9);
    scene.add(winGlow);

    // Subtle ceiling lamp glow bar
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.08, 0.35),
      new THREE.MeshBasicMaterial({ color: '#FFFDF5' })
    );
    lamp.position.set(0, 3.85, -1.0);
    scene.add(lamp);

    // Interactive pick targets
    const pickTargets: THREE.Object3D[] = [];

    room.shelves.forEach((shelf) => {
      const group = new THREE.Group();
      const basePos = shelf.position ?? { x: 0, y: 0, z: -2.4 };
      group.position.set(basePos.x, 0, basePos.z);

      if (shelf.wall === 'left') group.rotation.y = Math.PI / 2;
      if (shelf.wall === 'right') group.rotation.y = -Math.PI / 2;

      const isSelected = shelf.id === selectedShelfId;
      const w = shelf.width || 2.8;
      const rows = Math.max(2, Math.min(5, shelf.rows || 3));
      const rowH = 0.62;
      const totalH = rows * rowH + 0.28;
      const depth = 0.56;
      const woodColor = WOOD_STYLE_COLORS[shelf.woodStyle] ?? WOOD_STYLE_COLORS.oak;

      const woodMat = new THREE.MeshStandardMaterial({
        color: woodColor,
        roughness: 0.65,
        metalness: 0.06,
      });

      // Side panels
      const sideGeo = new THREE.BoxGeometry(0.09, totalH, depth);
      const leftSide = new THREE.Mesh(sideGeo, woodMat);
      leftSide.position.set(-w / 2, totalH / 2, 0);
      const rightSide = new THREE.Mesh(sideGeo, woodMat);
      rightSide.position.set(w / 2, totalH / 2, 0);
      group.add(leftSide, rightSide);

      // Back panel
      const backPanel = new THREE.Mesh(
        new THREE.BoxGeometry(w, totalH, 0.05),
        new THREE.MeshStandardMaterial({ color: isSelected ? '#0EA5A4' : '#3E2F24', roughness: 0.9, opacity: 0.85 })
      );
      backPanel.position.set(0, totalH / 2, -depth / 2 + 0.03);
      backPanel.userData = { kind: 'shelf', shelf };
      group.add(backPanel);
      pickTargets.push(backPanel);

      // Shelf planks
      for (let r = 0; r <= rows; r++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.07, depth + 0.04), woodMat);
        plank.position.set(0, 0.08 + r * rowH, 0);
        plank.userData = { kind: 'shelf', shelf };
        group.add(plank);
        pickTargets.push(plank);
      }

      // Brass nameplate plaque
      const plaqueTex = makeLabelTexture(
        shelf.name,
        isSelected ? '#0EA5A4' : '#C89D46',
        '#FFFFFF'
      );
      const plaque = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(1.5, w * 0.55), 0.24, 0.05),
        new THREE.MeshBasicMaterial({ map: plaqueTex })
      );
      plaque.position.set(0, totalH + 0.14, depth / 2 - 0.02);
      plaque.userData = { kind: 'shelf', shelf };
      group.add(plaque);
      pickTargets.push(plaque);

      // Books / framed items
      const perRow = Math.max(4, Math.floor(w / 0.28));
      shelf.items.forEach((item, idx) => {
        const r = Math.floor(idx / perRow);
        if (r >= rows) return;
        const c = idx % perRow;
        const xStart = -w / 2 + 0.24;
        const x = xStart + c * 0.25;
        const yBase = 0.12 + r * rowH;
        const bookH = 0.42 + ((idx * 13) % 7) * 0.018;
        const bookGeo = new THREE.BoxGeometry(0.18, bookH, 0.34);
        const bookMat = new THREE.MeshStandardMaterial({
          color: item.spineColor || '#0EA5A4',
          roughness: 0.5,
          metalness: 0.08,
        });
        const bookMesh = new THREE.Mesh(bookGeo, bookMat);
        bookMesh.position.set(x, yBase + bookH / 2, 0.04);
        bookMesh.userData = { kind: 'item', shelf, item };
        group.add(bookMesh);
        pickTargets.push(bookMesh);

        // Top ribbon strip
        const ribbon = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.05, 0.04),
          new THREE.MeshBasicMaterial({ color: item.ribbonColor || '#EAB308' })
        );
        ribbon.position.set(x, yBase + bookH - 0.04, 0.21);
        group.add(ribbon);
      });

      scene.add(group);
    });

    // Pointer + touch orbit / pinch-zoom / tap picking
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;
    let pinchStartDist: number | null = null;
    let pinchStartRadius = radius;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      moved = false;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging || pinchStartDist !== null) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 5) moved = true;
      theta -= dx * 0.008;
      theta = Math.max(-1.05, Math.min(1.05, theta));
      phi -= dy * 0.006;
      lastX = e.clientX;
      lastY = e.clientY;
      updateCamera();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isDragging && !moved && pinchStartDist === null) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(pickTargets, false);
        if (hits.length > 0) {
          const data = hits[0].object.userData as {
            kind: 'shelf' | 'item';
            shelf: RoomShelf;
            item?: LibraryItem;
          };
          if (data.kind === 'item' && data.item) {
            onSelectItem(data.shelf, data.item);
          } else if (data.kind === 'shelf') {
            onSelectShelf(data.shelf);
            targetX = data.shelf.position.x * 0.45;
            radius = 5.6;
            updateCamera();
          }
        }
      }
      isDragging = false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchStartDist = Math.hypot(dx, dy);
        pinchStartRadius = radius;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartDist !== null) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        radius = pinchStartRadius * (pinchStartDist / Math.max(dist, 20));
        updateCamera();
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchStartDist = null;
      }
    };

    const dom = renderer.domElement;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('touchstart', onTouchStart, { passive: true });
    dom.addEventListener('touchmove', onTouchMove, { passive: true });
    dom.addEventListener('touchend', onTouchEnd, { passive: true });

    let rafId = 0;
    const renderLoop = () => {
      rafId = requestAnimationFrame(renderLoop);
      renderer.render(scene, camera);
    };
    renderLoop();

    const onResize = () => {
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('webglcontextlost', onLost);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('touchstart', onTouchStart);
      dom.removeEventListener('touchmove', onTouchMove);
      dom.removeEventListener('touchend', onTouchEnd);
      renderer.dispose();
    };
  }, [room, selectedShelfId, onSelectShelf, onSelectItem, onFallbackTo2D]);

  if (contextLost) {
    return (
      <div className="flex h-[340px] flex-col items-center justify-center rounded-3xl bg-[#FBF8F3] p-6 text-center text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        3D view unavailable on this device — switched to fast 2D list view.
      </div>
    );
  }

  return (
    <div className="relative h-[360px] w-full overflow-hidden rounded-3xl border border-slate-200/80 shadow-inner dark:border-slate-700">
      <div ref={mountRef} className="h-full w-full" />
      <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full bg-slate-900/55 px-3 py-1 text-[10px] font-semibold text-white backdrop-blur-md">
        Drag to orbit • Pinch to zoom • Tap shelf or book
      </div>
    </div>
  );
};

export const Library3DScene: React.FC<Library3DSceneProps> = (props) => {
  return (
    <SceneErrorBoundary
      fallback={
        <div className="flex h-[340px] flex-col items-center justify-center rounded-3xl bg-[#FBF8F3] p-6 text-center text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <p className="font-bold">3D Room couldn&apos;t initialize</p>
          <button
            type="button"
            onClick={props.onFallbackTo2D}
            className="mt-3 rounded-full bg-[#0EA5A4] px-4 py-2 text-xs font-bold text-white"
          >
            Switch to 2D View
          </button>
        </div>
      }
    >
      <ThreeCanvas {...props} />
    </SceneErrorBoundary>
  );
};
