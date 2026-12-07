import basicSsl from '@vitejs/plugin-basic-ssl'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Lee .env, .env.local, etc. (incluye variables sin el prefijo VITE_, sólo aquí en Node).
  const env = loadEnv(mode, process.cwd(), '')
  const urlBackend = env.BACKEND_URL || 'http://localhost:3000'
  const urlFuncional = env.FUNCIONAL_URL || 'http://localhost:4000'
  const urlRbac = env.RBAC_URL || 'http://localhost:8000'

  // Todo lo que empiece con /api se reenvía al backend, lo que empiece con /f al servicio Elixir
  // (Proyecto 2) y /rbac al servicio Prolog (Proyecto 3). Así el navegador sólo habla con un origen (el de Vite): no hay problemas de CORS
  // ni de mezclar http con https. En Docker, el mismo reparto lo hace nginx (proxy/nginx.conf).
  const proxy = {
    '/api': { target: urlBackend, changeOrigin: true },
    '/f': { target: urlFuncional, changeOrigin: true },
    // Proyecto 3: el RBAC en Prolog (logico/web.pl). La página sólo lo usa para "Entrar como…".
    '/rbac': { target: urlRbac, changeOrigin: true },
  }

  return {
    // En modo "red" (npm run dev:red) se sirve con HTTPS para que el celular permita
    // usar la ubicación. El certificado es autofirmado: el navegador mostrará una advertencia.
    plugins: [react(), tailwindcss(), ...(mode === 'red' ? [basicSsl()] : [])],
    server: { proxy },
    preview: { proxy },
  }
})
