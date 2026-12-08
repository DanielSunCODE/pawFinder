// El usuario escogido en "Entrar como…"; el componente se vuelve a pintar cuando cambia.
import { useSyncExternalStore } from 'react'
import { suscribirUsuario, usuarioActual } from '../api/sesion'

export function useUsuario(): string {
  return useSyncExternalStore(suscribirUsuario, usuarioActual)
}
