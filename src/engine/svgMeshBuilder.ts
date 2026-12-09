import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';

export interface ExtrudeOptions {
  depth: number;
  bevelThickness: number;
  bevelSize: number;
  bevelSegments: number;
  curveSegments: number;
  targetHeight: number;
  centerXY?: boolean;
}

export interface BuiltSvgPart {
  mesh: THREE.Mesh;
  color: THREE.Color;
  name: string;
}

export interface BuiltSvgGroup {
  group: THREE.Group;
  parts: BuiltSvgPart[];
  size: THREE.Vector3;
}

/**
 * Flips triangle winding order for a non-indexed BufferGeometry after Y-axis inversion
 * so outward-facing normals and front-face culling remain accurate.
 */
function flipNonIndexedWinding(geometry: THREE.BufferGeometry): void {
  const pos = geometry.getAttribute('position');
  if (!pos) return;
  const uv = geometry.getAttribute('uv');
  const count = pos.count;

  for (let i = 0; i + 2 < count; i += 3) {
    const x1 = pos.getX(i + 1);
    const y1 = pos.getY(i + 1);
    const z1 = pos.getZ(i + 1);
    pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
    pos.setXYZ(i + 2, x1, y1, z1);

    if (uv) {
      const u1 = uv.getX(i + 1);
      const v1 = uv.getY(i + 1);
      uv.setXY(i + 1, uv.getX(i + 2), uv.getY(i + 2));
      uv.setXY(i + 2, u1, v1);
    }
  }
  pos.needsUpdate = true;
  if (uv) uv.needsUpdate = true;
}

