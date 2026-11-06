# Documentación del backend

Versión `0.1.2` · Express, TypeScript, Zod y Mongoose.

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

Las órdenes en estado `DELIVERED` o `CANCELLED` conservan una instantánea de placa, VIN, marca, modelo, año y color. Al cerrarse se guarda la instantánea; si existe una orden cerrada histórica sin ella, se completa con la ficha previa justo antes de la primera actualización posterior del vehículo. Las consultas de órdenes cerradas devuelven esa instantánea y no los datos actuales de la ficha.
