# Arquitectura

## Vista general

```mermaid
flowchart LR
  U["Usuario / celular"] -->|HTTPS| F["Frontend<br/>React + Vite + TS<br/>(Vercel)"]
  F -->|"/api (HTTPS)"| B["Backend<br/>Node + Express + TS<br/>(Render)"]
  B -->|"SQL + TLS"| DB[("MySQL<br/>local / Aiven")]
  B -->|"guarda y lee binario"| S[("Storage<br/>RUTA_IMAGENES local o S3")]
  F -.->|"mosaicos (sin llave)"| M[("OpenStreetMap")]
```

- El **frontend** es una SPA que consume el API. En desarrollo, Vite hace de proxy
  de `/api` hacia el backend (evita CORS y mezclar http/https).
- El **backend** valida todo, resuelve las consultas en SQL y sirve las fotos a
  través de un endpoint; nunca expone la carpeta de imágenes ni el bucket.
- La **base de datos** no se expone a internet.
- El **storage** es una abstracción con dos drivers intercambiables.

## Stack y versiones

| Capa | Tecnología | Versión |
|---|---|---|
| Runtime | Node.js | 22 LTS o superior (desarrollado con 24.14.1) |
| Gestor | npm (workspaces) | 10+ (11.11.0) |
| Frontend | React + Vite + TypeScript | React 19.3.0, Vite 8.3.0, TS 6.0.3 |
| Ruteo | react-router | 8.4.0 |
| Mapas | Leaflet + react-leaflet + OpenStreetMap | 1.9.4 / 5.0.0 |
| Estilos | Tailwind CSS (`@tailwindcss/vite`) | 4.3.3 |
| Iconos/Fuente | lucide-react / Nunito | 1.47.0 / 5.3.0 |
| Backend | Express + TypeScript | 4.22.3 / 5.9.3 |
| Datos | mysql2 (SQL crudo) | 3.24.4 |
| Validación | Zod | 3.25.76 |
| Imágenes | file-type (magic bytes) | 22.1.1 |
| Storage | @aws-sdk/client-s3 | 3.1141.0 |
| Documentación API | @asteasolutions/zod-to-openapi + swagger-ui-express | 7.3.4 / 5.0.1 |
| Pruebas | Vitest + Supertest | 2.1.9 / 7.3.0 |
| BD | MySQL | 8.0.46 (local) / Aiven |

## Estructura de carpetas

```
frontend/                      App web
  src/
    api/                       Cliente HTTP, tipos y errores
    pages/                     Mapa, lista, detalle, registro
    components/                Layout y estados
    config.ts                  Lectura de variables VITE_
backend/
  src/
    app.ts                     Construye Express (inyecta pool, storage y repositorio)
    index.ts                   Arranque (carga .env y valida config)
    config/env.ts              Esquemas Zod (loadEnv / loadDbEnv)
    db/pool.ts                 Pool mysql2 + TLS Aiven
    storage/                   StorageDriver: local, s3, validación y compresión de imagen
    schemas/perrito.ts         Esquemas Zod del dominio
    repositories/              SQL declarativo (JOIN, agregación, idempotencia)
    mappers/                   Transformaciones funcionales (row → API)
    routes/                    health, perritos
    middleware/                Errores uniformes y validación
    docs/                      Esquemas y documento OpenAPI generados
funcional/                     Servicio Elixir del P2 (Plug + Bandit)
  lib/perritos/                Núcleos puros (duplicados, zonas) y cáscaras /f/...
  test/                        ExUnit + doctests
database/
  migrations/                  Esquema versionado (001..006)
  seeds/                       Catálogos y perritos de prueba
  scripts/                     migrate, seed, reset-local, backup, restore
docs/                          Esta guía, esquema de BD y despliegue
openspec/                      Specs y cambios
```

## Flujo de una petición

1. El navegador pide `GET /api/perritos/{id}/foto`.
2. Express entra por `backend/src/routes/perritos.ts`.
3. Se valida el parámetro y el repositorio (`backend/src/repositories/perritosRepository.ts`)
   consulta la ruta de la imagen con SQL.
4. El `StorageDriver` activo lee el binario (disco local o S3).
5. Se responde la imagen con su `Content-Type`; los errores pasan por el
   manejador central (`backend/src/middleware/errorHandler.ts`) con el contrato
   uniforme `{ error: { message } }`.

## Mapeo de paradigmas (dónde está cada uno)

