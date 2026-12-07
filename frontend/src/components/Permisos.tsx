// Proyecto 3: lo que la página MUESTRA según el RBAC de Prolog.
//
// Cada vez que cambia el usuario de "Entrar como…", se le pregunta a Prolog
// GET /rbac/permisos?usuario=… y con esa lista se apagan los botones y pestañas
// y se bloquean las rutas. La página solo sabe QUÉ permiso pide cada cosa; QUIÉN
// lo tiene lo contesta Prolog. Aquí no hay ningún nombre de rol.
//
// Esto es para mostrar. Quien bloquea de verdad es el backend (integración 2):
// aunque alguien se salte la página, el servicio contesta 403.
import { Lock, UserRound } from 'lucide-react'
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { obtenerPermisos, type Permiso } from '../api/rbac'
import { useAsync } from '../hooks/useAsync'
import { useUsuario } from '../hooks/useUsuario'
import { clases } from '../utils/clases'
import { Cargando, MensajeError, Vacio } from './Estado'

interface EstadoPermisos {
  usuario: string
  /** true mientras Prolog no ha contestado por el usuario actual. */
  cargando: boolean
  error: string | null
  puede: (permiso: Permiso) => boolean
}

const ContextoPermisos = createContext<EstadoPermisos | null>(null)

export function PermisosProvider({ children }: { children: ReactNode }) {
  const usuario = useUsuario()
  const { datos, error, reintentar } = useAsync(() => obtenerPermisos(usuario), [usuario])

  // useAsync conserva la respuesta anterior mientras llega la nueva: solo vale si es de este usuario.
  const vigentes = datos?.usuario === usuario ? datos.permisos : null
  const estado = useMemo<EstadoPermisos>(
    () => ({
      usuario,
      cargando: vigentes === null && !error,
      error,
      puede: (permiso) => vigentes?.includes(permiso) ?? false,
    }),
    [usuario, vigentes, error],
  )

  return (
    <ContextoPermisos.Provider value={estado}>
      {error && (
        <div className="fixed inset-x-0 top-(--alto-encabezado) z-1000 mx-auto max-w-140 px-4 pt-2">
          <MensajeError mensaje={`No pudimos preguntar tus permisos. ${error}`} alReintentar={reintentar} />
        </div>
      )}
      {children}
    </ContextoPermisos.Provider>
  )
}

export function usePermisos(): EstadoPermisos {
  const estado = useContext(ContextoPermisos)
  if (!estado) throw new Error('usePermisos se usa dentro de <PermisosProvider>')
  return estado
}

/** Para qué se usa cada permiso, en palabras de la página. */
const ACCION: Record<Permiso, string> = {
  ver: 'ver los perritos',
  registrar: 'registrar perritos',
  editar: 'corregir registros',
  borrar: 'borrar registros',
}

/** Texto del aviso cuando algo está apagado. */
export function motivoSinPermiso(usuario: string, permiso: Permiso): string {
  return usuario
    ? `${usuario} no tiene permiso para ${ACCION[permiso]}.`
    : `Escoge un usuario en "Entrar como…" para ${ACCION[permiso]}.`
}

/**
 * Guardián de una ruta: si el usuario no tiene `permiso`, no se muestra la página
 * aunque se haya escrito la URL a mano.
 */
export function RequierePermiso({ permiso, children }: { permiso: Permiso; children: ReactNode }) {
  const { usuario, cargando, error, puede } = usePermisos()

  if (cargando) return <Cargando texto="Revisando tus permisos…" />
  if (puede(permiso)) return <>{children}</>
  if (error) return null // el aviso de arriba ya explica qué pasó

  return (
    <Vacio icono={usuario ? <Lock size={32} /> : <UserRound size={32} />} titulo={usuario ? 'Sin permiso' : '¿Quién eres?'}>
      <p>{motivoSinPermiso(usuario, permiso)}</p>
      {usuario && puede('ver') && (
        <Link to="/" className="boton boton--primario">
          Ir al mapa
        </Link>
      )}
    </Vacio>
  )
}

type ClaseEnlace = string | ((estado: { isActive: boolean }) => string)

interface PropsEnlace {
  permiso: Permiso
  to: string
  className: ClaseEnlace
  children: ReactNode
  /** Usar NavLink (resalta la pestaña activa). */
  nav?: boolean
  end?: boolean
}

/** Enlace o pestaña que se apaga (opaco y sin navegar) si el usuario no tiene `permiso`. */
export function EnlaceConPermiso({ permiso, to, className, children, nav = false, end }: PropsEnlace) {
  const { usuario, cargando, puede } = usePermisos()

  if (!puede(permiso)) {
    const base = typeof className === 'function' ? className({ isActive: false }) : className
    return (
      <span
        role="link"
        aria-disabled="true"
        title={cargando ? 'Revisando permisos…' : motivoSinPermiso(usuario, permiso)}
        className={clases(base, 'cursor-not-allowed opacity-40 select-none')}
      >
        {children}
      </span>
    )
  }

  return nav ? (
    <NavLink to={to} end={end} className={className}>
      {children}
    </NavLink>
  ) : (
    <Link to={to} className={typeof className === 'function' ? className({ isActive: false }) : className}>
      {children}
    </Link>
  )
}
