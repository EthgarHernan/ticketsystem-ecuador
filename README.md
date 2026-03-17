# TicketSystem

Base inicial del sistema completa para trabajar Docker-first en desarrollo local y en VPS.

## Desarrollo local

1. Crea `.env` a partir de `.env.example`.
2. Ejecuta `start-dev.bat` en Windows o `./start-dev.sh` en Bash.
3. Tambien puedes usar `make dev`.

Servicios expuestos en desarrollo:
- Frontend: `http://localhost:3000`
- Backend: `http://localhost:3001`
- PostgreSQL: `localhost:5432`

## Produccion VPS

1. Crea `.env` en el servidor con tu dominio y secretos reales.
2. Asegurate de tener certificados en `/etc/letsencrypt/live/<tu-dominio>`.
3. Ejecuta `./deploy.sh`.

Servicios expuestos en produccion:
- Nginx reverse proxy: `80` y `443`
- Backend, frontend y PostgreSQL quedan solo dentro de la red Docker.

## Comandos utiles

- `make dev`: levanta todo en modo desarrollo.
- `make build`: construye imagenes de produccion.
- `make deploy`: despliega en produccion.
- `make logs`: muestra logs de desarrollo.
- `make db`: abre `psql` en el contenedor PostgreSQL de desarrollo.
- `make seed`: ejecuta el seed inicial en desarrollo.
- `make stop`: detiene dev y prod.
