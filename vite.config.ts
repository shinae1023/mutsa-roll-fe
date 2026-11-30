/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The app calls /api on its own origin, so the API server needs no CORS setup.
// Here Vite forwards it; in production the web server serving dist/ must do the same.
const proxy = { '/api': process.env.API_TARGET ?? 'http://localhost:8080' }

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
  test: { include: ['src/**/*.test.ts'] },
})
