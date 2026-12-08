:- encoding(utf8).
% servidor.pl — lo que corre el contenedor "logico".
%
% web.pl arranca el servidor HTTP en hilos aparte y regresa. Dentro de Docker no hay
% terminal interactiva, así que sin esto swipl terminaría en ese momento y se llevaría
% el servidor. main/0 solo se queda esperando para que el proceso siga vivo.
%
% Uso:  swipl servidor.pl
:- consult(web).
:- initialization(main, main).

main :-
    thread_get_message(_).   % nunca llega ningún mensaje: espera para siempre
