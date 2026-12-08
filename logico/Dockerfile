# Servicio "logico" (Proyecto 3): el RBAC en Prolog contestando por HTTP en el puerto 8000.
# Después de cambiar rbac.pl:  docker compose up --build logico
FROM swipl:stable
WORKDIR /app
COPY *.pl ./
EXPOSE 8000
CMD ["swipl", "servidor.pl"]
