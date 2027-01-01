import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
// Due pagine: l'app (index.html) e l'Ufficio 3D (ufficio/ufficio.html, stesso indirizzo di prima: /ufficio/ufficio.html).
// three e i suoi addons sono quelli di node_modules: un solo three per tutte e due (Vite lo mette in un pezzo condiviso).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { host: '127.0.0.1', port: 5174 },
  build: { rollupOptions: { input: { main: fileURLToPath(new URL('index.html', import.meta.url)), ufficio: fileURLToPath(new URL('ufficio/ufficio.html', import.meta.url)) } } },
})
