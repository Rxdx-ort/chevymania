# Documentación del backend

Versión `0.3.0` · Express, TypeScript, Zod, Mongoose, Nodemailer y PDFKit.

## Arquitectura modular

- `src/app.ts`: configuración Express, CORS, Helmet, autenticación y manejo global de errores (`ZodError` -> `422`, `CastError` -> `400`, JSON inválido -> `400`, duplicado `11000` -> `409`).
- `src/routes/`: módulos separados para `auth` (incluye 2FA por correo), `users`, `customers`, `vehicles`, `orders` (recepción, fotos, entrega interna, checklist, cotizaciones versionadas, PDF y notificaciones), `roles`, `workshops` (incluye `/api/locations`) y `audit`.
- `src/services/`: `mailer.ts` (envío por API HTTPS de Resend con `RESEND_API_KEY`, SMTP con `nodemailer` o modo simulado en desarrollo/pruebas) y `pdf.ts` (generación formal con `pdfkit`).
- `src/schemas.ts`: esquemas Zod y constructores compartidos.

## Permisos y roles

Los permisos se resuelven desde `src/auth.ts` por rol (`OWNER`, `ADMIN`, `RECEPTIONIST`, `ADVISOR`, `TECHNICIAN`, `INVENTORY`, `CUSTOMER`, `GUEST`):
- `RECEPTIONIST`: alta y consulta de clientes/vehículos, apertura de órdenes (`orders:create`), edición de datos de ingreso y fotos de recepción (`orders:reception:update`), alta/consulta de talleres.
- `ADVISOR`: consulta de órdenes, edición de recepción, asignación de responsables y entrega interna a diagnóstico (`orders:assign`), registro de autorización (`orders:authorize:record`) y entrega final (`orders:deliver`).
- `TECHNICIAN`: consulta de órdenes, checklist técnico, evidencia y emisión de cotizaciones versionadas (`orders:diagnose`) y registro de autorización (`orders:authorize:record`).
- `OWNER` / `ADMIN`: acceso operativo completo; `OWNER` conserva además `users:*`.

## Autenticación 2FA por correo

- `POST /api/auth/login`: valida credenciales Argon2id/bcrypt. Con `TWO_FACTOR_ENABLED=true` (por defecto), crea un desafío `AuthChallenge` con código OTP de 6 dígitos con expiración de 10 minutos, lo envía al correo del usuario y retorna `{ requiresTwoFactor: true, challengeToken, emailMasked, expiresInSeconds }`. Únicamente la cuenta semilla `admin@chevymania.local` omite el 2FA y recibe el JWT directo.
- `POST /api/auth/verify-2fa`: valida `{ challengeToken, code }` (máximo 5 intentos) y retorna `{ token, user }`.
- `POST /api/auth/resend-2fa`: reenvía un nuevo OTP respetando 30 segundos de espera.

## Órdenes, checklist, cotizaciones versionadas y PDF

- `POST /api/orders`: exige vehículo con cliente asociado y ficha completa (`plate`, `vin`, `brand`, `model`, `year`, `color`), más datos de recepción (`serviceType`, `mileage`, `fuelLevel`, `vehicleCondition`, accesorios, notas y facturación opcional). Registra `receivedById` y notifica al cliente.
- `PATCH /api/orders/:id/reception`: edita motivo de ingreso y datos de recepción mientras la orden no esté cerrada.
- `POST /api/orders/:id/photos`, `GET /api/orders/:id/photos/:photoId`, `DELETE /api/orders/:id/photos/:photoId`: gestión de fotografías de recepción (`RECEPTION`) o evidencia técnica (`DIAGNOSIS`) hasta 5 MB por foto y 12 MB por orden.
- `POST /api/orders/:id/handover`: asigna técnico/asesor, registra `internalHandover` y transiciona de `RECEIVED` a `DIAGNOSIS`.
- `PUT /api/orders/:id/checklist`: guarda diagnóstico y puntos del checklist (`category`, `item`, `status`, `finding`, `recommendedService`, `quantity`, `laborCost`, `partsCost`).
- `POST /api/orders/:id/quotes`: emite una nueva versión de cotización (`v1`, `v2`, ...) derivada del checklist aplicando 16% de IVA (`subtotal`, `taxRate`, `taxAmount`, `total`), calcula variación de costos respecto a la versión previa, cambia estado a `PENDING_AUTHORIZATION` y envía correo con el PDF adjunto.
- `POST /api/orders/:id/quotes/:version/respond`: registra `APPROVED` o `REJECTED` (con motivo obligatorio en rechazo) desde `CUSTOMER` o personal con `orders:authorize:record`.
- `GET /api/orders/:id/pdf` y `POST /api/orders/:id/notify`: generación y envío formal en PDF.

## Talleres y ubicaciones

- `GET /api/locations`: consulta por `postalCode` o combinación `state`/`municipality`/`colony` (requiere `customers:read` o `workshops:read`).
- `GET /api/workshops`: lista talleres registrados sin exponer el binario `photo.data` (requiere `workshops:read`).
- `POST /api/workshops`: valida RFC, código postal de 5 dígitos, unicidad por nombre/RFC y fotografía base64 de imagen de máximo 15 MB (requiere `workshops:create`).

## Clientes y vehículos

### `POST /api/customers` y `PATCH /api/customers/:id`

Requiere `customers:create` / `customers:update`. Exige `name`, `phone`, `email` y `rfc` (formato RFC mexicano válido, normalizado a mayúsculas).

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
| `photo` | object | Obligatorio al crear: `{ data, mimeType }` en base64 de imagen de máximo 15 MB. |

Las cadenas se recortan antes de validarse. La placa y el VIN se normalizan a mayúsculas. Si el cliente no existe, la API responde `404`; si el cuerpo no cumple el contrato, responde `422`.

### `PATCH /api/vehicles/:id` y `GET /api/vehicles/:id/photo`

`PATCH /api/vehicles/:id` requiere autenticación y el permiso `vehicles:update`. Recibe el mismo contrato con `photo` opcional para conservar o reemplazar la fotografía. `GET /api/vehicles/:id/photo` entrega el binario de la fotografía a usuarios autorizados (`vehicles:read` o `CUSTOMER` propietario).

### Modelo `Vehicle`

El vehículo conserva una referencia obligatoria a `Customer` mediante `customerId`. Los campos VIN, color y fotografía se gestionan en el esquema y la persistencia sin exponer el binario `photo.data` en los listados.

## Seguridad y auditoría

Las rutas, salvo login y health check, requieren JWT. Cada creación de vehículo genera un evento de auditoría `CREATE` y cada actualización uno `UPDATE` con la entidad `Vehicle`.

### Contraseñas

Las contraseñas nuevas se procesan con Argon2id (`memoryCost` de 19 MiB, `timeCost` 2 y `parallelism` 1). Las cuentas heredadas con bcrypt se verifican sólo para permitir una transición controlada: tras un inicio de sesión correcto, la API reemplaza el hash por Argon2id. Ninguna contraseña se devuelve en las respuestas de la API ni se registra en la auditoría.

Las órdenes en estado `DELIVERED` o `CANCELLED` conservan una instantánea de placa, VIN, marca, modelo, año y color. Al cerrarse se guarda la instantánea; si existe una orden cerrada histórica sin ella, se completa con la ficha previa justo antes de la primera actualización posterior del vehículo. Las consultas de órdenes cerradas devuelven esa instantánea y no los datos actuales de la ficha.
