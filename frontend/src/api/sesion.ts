// Proyecto 3: el usuario escogido en "Entrar como…".
//
// Identifica, NO autentica: cualquiera puede decir que es Dora. Basta para el proyecto,
// porque lo que se prueba es el RBAC en Prolog. La página no sabe qué puede hacer cada
// usuario: solo manda su nombre en el encabezado X-Usuario y el backend le pregunta a Prolog.

const LLAVE = 'pawfinder.usuario'
const oyentes = new Set<() => void>()

/** Nombre del usuario escogido, o '' si no se ha escogido ninguno. */
export function usuarioActual(): string {
  try {
    return localStorage.getItem(LLAVE) ?? ''
  } catch {
    return '' // navegación privada sin almacenamiento
  }
}

export function cambiarUsuario(usuario: string): void {
  try {
    if (usuario) localStorage.setItem(LLAVE, usuario)
    else localStorage.removeItem(LLAVE)
  } catch {
    // sin almacenamiento: el cambio sólo dura hasta recargar
  }
  oyentes.forEach((avisar) => avisar())
}

export function suscribirUsuario(avisar: () => void): () => void {
  oyentes.add(avisar)
  return () => oyentes.delete(avisar)
}

/** Encabezados que identifican al usuario ante los servicios integrados al RBAC. */
export function encabezadoUsuario(): Record<string, string> {
  const usuario = usuarioActual()
  return usuario ? { 'X-Usuario': usuario } : {}
}
