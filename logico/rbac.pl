:- encoding(utf8).
% rbac.pl — NÚCLEO: quién puede hacer qué en PawFinder.
% Es el RBAC del Ejercicio 12 con los datos de esta app.
% Solo hechos y reglas: no usa la red, no lee archivos y no modifica nada.
%
% Pruébalo en la terminal (sin la app):
%   swipl rbac.pl
%   ?- puede(luis, borrar).          false: luis es "usuario" y borrar es de admin
%   ?- puede(ana, P).                todo lo que puede ana, contando lo heredado
%   ?- decision(juan, ver, D).       D = no_identificado

% ---- los niveles: hereda(R, S) dice que el rol R está justo arriba del rol S ----
%   admin > moderador > usuario > visitante
hereda(usuario, visitante).
hereda(moderador, usuario).
hereda(admin, moderador).

% ---- el permiso que se le asignó directamente a cada rol ----
% Estos nombres son los que piden los servicios del backend:
%   registrar → POST   /api/perritos       (registrar un perrito)
%   editar    → PATCH  /api/perritos/{id}  (corregir el nombre)
%   borrar    → DELETE /api/perritos/{id}  (borrar el registro)
%   ver       → lo tiene todo el mundo; ver perritos no se bloquea
directo(visitante, ver).
directo(usuario, registrar).
directo(moderador, editar).
directo(admin, borrar).

% ---- los usuarios de ejemplo: uno con cada rol ----
usuario(pedro).
usuario(luis).
usuario(ana).
usuario(dora).

rol(pedro, visitante).
rol(luis, usuario).
rol(ana, moderador).
rol(dora, admin).

% ---- las reglas del Ejercicio 12 ----
% E1: un rol tiene un permiso si se le dio directo, o si lo tiene el rol de abajo.
tiene(R, P) :- directo(R, P).
tiene(R, P) :- hereda(R, S), tiene(S, P).

% E2: un usuario puede algo si alguno de sus roles lo tiene.
puede(U, P) :- rol(U, R), tiene(R, P).

% ---- la decisión: lo que se le contesta a quien pregunta ----
% decision(+Usuario, +Permiso, -Decision) is det.
% Decision es permitido, prohibido o no_identificado.
decision(Usuario, Permiso, Decision) :-
    (   puede(Usuario, Permiso) -> Decision = permitido
    ;   usuario(Usuario)        -> Decision = prohibido
    ;   Decision = no_identificado
    ).
