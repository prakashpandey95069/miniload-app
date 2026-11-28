import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, '..', '')
  const mapsKey =
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    rootEnv.VITE_GOOGLE_MAPS_API_KEY ||
    rootEnv.GOOGLE_MAPS_API_KEY ||
    ''

  return {
    envDir: '..',
    plugins: [react(), tailwindcss()],
    define: {
      __GOOGLE_MAPS_API_KEY__: JSON.stringify(mapsKey),
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
    },
  }
})