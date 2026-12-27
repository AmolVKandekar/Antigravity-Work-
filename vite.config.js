import fs from 'node:fs';
import { createRequire } from 'node:module';
import { defineConfig } from 'vite';

const require = createRequire(import.meta.url);

// Lazy ES-module wrapper for manifold-3d's WASM binary so it loads cleanly via Module({ wasmBinary })
// across every dev server, proxy, and static CDN without relying on .wasm MIME/subresource config.
function manifoldWasmPlugin() {
  const virtualId = 'virtual:manifold-wasm';
  const resolvedId = '\0' + virtualId;
  return {
    name: 'manifold-wasm-inline',
    resolveId(id) {
      if (id === virtualId) return resolvedId;
    },
    load(id) {
      if (id !== resolvedId) return null;
      const wasmPath = require.resolve('manifold-3d/manifold.wasm');
      const b64 = fs.readFileSync(wasmPath).toString('base64');
      return `const b64 = "${b64}";
const bin = atob(b64);
const bytes = new Uint8Array(bin.length);
for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
export default bytes;`;
    },
  };
}

export default defineConfig({
  plugins: [manifoldWasmPlugin()],
  optimizeDeps: {
    exclude: ['manifold-3d'],
  },
  build: {
    chunkSizeWarningLimit: 950,
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id === '\0virtual:manifold-wasm') return 'manifold-wasm';
          if (id.includes('node_modules/three/examples/')) return 'three-addons';
          if (id.includes('node_modules/three/')) return 'three-core';
          if (id.includes('node_modules/three-bvh-csg') || id.includes('node_modules/three-mesh-bvh') || id.includes('node_modules/manifold-3d')) return 'cad-geometry';
          if (id.includes('node_modules/gsap') || id.includes('node_modules/lil-gui')) return 'ui-motion';
        },
      },
    },
  },
});
