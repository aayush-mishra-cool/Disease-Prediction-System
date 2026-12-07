import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Built files go into the Flask app's static folder, so `python main.py`
// serves the 3D site without Node being installed.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: '/static/anatomy/',
  build: {
    outDir: '../static/anatomy',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: { manualChunks(id) { if (id.includes('node_modules/three/')) return 'three'; if (id.includes('@react-three')) return 'r3f'; if (id.includes('gsap') || id.includes('framer-motion') || id.includes('motion-dom')) return 'motion'; } },
    },
  },
});
