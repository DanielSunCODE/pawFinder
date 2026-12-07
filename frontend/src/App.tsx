// Rutas de la aplicación: qué pantalla se muestra en cada URL.
import { BrowserRouter, Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import { PermisosProvider, RequierePermiso } from './components/Permisos'
import { DetallePage } from './pages/DetallePage'
import { EstadisticasPage } from './pages/EstadisticasPage'
import { ListaPage } from './pages/ListaPage'
import { MapaPage } from './pages/MapaPage'
import { NoEncontradaPage } from './pages/NoEncontradaPage'
import { RegistrarPage } from './pages/RegistrarPage'

// Proyecto 3: cada ruta dice QUÉ permiso pide; si el usuario lo tiene lo contesta Prolog.
// Así no se entra escribiendo la URL a mano. (El backend vuelve a revisar al guardar.)
export function App() {
  return (
    <BrowserRouter>
      <PermisosProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<RequierePermiso permiso="ver"><MapaPage /></RequierePermiso>} />
            <Route path="perritos" element={<RequierePermiso permiso="ver"><ListaPage /></RequierePermiso>} />
            <Route path="perritos/:id" element={<RequierePermiso permiso="ver"><DetallePage /></RequierePermiso>} />
            <Route path="estadisticas" element={<RequierePermiso permiso="ver"><EstadisticasPage /></RequierePermiso>} />
            <Route path="registrar" element={<RequierePermiso permiso="registrar"><RegistrarPage /></RequierePermiso>} />
            <Route path="*" element={<NoEncontradaPage />} />
          </Route>
        </Routes>
      </PermisosProvider>
    </BrowserRouter>
  )
}
