import type { RequestHandler } from 'express';
import type { CodigoRbac, Permiso, RbacCliente } from '../rbac/rbacCliente.js';
import { HttpError } from './errorHandler.js';

/** Encabezado con el usuario escogido en "Entrar como…". Identifica, no autentica. */
export const ENCABEZADO_USUARIO = 'X-Usuario';

const mensajes: Record<Exclude<CodigoRbac, 200>, (permiso: Permiso) => string> = {
  401: () => 'Escoge un usuario en "Entrar como…" para hacer esto.',
  403: (permiso) => `No tienes permiso para ${permiso}.`,
  503: () => 'El servicio de permisos no responde. Por seguridad, nadie puede hacer esto ahora.',
};

/**
 * Antes de trabajar, el servicio le pregunta a Prolog si el usuario del encabezado
 * `X-Usuario` tiene `permiso`. Solo 200 deja pasar; cualquier otro código se
 * devuelve tal cual (401, 403 o 503) con un mensaje entendible.
 */
export function requierePermiso(rbac: RbacCliente, permiso: Permiso): RequestHandler {
  return async (req, _res, next) => {
    const usuario = (req.header(ENCABEZADO_USUARIO) ?? '').trim();
    const codigo = await rbac.preguntar(usuario, permiso);
    if (codigo === 200) {
      next();
      return;
    }
    next(new HttpError(codigo, mensajes[codigo](permiso)));
  };
}
