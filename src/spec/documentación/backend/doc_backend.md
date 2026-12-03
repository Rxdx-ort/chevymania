# Documentación del backend

Versión `0.2.0` · Express, TypeScript, Zod y Mongoose.

## Arquitectura modular

- `src/app.ts`: configuración Express, CORS, Helmet, autenticación y manejo global de errores (`ZodError` -> `422`, `CastError` -> `400`, JSON inválido -> `400`, duplicado `11000` -> `409`).
- `src/routes/`: módulos separados para `auth`, `users`, `customers`, `vehicles`, `orders`, `roles`, `workshops` (incluye `/api/locations`) y `audit`.
- `src/schemas.ts`: esquemas Zod y constructores compartidos.

## Permisos y roles

Los permisos se resuelven desde `src/auth.ts` por rol (`OWNER`, `ADMIN`, `RECEPTIONIST`, `ADVISOR`, `TECHNICIAN`, `INVENTORY`, `CUSTOMER`, `GUEST`). `OWNER` posee acceso total, incluyendo `roles:*`, `workshops:*` y `users:*`.

## Talleres y ubicaciones

- `GET /api/locations`: consulta por `postalCode` o combinación `state`/`municipality`/`colony` (requiere `customers:read` o `workshops:read`).
- `GET /api/workshops`: lista talleres registrados sin exponer el binario `photo.data` (requiere `workshops:read`).
- `POST /api/workshops`: valida RFC, código postal de 5 dígitos, unicidad por nombre/RFC y fotografía base64 de imagen de máximo 15 MB (requiere `workshops:create`).

## Vehículos

### `POST /api/vehicles`

Requiere autenticación y el permiso `vehicles:create`.

| Campo | Tipo | Regla |
|---|---|---|
| `customerId` | string | ObjectId de un cliente existente. |
| `plate` | string | Obligatoria; 3 a 12 caracteres. |
| `vin` | string | Obligatorio; 11 a 30 caracteres. |
| `brand` | string | Obligatoria; 2 a 60 caracteres. |
| `model` | string | Obligatorio; 1 a 60 caracteres. |
| `year` | number | Entero de 1886 al siguiente año calendario. |
| `color` | string | Obligatorio; 2 a 50 caracteres. |

Las cadenas se recortan antes de validarse. La placa y el VIN se normalizan a mayúsculas. Si el cliente no existe, la API responde `404`; si el cuerpo no cumple el contrato, responde `422`.

### `PATCH /api/vehicles/:id`

Requiere autenticación y el permiso `vehicles:update`. Recibe y valida el mismo cuerpo completo que la creación; responde `404` si el vehículo o cliente no existen. La actualización normaliza placa y VIN, y registra una auditoría `UPDATE` con el antes y el después.

### Modelo `Vehicle`

El vehículo conserva una referencia obligatoria a `Customer` mediante `customerId`. Los campos VIN y color son obligatorios en el esquema, por lo que la persistencia no puede crear nuevos registros sin sus características mínimas.

## Seguridad y auditoría

Las rutas, salvo login y health check, requieren JWT. Cada creación de vehículo genera un evento de auditoría `CREATE` y cada actualización uno `UPDATE` con la entidad `Vehicle`.

### Contraseñas

Las contraseñas nuevas se procesan con Argon2id (`memoryCost` de 19 MiB, `timeCost` 2 y `parallelism` 1). Las cuentas heredadas con bcrypt se verifican sólo para permitir una transición controlada: tras un inicio de sesión correcto, la API reemplaza el hash por Argon2id. Ninguna contraseña se devuelve en las respuestas de la API ni se registra en la auditoría.

Las órdenes en estado `DELIVERED` o `CANCELLED` conservan una instantánea de placa, VIN, marca, modelo, año y color. Al cerrarse se guarda la instantánea; si existe una orden cerrada histórica sin ella, se completa con la ficha previa justo antes de la primera actualización posterior del vehículo. Las consultas de órdenes cerradas devuelven esa instantánea y no los datos actuales de la ficha.
