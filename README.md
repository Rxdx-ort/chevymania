# Chevymania

Versión `0.3.0`. Sistema de gestión de taller con API REST en Express y TypeScript, MongoDB y un frontend Vue 3/Vuetify.

## Alcance funcional

- Autenticación con JWT, verificación en dos factores (2FA) por código OTP al correo, registro público como invitado y acceso granular por rol.
- Administración de clientes, vehículos y órdenes de reparación con datos completos de recepción, fotografías e historial de entrega interna.
- Diagnóstico técnico mediante checklist de inspección, evidencia fotográfica, cotizaciones versionadas (`v1`, `v2`, ...), generación de PDF formal y notificaciones por correo al cliente.
- Consulta de vehículos, órdenes, PDF y aprobación/rechazo de cotizaciones para usuarios con rol `CUSTOMER`.
- Auditoría de las operaciones relevantes.

## Requisitos

- Node.js 20 o superior y pnpm.
- Una base de datos MongoDB Atlas (o MongoDB local para desarrollo).

## Arranque

1. Copia `.env.example` como `.env` y define `MONGODB_URI` y `JWT_SECRET`.
2. Instala dependencias: `pnpm install`.
3. Crea datos de prueba: `pnpm seed`.
4. Ejecuta el sistema: `pnpm dev`.
5. Abre `http://localhost:5173`.

El usuario inicial se configura con `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD`. El seed agrega un cliente y su vehículo de ejemplo: `cliente@chevymania.local` / `ChangeMe123!`.

## Vehículos

Para registrar un vehículo se debe seleccionar un cliente existente y completar todos los campos: placa, VIN, marca, modelo, año y color. La API rechaza solicitudes incompletas, VIN con menos de 11 caracteres y años fuera del rango de 1886 al siguiente año calendario. Placa y VIN se almacenan en mayúsculas.

La interfaz muestra el VIN y el color como características del vehículo junto con el cliente asociado.

Las fichas de vehículos se pueden editar por usuarios con permiso `vehicles:update`. La operación valida nuevamente todos los datos, solicita confirmación en la interfaz y genera una auditoría con los valores anteriores y posteriores. Al cerrar una orden como entregada o cancelada, se conserva una instantánea del vehículo; editar la ficha no altera la información histórica de esas órdenes.

## Verificación

`pnpm build` compila ambos proyectos y `pnpm test` ejecuta las pruebas del backend. También pueden ejecutarse de forma aislada con `pnpm --filter api build` y `pnpm --filter api test`.

## Seguridad

Las rutas API requieren JWT salvo inicio de sesión y health check. Las consultas del portal de cliente se filtran por el cliente asociado al usuario autenticado. El alta de un vehículo valida la existencia del cliente para no crear asociaciones huérfanas. Las contraseñas nuevas se almacenan con Argon2id; los hashes bcrypt de instalaciones anteriores se migran automáticamente al primer inicio de sesión correcto.

## Documentación técnica

- [Contrato del frontend](src/spec/documentación/frontend/doc_frontend.md)
- [Contrato del backend](src/spec/documentación/backend/doc_backend.md)
- [Guía de orquestación](src/spec/orquestador/orquestador.md)