| Paradigma | Dónde vive | Ejemplo |
|---|---|---|
| **Declarativo** | `database/migrations/`, `database/seeds/`, SQL del API, JSX/CSS | JOIN de perrito + raza + colores y `GROUP BY` en `backend/src/repositories/perritosRepository.ts` |
| **Imperativo** | Arranque y orquestación | `backend/src/app.ts`, `backend/src/index.ts`; manejadores de eventos del frontend |
| **Orientado a objetos** | Abstracción y servicios | `StorageDriver` y drivers en `backend/src/storage/`; `class HttpError` en `backend/src/middleware/errorHandler.ts`; `class ErrorApi` en `frontend/src/api/errores.ts`; componentes React |
| **Funcional** | Transformaciones sin mutación ni ciclos | `aPerritoApi` en `backend/src/mappers/perritoMapper.ts` (`find`/`filter`/`map`) y `agrupar` con `reduce` en `backend/src/repositories/perritosRepository.ts`; `aQueryString` en `frontend/src/api/http.ts` |

### SQL declarativo (JOIN y agregación)

- **JOIN:** `SELECT_PERRITO` en `backend/src/repositories/perritosRepository.ts`
  une `perros` con `razas` y con `perro_colores`/`colores` en una sola consulta,
  tanto para el listado como para el detalle.
- **Agregación:** `GET /api/estadisticas` usa `GROUP BY` para contar perritos por
  color (`estadisticasPorColor`).
- El filtrado (`busqueda`, `colorId`, `razaId`) y el orden se resuelven en SQL;
  el backend no trae todo para filtrarlo en JavaScript.

### Idempotencia

- Clave UUID generada al abrir el formulario → header `Idempotency-Key`.
- Tabla `idempotencia` (PK `idempotency_key` → `id_perro`).
- El doble envío devuelve el mismo id y el mismo resultado (no "duplicado").

## Decisiones y por qué

- **SQL crudo (mysql2) sobre ORM:** la rúbrica exige que el estilo declarativo
  (JOIN, agregación) sea visible; un ORM lo esconde.
- **OpenAPI generado desde Zod:** una sola fuente de verdad para validar y
  documentar; evita que Swagger se desincronice.
- **Abstracción de storage:** permite la instalación en vivo con disco local y el
  punto extra con S3, sin cambiar el código de los endpoints.
- **Leaflet + OpenStreetMap:** sin llave de API, un riesgo menos y nada que
  filtrar del repositorio.
- **Compresión de imágenes:** al registrar, la foto validada se reescala (lado
  mayor `IMAGE_MAX_DIMENSION`) y se reencodea con `sharp` (`IMAGE_OUTPUT_FORMAT`,
  `IMAGE_QUALITY`) antes de guardarse; se descartan los metadatos EXIF, incluido
  el GPS. Si una imagen no se puede procesar, se guarda la original ya validada.

## Servicio funcional (Proyecto 2)

Servicio Elixir independiente (`funcional/`), consumido por el mismo frontend
con rutas relativas `/f/...`. No toca la base de datos: le pide los perritos al
backend del P1 (`GET /api/perritos`, con Req) y calcula.

Cada funcionalidad se divide en dos:

- **Núcleo** (`Perritos.Duplicados`, `Perritos.Zonas`): solo funciones puras.
  Sin base de datos, sin peticiones, sin reloj, sin estado mutable.
- **Cáscara** (`*_web.ex`): lee la petición, trae los datos (`Perritos.Datos`),
  llama al núcleo y responde JSON. Convierte tuplas a mapas porque JSON no las
  soporta; no calcula nada.

```mermaid
flowchart LR
  F["Frontend"] -->|"POST /f/duplicados"| N["Proxy nginx / Vite"]
  N --> W["Cáscara DuplicadosWeb"]
  W -->|"GET /api/perritos (Req)"| B["Backend P1"]
  W -->|"buscar/3"| C["Núcleo Duplicados (puro)"]
```

**Posibles duplicados** (`funcional/lib/perritos/duplicados.ex`):
`similitud = 0.4·Jaccard(colores) + 0.2·raza + 0.4·cercanía`, umbral `0.8`.
Raza: `1` igual, `0` distinta, `0.5` si alguna es "Sin raza definida / Criollo".
Cercanía: `1 − haversine/500 m`. Las parejas se generan con recursión escrita a
mano (`emparejar/2`, `parejas/1`); `ponderar/1` regresa la función de
similitud y `buscar/3` acepta otra con `:con`.

