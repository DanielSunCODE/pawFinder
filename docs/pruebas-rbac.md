# Pruebas del RBAC en Prolog (Proyecto 3)

Pruebas de `logico/rbac.pl` y de la integración 2 (el backend le pregunta a Prolog antes de
registrar, corregir o borrar). Todas las salidas de este documento son reales: se obtuvieron
con **SWI-Prolog 9.0.4** (la misma versión del enunciado), Node 22 y MariaDB 10.11, con el
código de `main` del 8 de diciembre de 2026.

Contenido:

1. [Cómo repetir las pruebas](#1-cómo-repetir-las-pruebas)
2. [Consultas en `swipl`](#2-consultas-en-swipl)
3. [¿Por qué Luis no puede borrar? (traza)](#3-por-qué-luis-no-puede-borrar-traza)
4. [El servicio HTTP de Prolog](#4-el-servicio-http-de-prolog)
5. [El backend con el RBAC: todos contra todos](#5-el-backend-con-el-rbac-todos-contra-todos)
6. [Flujo real: registrar, corregir y borrar](#6-flujo-real-registrar-corregir-y-borrar)
7. [Sin Prolog nadie pasa](#7-sin-prolog-nadie-pasa)
8. [Qué pasa si cambio o borro una línea de `rbac.pl`](#8-qué-pasa-si-cambio-o-borro-una-línea-de-rbacpl)
9. [Pruebas automáticas](#9-pruebas-automáticas)
10. [Respuestas cortas a las preguntas de la demostración](#10-respuestas-cortas-a-las-preguntas-de-la-demostración)

---

## 1. Cómo repetir las pruebas

Con la app levantada (`docker compose up --build`):

```bash
# Consola de Prolog dentro del contenedor, con rbac.pl cargado
docker compose exec logico swipl rbac.pl

# Lo que el backend le pregunta a Prolog en cada petición
docker compose logs -f backend | grep rbac
```

Sin Docker basta con `swipl logico/rbac.pl` para las consultas, y con `swipl logico/servidor.pl`
para el servicio HTTP en el puerto 8000.

En Docker el proxy publica todo en `http://localhost:8080`: `/api/...` va al backend y
`/rbac/...` va a Prolog. Los `curl` de las secciones 4 a 7 se hicieron directo contra Prolog
(`localhost:8000`) y el backend (`localhost:3000`); con Docker, cambia ambos por
`http://localhost:8080`.

---

## 2. Consultas en `swipl`

### Los datos: usuarios, niveles y permisos directos

```prolog
?- rol(U, R).
U = pedro, R = visitante ;
U = luis,  R = usuario ;
U = ana,   R = moderador ;
U = dora,  R = admin.

?- hereda(R, S).            % R está justo arriba de S
R = usuario,   S = visitante ;
R = moderador, S = usuario ;
R = admin,     S = moderador.

?- directo(R, P).           % el permiso que se le dio a cada rol, sin heredar
R = visitante, P = ver ;
R = usuario,   P = registrar ;
R = moderador, P = editar ;
R = admin,     P = borrar.
```

### Lo que puede cada usuario, contando lo heredado

| Consulta | Resultado |
|---|---|
| `?- puede(pedro, P).` | `ver` |
| `?- puede(luis, P).` | `registrar`, `ver` |
| `?- puede(ana, P).` | `editar`, `registrar`, `ver` |
| `?- puede(dora, P).` | `borrar`, `editar`, `registrar`, `ver` |
| `?- tiene(moderador, P).` | `editar`, `registrar`, `ver` |
| `?- tiene(usuario, P).` | `registrar`, `ver` |

### Al revés: quién puede hacer algo

| Consulta | Resultado |
|---|---|
| `?- puede(U, borrar).` | `dora` |
| `?- puede(U, editar).` | `ana`, `dora` |
| `?- puede(U, registrar).` | `luis`, `ana`, `dora` |

### La decisión que se le contesta a la app

| Consulta | Resultado | Por qué |
|---|---|---|
| `?- puede(luis, borrar).` | `false.` | `usuario` no tiene `borrar` ni lo hereda |
| `?- decision(ana, editar, D).` | `D = permitido.` | `moderador` tiene `editar` directo |
| `?- decision(ana, borrar, D).` | `D = prohibido.` | Ana existe, pero `borrar` es solo de `admin` |
| `?- decision(luis, borrar, D).` | `D = prohibido.` | igual |
| `?- decision(pedro, ver, D).` | `D = permitido.` | `visitante` tiene `ver` directo |
| `?- decision(juan, ver, D).` | `D = no_identificado.` | `juan` no es un usuario: no hay `usuario(juan)` |
| `?- puede(juan, P).` | `false.` | sin rol no hay ningún permiso |
| `?- decision(dora, volar, D).` | `D = prohibido.` | un permiso que no existe nadie lo tiene, ni el admin |

`decision/3` contesta una de tres cosas: `permitido` si `puede/2` se cumple, `prohibido` si el
usuario existe pero no tiene el permiso, y `no_identificado` si el usuario no existe.

---

## 3. ¿Por qué Luis no puede borrar? (traza)

Para verlo paso a paso en la consola de `swipl`:

```prolog
?- leash(-all), trace, puede(luis, borrar).
```

(`leash(-all)` hace que la traza se imprima completa sin pedir Enter en cada paso. Para
apagarla: `?- notrace, nodebug.`)

Salida real:

```
   Call: (10) puede(luis, borrar)
   Call: (11) rol(luis, _)
   Exit: (11) rol(luis, usuario)              ← Luis es "usuario"
   Call: (11) tiene(usuario, borrar)
   Call: (12) directo(usuario, borrar)
   Fail: (12) directo(usuario, borrar)        ← a "usuario" no se le dio borrar
   Call: (12) hereda(usuario, _)
   Exit: (12) hereda(usuario, visitante)      ← se busca en el rol de abajo
   Call: (12) tiene(visitante, borrar)
   Call: (13) directo(visitante, borrar)
   Fail: (13) directo(visitante, borrar)      ← "visitante" tampoco lo tiene
   Call: (13) hereda(visitante, _)
   Fail: (13) hereda(visitante, _)            ← y ya no hay nadie abajo
   Fail: (12) tiene(visitante, borrar)
   Fail: (11) tiene(usuario, borrar)
   Fail: (10) puede(luis, borrar)
```

(Se quitaron las líneas `Unify` y `Redo` para que se lea mejor; en la consola los números
entre paréntesis pueden salir uno más arriba.) La herencia solo va hacia
**abajo**: `usuario` recibe lo de `visitante`, nunca lo de `moderador` o `admin`. Por eso
`borrar`, que se le dio a `admin`, solo lo tiene Dora.

### ¿De dónde sale cada permiso de Ana (moderador)?

| Permiso | Regla que lo da | Camino |
|---|---|---|
| `editar` | `tiene(R,P) :- directo(R,P).` | `directo(moderador, editar)` |
| `registrar` | `tiene(R,P) :- hereda(R,S), tiene(S,P).` | `hereda(moderador, usuario)` → `directo(usuario, registrar)` |
| `ver` | la misma regla, dos veces | `hereda(moderador, usuario)` → `hereda(usuario, visitante)` → `directo(visitante, ver)` |

---

## 4. El servicio HTTP de Prolog

`logico/web.pl` traduce cada dirección a una consulta de `rbac.pl`.

| Se pide | Código | Contesta |
|---|---|---|
| `/rbac/usuarios` | 200 | `[{"rol":"visitante","usuario":"pedro"}, {"rol":"usuario","usuario":"luis"}, {"rol":"moderador","usuario":"ana"}, {"rol":"admin","usuario":"dora"}]` |
| `/rbac/permisos?usuario=pedro` | 200 | `{"permisos":["ver"],"usuario":"pedro"}` |
| `/rbac/permisos?usuario=luis` | 200 | `{"permisos":["registrar","ver"],"usuario":"luis"}` |
| `/rbac/permisos?usuario=ana` | 200 | `{"permisos":["editar","registrar","ver"],"usuario":"ana"}` |
| `/rbac/permisos?usuario=dora` | 200 | `{"permisos":["borrar","editar","registrar","ver"],"usuario":"dora"}` |
| `/rbac/permisos?usuario=juan` | 200 | `{"permisos":[],"usuario":"juan"}` |
| `/rbac/puede?usuario=ana&permiso=editar` | **200** | `{"decision":"permitido"}` |
| `/rbac/puede?usuario=ana&permiso=borrar` | **403** | `{"decision":"prohibido"}` |
| `/rbac/puede?usuario=luis&permiso=borrar` | **403** | `{"decision":"prohibido"}` |
| `/rbac/puede?usuario=dora&permiso=borrar` | **200** | `{"decision":"permitido"}` |
| `/rbac/puede?usuario=juan&permiso=ver` | **401** | `{"decision":"no_identificado"}` |
| `/rbac/puede?permiso=registrar` (sin usuario) | **401** | `{"decision":"no_identificado"}` |
| `/rbac/puede?usuario=ana` (sin permiso) | 400 | `{"code":400,"message":"Missing value for parameter \"permiso\"."}` |
| `/rbac/puede?usuario=x'),halt,f('&permiso=ver` | **401** | `{"decision":"no_identificado"}` |

El último es un intento de inyección: el nombre llega como un átomo (un dato), nunca como
código, así que `halt` no se ejecuta. Prolog contesta "no identificado" y sigue en pie
(la siguiente petición a `/rbac/usuarios` contestó 200).

---

## 5. El backend con el RBAC: todos contra todos

Cada celda es el código que recibió `curl` al llamar al backend con el encabezado
`X-Usuario`. Los servicios integrados preguntan a Prolog **antes** de hacer nada.

| Usuario | `GET /api/perritos` (sin integrar) | `POST /api/perritos` pide `registrar` | `PATCH /api/perritos/1` pide `editar` | `DELETE /api/perritos/999999` pide `borrar` |
|---|---|---|---|---|
| sin `X-Usuario` | 200 | **401** | **401** | **401** |
| pedro (visitante) | 200 | **403** | **403** | **403** |
| luis (usuario) | 200 | 400 ✔ | **403** | **403** |
| ana (moderador) | 200 | 400 ✔ | 200 ✔ | **403** |
| dora (admin) | 200 | 400 ✔ | 200 ✔ | 404 ✔ |
| juan (no existe) | 200 | **401** | **401** | **401** |

Cómo leerla:

- **401 / 403**: Prolog dijo que no (`no_identificado` / `prohibido`) y el backend no tocó nada.
- **✔ (400, 200, 404)**: Prolog dejó pasar y el servicio hizo su trabajo. En esta tabla el
  registro se mandó vacío a propósito (por eso **400**: faltan datos) y se intentó borrar un
  perrito que no existe (por eso **404**), para no modificar datos. El flujo real está en la
  sección 6.

Los mensajes que recibe la app:

```
pedro registra   → 403 {"error":{"message":"No tienes permiso para registrar."}}
luis corrige     → 403 {"error":{"message":"No tienes permiso para editar."}}
ana borra        → 403 {"error":{"message":"No tienes permiso para borrar."}}
sin X-Usuario    → 401 {"error":{"message":"Escoge un usuario en \"Entrar como…\" para hacer esto."}}
```

Lo que el backend le preguntó a Prolog (`docker compose logs -f backend`):

```
[rbac] GET /rbac/puede?usuario=pedro&permiso=registrar → 403
[rbac] GET /rbac/puede?usuario=ana&permiso=borrar → 403
[rbac] GET /rbac/puede?usuario=&permiso=borrar → 401
[rbac] GET /rbac/puede?usuario=luis&permiso=editar → 403
```

---

## 6. Flujo real: registrar, corregir y borrar

Un mismo perrito pasa por los cuatro roles, con datos de verdad:

| Paso | Quién | Petición | Código | Resultado |
|---|---|---|---|---|
| 1 | luis | `POST /api/perritos` con foto y datos | **201** | se creó el perrito 117 |
| 2 | luis | `PATCH /api/perritos/117` | **403** | "No tienes permiso para editar." |
| 3 | ana | `PATCH /api/perritos/117` `{"nombre":"Corregido por Ana"}` | **200** | nombre corregido |
| 4 | ana | `DELETE /api/perritos/117` | **403** | "No tienes permiso para borrar." |
| 5 | dora | `DELETE /api/perritos/117` | **200** | `{"data":{"id":117}}` |
| 6 | — | `GET /api/perritos/117` | 404 | ya no existe |

---

## 7. Sin Prolog nadie pasa

Con el servicio de Prolog apagado (`docker compose stop logico`), incluso Dora (admin):

| Petición | Código | Respuesta |
|---|---|---|
| `GET /api/perritos` | 200 | ver no está integrado: sigue funcionando |
| `POST /api/perritos` | **503** | "El servicio de permisos no responde. Por seguridad, nadie puede hacer esto ahora." |
| `DELETE /api/perritos/1` | **503** | la misma; el perrito 1 sigue en la base |

Al volver a encender Prolog (`docker compose start logico`), el mismo `DELETE` de Dora vuelve
a pasar el RBAC. A esto se le llama **fallar cerrado**: si no se puede preguntar, la respuesta
es "no".

---

## 8. Qué pasa si cambio o borro una línea de `rbac.pl`

Cada caso se probó sobre una copia de `rbac.pl`. Dentro de Docker, después de editar el
archivo hay que reconstruir el servicio: `docker compose up -d --build logico`.

### "Quiero que el usuario también pueda editar"

Se agrega una línea junto a los demás `directo/2`:

```prolog
directo(usuario, registrar).
directo(usuario, editar).        % nueva
directo(moderador, editar).
```

| Consulta o petición | Antes | Después |
|---|---|---|
| `?- puede(luis, P).` | `registrar`, `ver` | `registrar`, `editar`, `ver` |
| `?- decision(luis, editar, D).` | `prohibido` | `permitido` |
| `PATCH /api/perritos/1` como luis | **403** | **200** |
| `/rbac/permisos?usuario=luis` | `["registrar","ver"]` | `["editar","registrar","ver"]` |
| `?- puede(pedro, editar).` | `false` | `false` (la herencia no sube) |

No se tocó nada del backend ni del frontend: el botón de corregir se enciende solo para Luis
porque la página le pregunta a Prolog qué puede hacer. Al moderador ahora le llega `editar`
por dos caminos (directo y heredado); `/rbac/permisos` lo muestra una sola vez porque usa `sort/2`.
También vale *mover* el permiso (`directo(moderador, editar)` → `directo(usuario, editar)`):
el moderador lo sigue teniendo por herencia.

### Si borro una línea

| Línea borrada | Efecto (probado) |
|---|---|
| `hereda(moderador, usuario).` | Se corta la escalera: Ana solo puede `editar` y Dora solo `borrar` y `editar`. `decision(ana, registrar, D)` da `prohibido`. Luis no cambia. |
| `directo(visitante, ver).` | Nadie puede `ver`, ni Dora: `decision(pedro, ver, D)` da `prohibido`. La página muestra "Sin permiso" en el mapa, la lista y el detalle (están protegidos con `RequierePermiso permiso="ver"`), aunque `GET /api/perritos` sigue contestando 200 porque ese servicio no está integrado. |
| `rol(dora, admin).` | Dora existe pero no tiene rol: `puede(dora, P)` da `false` y `decision(dora, borrar, D)` da `prohibido` (403). |
| `usuario(dora).` (dejando su `rol`) | Dora **sigue pudiendo borrar**: `puede/2` solo mira `rol/2`. `usuario/1` solo se usa para distinguir `prohibido` de `no_identificado`: `decision(dora, volar, D)` pasa de `prohibido` a `no_identificado`. |
| `tiene(R, P) :- hereda(R, S), tiene(S, P).` | Se acaba la herencia: cada rol solo tiene su permiso directo. Dora solo puede `borrar`; `decision(dora, ver, D)` da `prohibido`. |

### Agregar un usuario

```prolog
usuario(eva).
rol(eva, moderador).
```

`?- puede(eva, P).` da `editar`, `registrar`, `ver`, y Eva aparece sola en "Entrar como…"
(la página llena el selector con `/rbac/usuarios`).

> Ponlas **junto a los otros** `usuario/1` y `rol/2`, no al final del archivo. Al final,
> SWI-Prolog avisa al cargar: `Clauses of usuario/1 are not together in the source-file`
> (lo mismo con `rol/2`). Funciona igual, pero en la demo parece un error.

---

## 9. Pruebas automáticas

```bash
cd backend && npx vitest run tests/rbac.test.ts
```

```
 ✓ tests/rbac.test.ts (26 tests)
 Test Files  1 passed (1)
      Tests  26 passed (26)
```

---

## 10. Respuestas cortas a las preguntas de la demostración

**¿Dónde están los roles, los permisos y los usuarios?**
En `logico/rbac.pl`: `hereda/2` (niveles), `directo/2` (permisos), `usuario/1` y `rol/2`
(usuarios de ejemplo), y las reglas `tiene/2`, `puede/2` y `decision/3`.

**¿Por qué Luis no puede borrar?** Sección 3: `?- leash(-all), trace, puede(luis, borrar).`

**¿Qué permisos tiene el moderador, contando los heredados?** `?- tiene(moderador, P).` →
`editar` (directo), `registrar` (de `usuario`) y `ver` (de `visitante`). Tabla de la sección 3.

**¿Qué le manda la app a Prolog cuando borro, y qué contesta Prolog?**
La página manda `DELETE /api/perritos/17` con `X-Usuario: ana`. El backend no sabe de roles:
solo sabe que borrar pide el permiso `borrar`, así que le pregunta a Prolog
`GET http://logico:8000/rbac/puede?usuario=ana&permiso=borrar`. Prolog resuelve
`decision(ana, borrar, D)`, obtiene `prohibido` y contesta **403** `{"decision":"prohibido"}`.
El backend devuelve ese 403 sin tocar la base. Con `dora`, Prolog contesta 200 y el backend
borra. Se ve en vivo con `docker compose logs -f backend`.

**¿Qué pasa si el usuario no existe?** `decision(juan, ver, D)` da `no_identificado`;
Prolog contesta **401** y el backend también. Lo mismo si no se manda `X-Usuario`.

**Quiero que el usuario también pueda editar.** Agregar `directo(usuario, editar).`,
`docker compose up -d --build logico` y repetir el `PATCH` como Luis: pasa de 403 a 200.
Sección 8.

**¿Qué pasaría si borro esta línea de `rbac.pl`?** Tabla de la sección 8.

**¿Hay algún `if rol == "admin"` en la app?** No. El backend solo dice qué permiso necesita
cada servicio (`backend/src/routes/perritos.ts`: `requierePermiso(deps.rbac, 'borrar')`), y
la página apaga botones y protege pantallas según lo que contesta `/rbac/permisos`
(`frontend/src/components/Permisos.tsx` y `AccionesPerrito.tsx`). Quién tiene cada permiso
solo lo sabe Prolog.
