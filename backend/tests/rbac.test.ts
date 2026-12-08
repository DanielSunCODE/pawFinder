import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp, type AppDeps } from '../src/app.js';
import { createRbacCliente, type CodigoRbac, type Permiso } from '../src/rbac/rbacCliente.js';
import type { PerritoRegistro, PerritosRepository } from '../src/repositories/perritosRepository.js';
import { testConfig } from './helpers/testConfig.js';

// Lo que contestaría logico/rbac.pl con sus usuarios de ejemplo. Es un DOBLE de prueba:
// el backend real no tiene esta tabla, le pregunta a Prolog.
const CONTESTA_PROLOG: Record<string, Partial<Record<Permiso, CodigoRbac>>> = {
  pedro: { registrar: 403, editar: 403, borrar: 403 }, // visitante
  luis: { registrar: 200, editar: 403, borrar: 403 }, // usuario
  ana: { registrar: 200, editar: 200, borrar: 403 }, // moderador
  dora: { registrar: 200, editar: 200, borrar: 200 }, // admin
};

function prologDeMentira(): AppDeps['rbac'] & { preguntar: ReturnType<typeof vi.fn> } {
  return {
    preguntar: vi.fn(async (usuario: string, permiso: Permiso) => CONTESTA_PROLOG[usuario]?.[permiso] ?? 401),
  };
}

const perrito = { id: 1, nombre: 'Luna', rutaImagen: 'luna.png', colores: [] } as unknown as PerritoRegistro;

function repo(): PerritosRepository {
  return {
    listar: async () => [perrito],
    obtener: async () => perrito,
    buscarPorIdempotencia: async () => null,
    corregirNombre: vi.fn(async (_id: number, nombre: string) => ({ ...perrito, nombre })),
    borrar: vi.fn(async () => ({ rutaImagen: 'luna.png' })),
  } as unknown as PerritosRepository;
}

const almacen: AppDeps['storage'] = {
  guardar: async () => ({ ruta: 'x.png' }),
  leer: async () => Buffer.alloc(0),
  borrar: vi.fn(async () => undefined),
};

function app(rbac = prologDeMentira(), repository = repo()) {
  return createApp(testConfig, { rbac, repository, storage: almacen });
}

/** Hace la petición con el encabezado X-Usuario (o sin él, si usuario es null). */
function pedir(servicio: 'registrar' | 'editar' | 'borrar', usuario: string | null, aplicacion = app()) {
  const peticion =
    servicio === 'registrar'
      ? request(aplicacion).post('/api/perritos').set('Idempotency-Key', 'clave-de-prueba-1')
      : servicio === 'editar'
        ? request(aplicacion).patch('/api/perritos/1').send({ nombre: 'Canela' })
        : request(aplicacion).delete('/api/perritos/1');
  return usuario === null ? peticion : peticion.set('X-Usuario', usuario);
}

describe('servicios integrados al RBAC: todos contra todos', () => {
  // Para registrar sólo se comprueba que el RBAC deje pasar (después falla por falta de foto: 400).
  const PASA = { registrar: 400, editar: 200, borrar: 200 } as const;
  const casos: [string | null, Record<'registrar' | 'editar' | 'borrar', number>][] = [
    [null, { registrar: 401, editar: 401, borrar: 401 }],
    ['juan', { registrar: 401, editar: 401, borrar: 401 }],
    ['pedro', { registrar: 403, editar: 403, borrar: 403 }],
    ['luis', { registrar: PASA.registrar, editar: 403, borrar: 403 }],
    ['ana', { registrar: PASA.registrar, editar: PASA.editar, borrar: 403 }],
    ['dora', { registrar: PASA.registrar, editar: PASA.editar, borrar: PASA.borrar }],
  ];

  for (const [usuario, esperado] of casos) {
    for (const servicio of ['registrar', 'editar', 'borrar'] as const) {
      it(`${usuario ?? 'sin X-Usuario'} → ${servicio}: ${esperado[servicio]}`, async () => {
        const respuesta = await pedir(servicio, usuario);
        expect(respuesta.status).toBe(esperado[servicio]);
      });
    }
  }

  it('le pasa a Prolog el usuario del encabezado y el permiso del servicio', async () => {
    const rbac = prologDeMentira();
    await pedir('borrar', '  ana  ', app(rbac));
    expect(rbac.preguntar).toHaveBeenCalledWith('ana', 'borrar');
  });

  it('si Prolog dice que no, el servicio no trabaja', async () => {
    const repository = repo();
    const respuesta = await pedir('borrar', 'luis', app(prologDeMentira(), repository));
    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.message).toBe('No tienes permiso para borrar.');
    expect(repository.borrar).not.toHaveBeenCalled();
  });

  it('borrar también borra la foto', async () => {
    const respuesta = await pedir('borrar', 'dora');
    expect(respuesta.body).toEqual({ data: { id: 1 } });
    expect(almacen.borrar).toHaveBeenCalledWith('luna.png');
  });

  it('editar valida el nombre con Zod después de pasar el RBAC', async () => {
    const respuesta = await request(app()).patch('/api/perritos/1').set('X-Usuario', 'ana').send({ nombre: '' });
    expect(respuesta.status).toBe(400);
  });

  it('sin Prolog nadie pasa (503), pero ver perritos sigue funcionando', async () => {
    const sinProlog = app({ preguntar: async () => 503 });
    expect((await pedir('borrar', 'dora', sinProlog)).status).toBe(503);
    expect((await request(sinProlog).get('/api/perritos')).status).toBe(200);
  });
});

describe('createRbacCliente: la pregunta HTTP a Prolog', () => {
  let servidor: Server;
  let url: string;
  const recibidas: string[] = [];

  beforeAll(async () => {
    // Un Prolog de mentira que contesta como web.pl.
    servidor = createServer((peticion, respuesta) => {
      recibidas.push(peticion.url ?? '');
      const parametros = new URL(peticion.url ?? '', 'http://x').searchParams;
      const usuario = parametros.get('usuario') ?? '';
      const permiso = parametros.get('permiso') as Permiso;
      const codigo = usuario === 'roto' ? 500 : (CONTESTA_PROLOG[usuario]?.[permiso] ?? 401);
      respuesta.writeHead(codigo, { 'Content-Type': 'application/json' }).end('{}');
    });
    await new Promise<void>((listo) => servidor.listen(0, '127.0.0.1', listo));
    url = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  });

  afterAll(() => new Promise<void>((listo) => servidor.close(() => listo())));

  it('pregunta GET /rbac/puede con usuario y permiso, y devuelve el código', async () => {
    const cliente = createRbacCliente(url);
    expect(await cliente.preguntar('dora', 'borrar')).toBe(200);
    expect(await cliente.preguntar('ana', 'borrar')).toBe(403);
    expect(await cliente.preguntar('juan', 'borrar')).toBe(401);
    expect(recibidas).toContain('/rbac/puede?usuario=dora&permiso=borrar');
  });

  it('el nombre viaja codificado: no puede inyectar otro parámetro', async () => {
    const cliente = createRbacCliente(url);
    expect(await cliente.preguntar('luis&permiso=registrar', 'borrar')).toBe(401);
  });

  it('falla cerrado: si Prolog contesta algo raro o no contesta, 503', async () => {
    expect(await createRbacCliente(url).preguntar('roto', 'borrar')).toBe(503);
    expect(await createRbacCliente('http://127.0.0.1:1', 500).preguntar('dora', 'borrar')).toBe(503);
  });
});