export function buildExtrudedSvg(
  svgString: string,
  options: ExtrudeOptions,
  partNames?: string[]
): BuiltSvgGroup {
  const loader = new SVGLoader();
  const svgData = loader.parse(svgString);

  const rawGroup = new THREE.Group();
  const parts: BuiltSvgPart[] = [];

  svgData.paths.forEach((path, pathIdx) => {
    const userData = path.userData as { style?: { fill?: string } } | undefined;
    const fill = userData?.style?.fill;
    if (!fill || fill === 'none' || fill === 'transparent') {
      return;
    }

    const baseColor = path.color.clone();
    if (fill !== 'none') {
      baseColor.setStyle(fill);
    }
    const shapes = path.toShapes();
    if (shapes.length === 0) return;

    const geometry = new THREE.ExtrudeGeometry(shapes, {
      depth: options.depth,
      bevelEnabled: options.bevelThickness > 0 && options.bevelSize > 0,
      bevelThickness: options.bevelThickness,
      bevelSize: options.bevelSize,
      bevelSegments: options.bevelSegments,
      curveSegments: options.curveSegments,
    });

    // Flip Y from SVG down-coordinates to Three.js up-coordinates
    geometry.scale(1, -1, 1);
    flipNonIndexedWinding(geometry);
    geometry.computeVertexNormals();

    const material = new THREE.MeshPhysicalMaterial({
      color: baseColor,
      roughness: 0.2,
      metalness: 0.18,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      reflectivity: 0.9,
      ior: 1.5,
      emissive: baseColor.clone().multiplyScalar(0.08),
      emissiveIntensity: 0.6,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    const partName = partNames?.[parts.length] ?? `part-${pathIdx}`;
    mesh.name = partName;

    rawGroup.add(mesh);
    parts.push({ mesh, color: baseColor, name: partName });
  });

  // Measure raw bounds and normalize to targetHeight
  const box = new THREE.Box3().setFromObject(rawGroup);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  box.getSize(rawSize);
  box.getCenter(rawCenter);

  const scale = rawSize.y > 0 ? options.targetHeight / rawSize.y : 1;

  const container = new THREE.Group();
  rawGroup.scale.setScalar(scale);

  if (options.centerXY !== false) {
    rawGroup.position.set(
      -rawCenter.x * scale,
      -rawCenter.y * scale,
      -rawCenter.z * scale
    );
  } else {
    rawGroup.position.set(0, 0, -rawCenter.z * scale);
  }

  container.add(rawGroup);
  container.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(container);
  const finalSize = new THREE.Vector3();
  finalBox.getSize(finalSize);

  // Store each part's base local Z so Explode slider preserves original layout
  parts.forEach((p, idx) => {
    p.mesh.userData.basePosition = p.mesh.position.clone();
    p.mesh.userData.partIndex = idx;
    p.mesh.userData.baseColor = p.color.clone();
  });

  return { group: container, parts, size: finalSize };
}

/**
 * Moves each part's local geometry origin to its own bottom-center so individual
 * letters can pop/scale cleanly from the baseline without drifting horizontally.
 * Returns each part's local X coordinate inside `built.group`.
 */
export function recenterPartPivotsToBottom(built: BuiltSvgGroup): number[] {
  const rawGroup = built.group.children[0];
  const scale = rawGroup.scale.x;
  const xOffsets: number[] = [];

  for (const part of built.parts) {
    part.mesh.geometry.computeBoundingBox();
    const bb = part.mesh.geometry.boundingBox;
    if (!bb) {
      xOffsets.push(0);
      continue;
    }
    const cx = (bb.min.x + bb.max.x) * 0.5;
    const by = bb.min.y;
    const cz = (bb.min.z + bb.max.z) * 0.5;

    part.mesh.geometry.translate(-cx, -by, -cz);
    part.mesh.position.set(cx, by, cz);
    part.mesh.userData.basePosition = part.mesh.position.clone();

    const groupLocalX = rawGroup.position.x + cx * scale;
    xOffsets.push(groupLocalX);
  }

  return xOffsets;
}

/**
 * Sample N surface points across a BuiltSvgGroup for GPU particle morph targets.
 */
export function samplePointsFromGroup(
  built: BuiltSvgGroup,
  count: number,
  offset: THREE.Vector3 = new THREE.Vector3(),
  scaleFactor = 1
): { positions: Float32Array; colors: Float32Array } {
  built.group.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(built.group.matrixWorld).invert();

  interface TriangleEntry {
    a: THREE.Vector3;
    b: THREE.Vector3;
    c: THREE.Vector3;
    area: number;
    color: THREE.Color;
  }

  const triangles: TriangleEntry[] = [];
  let totalArea = 0;

  const tempA = new THREE.Vector3();
  const tempB = new THREE.Vector3();
  const tempC = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  for (const part of built.parts) {
    const geom = part.mesh.geometry;
    const pos = geom.getAttribute('position');
    if (!pos) continue;

    const localMatrix = new THREE.Matrix4().multiplyMatrices(
      rootInv,
      part.mesh.matrixWorld
    );

    for (let i = 0; i + 2 < pos.count; i += 3) {
      tempA.fromBufferAttribute(pos, i).applyMatrix4(localMatrix);
      tempB.fromBufferAttribute(pos, i + 1).applyMatrix4(localMatrix);
      tempC.fromBufferAttribute(pos, i + 2).applyMatrix4(localMatrix);

      ab.subVectors(tempB, tempA);
      ac.subVectors(tempC, tempA);
      cross.crossVectors(ab, ac);
      const area = 0.5 * cross.length();
      if (area > 1e-7) {
        triangles.push({
          a: tempA.clone(),
          b: tempB.clone(),
          c: tempC.clone(),
          area,
          color: part.color,
        });
        totalArea += area;
      }
    }
  }

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  if (triangles.length === 0 || totalArea <= 0) {
    return { positions, colors };
  }

  // Build cumulative distribution for uniform surface sampling
  const cdf = new Float64Array(triangles.length);
  let acc = 0;
  for (let i = 0; i < triangles.length; i++) {
    acc += triangles[i].area / totalArea;
    cdf[i] = acc;
  }

  const pt = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    const r = Math.random();
    let lo = 0;
    let hi = cdf.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    const tri = triangles[lo];

    // Uniform random barycentric sample
    let u = Math.random();
    let v = Math.random();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const w = 1 - u - v;

    pt.set(0, 0, 0)
      .addScaledVector(tri.a, w)
      .addScaledVector(tri.b, u)
      .addScaledVector(tri.c, v);

    positions[i * 3] = pt.x * scaleFactor + offset.x;
    positions[i * 3 + 1] = pt.y * scaleFactor + offset.y;
    positions[i * 3 + 2] = pt.z * scaleFactor + offset.z;

    colors[i * 3] = tri.color.r;
    colors[i * 3 + 1] = tri.color.g;
    colors[i * 3 + 2] = tri.color.b;
  }

  return { positions, colors };
}
