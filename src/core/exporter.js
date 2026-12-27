// Exporters & Importers: 9:16 WebM reel recording, GLB / STL 3D model export,
// and drag-and-drop import for Blender .glb/.gltf, .obj, .stl, and Gaussian Splats (.ply/.splat).
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { SPLATLoader } from 'three/addons/loaders/SPLATLoader.js';
import { GaussianSplatPLYLoader } from 'three/addons/loaders/GaussianSplatPLYLoader.js';

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Export any THREE.Object3D as a binary .glb file ready for Blender, web, or AR. */
export function exportGLB(root, filename = 'threejs-studio-model.glb') {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      root,
      (result) => {
        const blob = new Blob([result], { type: 'model/gltf-binary' });
        triggerDownload(blob, filename);
        resolve(blob.size);
      },
      (err) => reject(err),
      { binary: true },
    );
  });
}

/** Export any THREE.Object3D as a binary .stl file ready for 3D printing or CAD. */
export function exportSTL(root, filename = 'threejs-studio-model.stl') {
  const exporter = new STLExporter();
  const dataView = exporter.parse(root, { binary: true });
  const blob = new Blob([dataView.buffer], { type: 'application/octet-stream' });
  triggerDownload(blob, filename);
  return blob.size;
}

/** Record the live WebGL canvas directly to a downloadable WebM video clip. */
export class ReelRecorder {
  constructor(canvas) {
    this.canvas = canvas;
    this.recorder = null;
    this.chunks = [];
    this.recording = false;
  }

  start(fps = 60) {
    if (this.recording) return false;
    if (typeof MediaRecorder === 'undefined' || !this.canvas.captureStream) {
      throw new Error('MediaRecorder canvas capture is not supported in this browser.');
    }
    const stream = this.canvas.captureStream(fps);
    const mimeCandidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    this.chunks = [];
    this.recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: 12_000_000,
    });
    this.recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data);
    };
    this.recorder.start(250);
    this.recording = true;
    return true;
  }

  stop(filename = 'threejs-reel.webm') {
    return new Promise((resolve) => {
      if (!this.recording || !this.recorder) {
        resolve(0);
        return;
      }
      this.recorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: this.recorder.mimeType || 'video/webm' });
        this.recording = false;
        this.chunks = [];
        triggerDownload(blob, filename);
        resolve(blob.size);
      };
      this.recorder.stop();
    });
  }
}

/** Normalize an imported mesh/group to fit cleanly on the studio build plate. */
function normalizeImported(object, targetSize = 1.6) {
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) return object;
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const s = targetSize / maxDim;
  object.scale.multiplyScalar(s);
  const scaledBox = new THREE.Box3().setFromObject(object);
  const center = scaledBox.getCenter(new THREE.Vector3());
  object.position.x -= center.x;
  object.position.z -= center.z;
  object.position.y -= scaledBox.min.y;
  object.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return object;
}

/** Load a user-selected File (.glb, .gltf, .obj, .stl, .splat, .ply) into a THREE.Object3D. */
export async function importAssetFile(file) {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const url = URL.createObjectURL(file);
  try {
    if (ext === 'glb' || ext === 'gltf') {
      const gltf = await new GLTFLoader().loadAsync(url);
      return normalizeImported(gltf.scene);
    }
    if (ext === 'obj') {
      const obj = await new OBJLoader().loadAsync(url);
      return normalizeImported(obj);
    }
    if (ext === 'stl') {
      const geo = await new STLLoader().loadAsync(url);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, roughness: 0.3, metalness: 0.15, clearcoat: 0.4 }),
      );
      return normalizeImported(mesh);
    }
    if (ext === 'splat') {
      const splat = await new SPLATLoader().loadAsync(url);
      return splat;
    }
    if (ext === 'ply') {
      const splat = await new GaussianSplatPLYLoader().loadAsync(url);
      return splat;
    }
    throw new Error(`Unsupported format ".${ext}". Try .glb, .gltf, .obj, .stl, .splat, or .ply.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}
