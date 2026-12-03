# Archivo histórico de mejoras — Chevymania

## Versión 0.2.0
- Pantallas de inicio de sesión y registro público de invitados con validación de cliente, indicadores de carga y mensajes claros de éxito o error.
- Sesión persistente y segura en la SPA: rutas protegidas, redirección al destino solicitado, cierre de sesión y expiración controlada ante respuestas `401`.
- Navegación e inicio principal filtrados por los permisos devueltos por la API para evitar mostrar opciones no autorizadas.

## Versión 0.1.3
- Compilación web actualizada a Vite 7, plugin Vue 6 y vue-tsc 3 para compatibilidad con Node.js 24.
- Hash de contraseñas actualizado a Argon2id con parámetros de memoria, tiempo y paralelismo explícitos.
- Compatibilidad transitoria con bcrypt: los usuarios existentes conservan acceso y su hash se migra automáticamente al autenticarse correctamente.

## Versión 0.1.2
- Edición de fichas de vehículo con validación completa, confirmación de interfaz y auditoría `UPDATE`.
- Instantánea del vehículo en órdenes entregadas o canceladas para preservar su información histórica.
- Confirmación reutilizable antes de guardar formularios de edición de vehículo y orden.

## Versión 0.1.1
- Registro de vehículos con cliente asociado obligatorio.
- VIN y color obligatorios en la interfaz, API y esquema de datos.
- Validación de cliente existente antes de crear el vehículo.
- Visualización de VIN y color en el listado de vehículos.
- Datos semilla actualizados con VIN para el vehículo de demostración.

## Base existente
- Login y autenticación JWT.
- Clientes, vehículos y órdenes de reparación.
- Auditoría básica.
- Roles OWNER, ADMIN y RECEPTIONIST, administración de usuarios y estados de usuario.
- Rediseño visual con navegación lateral por rol.

## Mejoras actuales
- Registro público como INVITADO (GUEST), siempre activo con estado numérico `1`.
- Creación dinámica de roles por ADMIN, con validación insensible a mayúsculas/minúsculas.
- Administración de roles con estados `1` activo, `2` cancelado y `3` suspendido.
- Soft Delete de roles mediante `softDeleted` al cancelar un rol.
- Alta de talleres mecánicos para ADMIN y RECEPTIONIST.
- Validación de RFC, unicidad de taller y fotografía de máximo 15 MB.
- Autocompletado de ubicación por código postal y búsqueda inversa con ubicaciones disponibles.
