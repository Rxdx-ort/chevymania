# Documentación del frontend

Versión `0.2.0` · Vue 3, TypeScript y Vuetify.

## Identidad y sesión

La SPA expone `/login` y `/register`. El registro crea únicamente usuarios `GUEST` mediante `POST /auth/register`; tras completarse, la interfaz redirige al acceso y muestra una confirmación.

El inicio de sesión consume `POST /auth/login`, conserva el JWT y el usuario con sus permisos en almacenamiento local, y redirige a la ruta originalmente solicitada. Las rutas autenticadas verifican que existan tanto el token como el usuario válido. Una respuesta `401` fuera del login borra la sesión y redirige a `/login` informando que expiró.

La navegación (`App.vue`), las rutas (`router.ts`) y las acciones rápidas del inicio (`DashboardView.vue`) se construyen con los permisos que devuelve la API; por ello una cuenta `GUEST` no ve ni puede abrir funcionalidades internas sin autorización.

## Módulos adicionales

- **Apariencia y tema (`theme.ts`, `style.css`, `main.ts`)**: diseño oscuro por defecto (`chevymaniaDark`) con alternancia persistente a tema claro (`chevymaniaLight`), barra lateral fija en escritorio/colapsable en móvil, buscador global y accesos rápidos por permiso.
- **Inicio (`DashboardView.vue`, `orderMeta.ts`)**: tarjetas KPI, pipeline visual por etapas de servicio, cola de atención prioritaria y tabla de órdenes activas calculadas con datos reales según permisos (`GUEST` no consulta datos internos).
- **Clientes y vehículos (`CustomersView.vue`)**: alta y edición de clientes (`PATCH /customers/:id`) y vehículos con filtro unificado.
- **Usuarios (`UsersView.vue`)**: alta y activación/desactivación para usuarios con permiso `users:read`/`users:create`/`users:disable`.
- **Órdenes (`OrdersView.vue`)**: creación y actualización controladas por permisos (`orders:create`, `orders:update`), filtros por etapa y acceso de solo lectura para `CUSTOMER`.
- **Roles (`RolesView.vue`)**: catálogo de roles del sistema (`roles:read`).
- **Talleres (`WorkshopsView.vue`)**: registro con autocompletado por código postal, vista previa de imagen, lectura segura en base64 mediante `FileReader` y listado de talleres registrados (`workshops:read`).

## Módulo de clientes y vehículos

La vista `CustomersView.vue` concentra la consulta y el registro de clientes y vehículos para usuarios internos autorizados.

### Formulario de vehículo

El formulario requiere los siguientes valores antes de enviar la solicitud:

| Campo | Regla de interfaz |
|---|---|
| Cliente | Selección obligatoria de la lista cargada desde `/customers`. |
| Placa | Obligatoria. |
| VIN | Obligatorio. |
| Marca | Obligatoria. |
| Modelo | Obligatorio. |
| Año | Entero entre 1886 y el siguiente año calendario. |
| Color | Obligatorio. |

La validación en la interfaz mejora la retroalimentación al usuario, pero la API es la fuente de validación definitiva. Después de guardar, el formulario se restablece y se vuelve a cargar la lista.

La tabla incluye la acción **Editar**. Al guardar una ficha existente se abre una confirmación explícita antes de enviar el `PATCH /vehicles/:id`. La edición de órdenes utiliza el mismo diálogo de confirmación antes de guardar.

### Datos mostrados

La tabla de vehículos presenta placa, marca, modelo, año, VIN, color y el cliente asociado. Los datos se consumen desde `/vehicles`.

## Convenciones

- Usar Composition API con `script setup` y tipos explícitos.
- Mostrar errores devueltos por la API mediante `errorMessage`.
- No duplicar reglas de negocio que deban permanecer en el backend.