**Estadísticas** (`funcional/lib/perritos/estadisticas.ex`): `clasificador/2` regresa la
función que dice bajo qué claves se cuenta un perrito; `contar/2` la recibe y cuenta con
`Enum.group_by` + `Enum.reduce` (sin contadores mutables) sobre una lista o un `Stream`;
`mas_comunes/2` toma los n primeros con recursión escrita a mano. El día se calcula en hora de
Saltillo con un desfase fijo (UTC−6) que llega como argumento, sin leer el reloj ni la zona del
sistema.

## RBAC en Prolog (Proyecto 3)

Servicio SWI-Prolog independiente (`logico/`), contenedor `logico`, puerto 8000. Decide
**quién puede qué**; la app solo dice **qué permiso** necesita cada tarea.

- **Núcleo** (`logico/rbac.pl`): hechos `hereda/2` (niveles: `admin > moderador > usuario >
  visitante`), `directo/2` (permiso asignado a cada rol), `usuario/1` y `rol/2` (usuarios de
  ejemplo), y las reglas del Ejercicio 12: `tiene/2` (recursiva: lo directo o lo del rol de
  abajo), `puede/2` y `decision/3` (`permitido`, `prohibido` o `no_identificado`). No usa la
  red ni archivos.
- **Cáscara** (`logico/web.pl`): traduce HTTP a consultas. `/rbac/puede` contesta 200, 403
  o 401 según `decision/3`; `/rbac/usuarios` y `/rbac/permisos` sirven a la página.

**Integración escogida: la 2** (un servicio web del backend le pregunta a Prolog).

```mermaid
sequenceDiagram
  participant P as Página (Entrar como…)
  participant N as Proxy nginx
  participant B as Backend Express
  participant L as logico (Prolog)
  P->>N: GET /rbac/usuarios
  N->>L: GET /rbac/usuarios
  L-->>P: [{usuario, rol}, …]
  P->>N: GET /rbac/permisos?usuario=ana
  N->>L: GET /rbac/permisos?usuario=ana
  L-->>P: {permisos: [editar, registrar, ver]} (la página apaga Borrar)
  P->>N: DELETE /api/perritos/7  (X-Usuario: ana)
  N->>B: DELETE /api/perritos/7
  B->>L: GET /rbac/puede?usuario=ana&permiso=borrar
  L-->>B: 403 {"decision":"prohibido"}
  B-->>P: 403 {"error":{"message":"No tienes permiso para borrar."}}
```

| Servicio | Permiso que pide |
|---|---|
| `POST /api/perritos` | `registrar` |
| `PATCH /api/perritos/{id}` | `editar` |
| `DELETE /api/perritos/{id}` | `borrar` |
| Lecturas (`GET`) | ninguno (sin integrar) |

Decisiones:

- **Falla cerrado.** Si Prolog no responde en 2 s o contesta algo distinto de 200/401/403,
  el backend responde 503 y no hace el trabajo (`backend/src/rbac/rbacCliente.ts`).
- **Se pregunta antes de trabajar.** En el registro, el permiso se revisa antes de leer la
  foto; si no pasa, no se procesa ni se guarda nada.
- **La página apaga, el backend bloquea.** La página pide `GET /rbac/permisos?usuario=…`
  al cambiar de usuario y apaga pestañas y botones sin el permiso; `RequierePermiso`
  (`frontend/src/components/Permisos.tsx`) bloquea la ruta aunque se escriba la URL. La
  página solo nombra el permiso de cada cosa (`ver`, `registrar`, `editar`, `borrar`);
  nunca un rol. Como apagar un botón no impide llamar al servicio directo, el backend
  vuelve a preguntar `/rbac/puede` antes de trabajar.
- **Las lecturas del backend no se integran.** Las rutas `ver` se bloquean en la página,
  pero `GET /api/...` sigue abierto: el servicio Elixir y las `<img>` de las fotos lo piden
  sin `X-Usuario`.
- **`X-Usuario` identifica, no autentica.** Cualquiera puede decir que es `dora`; para
  este proyecto basta porque lo que se prueba es el RBAC. Una app real pondría una
  contraseña o un token delante.
- **Corregir = el nombre.** El moderador corrige el nombre del registro; es el dato que
  más se equivoca y basta para que se vea la diferencia entre `usuario` y `moderador`.
