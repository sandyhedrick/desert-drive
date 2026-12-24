import { defineConfig, type Plugin } from 'vite';

/** The physics engine comes with its program packed as text inside the script. Ship it as a file of its own: a smaller download, and the browser unpacks it while it arrives. */
const physicsFile = (): Plugin => ({
  name: 'physics-file', apply: 'build',
  transform(code, id) {
    if (!/rapier3d-compat[\\/]dist[\\/]rapier\.mjs/.test(id)) return;
    const packed = /[\w$]+\.toByteArray\("([A-Za-z0-9+/=]{100000,})"\)\.buffer/.exec(code);
    if (!packed) throw new Error('The physics package has changed: its packed program was not found.');
    const ref = this.emitFile({ type: 'asset', name: 'physics.wasm', source: Buffer.from(packed[1], 'base64') });
    return { code: code.slice(0, packed.index) + `new URL(import.meta.ROLLUP_FILE_URL_${ref})` + code.slice(packed.index + packed[0].length), map: null };
  },
});
export default defineConfig({ base: './', server: { port: 5199, strictPort: true }, build: { chunkSizeWarningLimit: 4000 }, plugins: [physicsFile()] });
