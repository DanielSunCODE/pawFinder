// Proyecto 3: los usuarios de ejemplo salen de Prolog (logico/rbac.pl), no de la página.
// Si se agrega un usuario en rbac.pl, aparece solo en el selector "Entrar como…".
import { config } from '../config'
import { ErrorApi, SIN_CONEXION, mensajePorEstado } from './errores'

export interface UsuarioRbac {
  usuario: string
  rol: string
}

/** GET /rbac/usuarios → [{ usuario, rol }]. En Docker lo reenvía nginx; en desarrollo, Vite. */
export async function listarUsuariosRbac(): Promise<UsuarioRbac[]> {
  let respuesta: Response
  try {
    respuesta = await fetch(`${config.rbacUrl}/usuarios`, { signal: AbortSignal.timeout(5_000) })
  } catch {
    throw new ErrorApi(mensajePorEstado(SIN_CONEXION), SIN_CONEXION)
  }
  if (!respuesta.ok) throw new ErrorApi(mensajePorEstado(respuesta.status), respuesta.status)
  return (await respuesta.json()) as UsuarioRbac[]
}

/** Los permisos que usa la página. Deben existir como directo/2 en logico/rbac.pl. */
export type Permiso = 'ver' | 'registrar' | 'editar' | 'borrar'

export interface PermisosRbac {
  usuario: string
  permisos: Permiso[]
}

/** GET /rbac/permisos?usuario=ana → { usuario, permisos }. Todo lo que puede, contando lo heredado. */
export async function obtenerPermisos(usuario: string): Promise<PermisosRbac> {
  let respuesta: Response
  try {
    respuesta = await fetch(`${config.rbacUrl}/permisos?usuario=${encodeURIComponent(usuario)}`, {
      signal: AbortSignal.timeout(5_000),
    })
  } catch {
    throw new ErrorApi(mensajePorEstado(SIN_CONEXION), SIN_CONEXION)
  }
  if (!respuesta.ok) throw new ErrorApi(mensajePorEstado(respuesta.status), respuesta.status)
  return (await respuesta.json()) as PermisosRbac
}
