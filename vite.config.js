import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { defineConfig } from 'vite';

const require = createRequire(import.meta.url);

// Inline binary virtual modules so WASM (manifold-3d) and our Blender-exported 3BHK GLB
// load reliably in memory across every dev server, proxy, and static host.
function binaryAssetPlugin() {
  const map = {
    'virtual:manifold-wasm': () => require.resolve('manifold-3d/manifold.wasm'),
    'virtual:3bhk-glb': () => path.resolve(process.cwd(), 'blender/exports/3bhk_home_plan.glb'),
  };
  return {
    name: 'inline-binary-assets',
    resolveId(id) {
      if (id in map) return '\0' + id;
    },
    load(id) {
      const key = id.startsWith('\0') ? id.slice(1) : null;
      if (!key || !(key in map)) return null;
      const b64 = fs.readFileSync(map[key]()).toString('base64');
      return `const b64 = "${b64}";
const bin = atob(b64);
const bytes = new Uint8Array(bin.length);
for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
export default bytes;`;
    },
  };
}

export default defineConfig({
  plugins: [binaryAssetPlugin()],
  optimizeDeps: {
    exclude: ['manifold-3d'],
  },
  build: {
    chunkSizeWarningLimit: 2200,
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id === '\0virtual:manifold-wasm') return 'manifold-wasm';
          if (id === '\0virtual:3bhk-glb') return 'blender-3bhk-glb';
          if (id.includes('node_modules/three/examples/')) return 'three-addons';
          if (id.includes('node_modules/three/')) return 'three-core';
          if (id.includes('node_modules/three-bvh-csg') || id.includes('node_modules/three-mesh-bvh') || id.includes('node_modules/manifold-3d')) return 'cad-geometry';
          if (id.includes('node_modules/gsap') || id.includes('node_modules/lil-gui')) return 'ui-motion';
        },
      },
    },
  },
});
