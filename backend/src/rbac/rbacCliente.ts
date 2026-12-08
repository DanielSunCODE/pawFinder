/**
 * Cáscara del RBAC (Proyecto 3, integración 2): le pregunta a Prolog por HTTP.
 *
 * Aquí NO hay ninguna regla de roles. El backend solo sabe qué permiso necesita
 * cada servicio ('registrar', 'editar', 'borrar'); quién lo tiene lo decide
 * `logico/rbac.pl`. Si en este archivo apareciera un `if (rol === 'admin')`, el
 * RBAC ya no estaría en Prolog.
 */

/** Permisos que piden los servicios del backend. Deben existir como `directo/2` en rbac.pl. */
export type Permiso = 'registrar' | 'editar' | 'borrar';

/**
 * Lo que contestó Prolog, como código HTTP:
 *   200 permitido · 401 no identificado · 403 prohibido · 503 Prolog no contestó.
 */
export type CodigoRbac = 200 | 401 | 403 | 503;

export interface RbacCliente {
  preguntar(usuario: string, permiso: Permiso): Promise<CodigoRbac>;
}

const CODIGOS_DE_PROLOG: readonly CodigoRbac[] = [200, 401, 403];

/**
 * Cliente real: `GET {urlBase}/rbac/puede?usuario=…&permiso=…` y mira el código.
 * Falla cerrado: si Prolog no responde a tiempo o contesta algo inesperado, 503
 * y nadie pasa.
 */
export function createRbacCliente(urlBase: string, tiempoMaximoMs = 2000): RbacCliente {
  return {
    async preguntar(usuario, permiso) {
      const url = new URL('/rbac/puede', urlBase);
      url.searchParams.set('usuario', usuario);
      url.searchParams.set('permiso', permiso);
      let codigo: CodigoRbac;
      try {
        const respuesta = await fetch(url, { signal: AbortSignal.timeout(tiempoMaximoMs) });
        codigo = CODIGOS_DE_PROLOG.find((valor) => valor === respuesta.status) ?? 503;
      } catch {
        codigo = 503; // sin Prolog, nadie pasa
      }
      // Lo que se le preguntó a Prolog y lo que contestó (docker compose logs -f backend).
      if (process.env.NODE_ENV !== 'test') {
        console.info(`[rbac] GET ${url.pathname}${url.search} → ${codigo}`);
      }
      return codigo;
    },
  };
}
