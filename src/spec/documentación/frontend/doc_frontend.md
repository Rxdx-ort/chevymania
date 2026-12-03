# Documentación del frontend

Versión `0.3.0` · Vue 3, TypeScript y Vuetify.

## Identidad y sesión

La SPA expone `/login` y `/register`. El registro crea únicamente usuarios `GUEST` mediante `POST /auth/register`; tras completarse, la interfaz redirige al acceso y muestra una confirmación.

El inicio de sesión (`LoginView.vue`) consume `POST /auth/login`; cuando la API responde `requiresTwoFactor: true`, solicita el código OTP de 6 dígitos enviado al correo (`POST /auth/verify-2fa` y `POST /auth/resend-2fa`), conserva el JWT y el usuario con sus permisos en almacenamiento local, y redirige a la ruta originalmente solicitada. Las rutas autenticadas verifican que existan tanto el token como el usuario válido. Una respuesta `401` fuera de `/auth/login`, `/auth/verify-2fa` y `/auth/resend-2fa` borra la sesión y redirige a `/login` informando que expiró.

La navegación (`App.vue`), las rutas (`router.ts`) y las acciones rápidas del inicio (`DashboardView.vue`) se construyen con los permisos que devuelve la API; por ello una cuenta `GUEST` no ve ni puede abrir funcionalidades internas sin autorización.

## Módulos adicionales

- **Apariencia y tema (`theme.ts`, `style.css`, `main.ts`)**: diseño oscuro por defecto (`chevymaniaDark`) con alternancia persistente a tema claro (`chevymaniaLight`), barra lateral fija en escritorio/colapsable en móvil, buscador global y accesos rápidos por permiso.
- **Inicio (`DashboardView.vue`, `orderMeta.ts`)**: tarjetas KPI, pipeline visual por etapas de servicio, cola de atención prioritaria y tabla de órdenes activas calculadas con datos reales según permisos (`GUEST` no consulta datos internos).
- **Clientes y vehículos (`CustomersView.vue`)**: alta y edición de clientes (`PATCH /customers/:id`) y vehículos con filtro unificado.
- **Usuarios (`UsersView.vue`)**: alta y activación/desactivación para usuarios con permiso `users:read`/`users:create`/`users:disable`.
- **Órdenes (`OrdersView.vue`, `OrderWorkspaceDialog.vue`, `orderMeta.ts`)**:
  - Recepción completa (`serviceType`, kilometraje, nivel de combustible, estado del vehículo, accesorios, observaciones, facturación opcional y fotografías de recepción).
  - Edición de datos de ingreso con confirmación explícita (`ConfirmEditDialog.vue`).
  - Asignación de técnico/asesor y entrega interna al área de diagnóstico.
  - Checklist técnico de inspección con hallazgos, servicios recomendados, evidencia fotográfica y emisión de cotizaciones versionadas (`v1`, `v2`, ...) con desglose de subtotal, IVA (16%) y total.
  - Registro de autorización o rechazo por versión para personal autorizado (`orders:authorize:record`) y para `CUSTOMER` sobre sus propias órdenes.
  - Descarga/visualización de PDF formal e historial de correos enviados.
- **Roles (`RolesView.vue`)**: catálogo de roles del sistema (`roles:read`).
- **Talleres (`WorkshopsView.vue`)**: registro con autocompletado por código postal, vista previa de imagen, lectura segura en base64 mediante `FileReader` y listado de talleres registrados (`workshops:read`).

## Módulo de clientes y vehículos

La vista `CustomersView.vue` concentra la consulta y el registro de clientes (con RFC obligatorio) y vehículos (con fotografía obligatoria al dar de alta) para usuarios internos autorizados.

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
| Fotografía | Obligatoria al crear (imagen máx. 15 MB); opcional al editar. |

La validación en la interfaz mejora la retroalimentación al usuario, pero la API es la fuente de validación definitiva. Después de guardar, el formulario se restablece y se vuelve a cargar la lista.

La tabla incluye la acción **Editar**. Al guardar una ficha existente se abre una confirmación explícita antes de enviar el `PATCH /vehicles/:id`. La edición de órdenes utiliza el mismo diálogo de confirmación antes de guardar.

### Datos mostrados

La tabla de vehículos presenta placa, marca, modelo, año, VIN, color y el cliente asociado. Los datos se consumen desde `/vehicles`.

## Convenciones

- Usar Composition API con `script setup` y tipos explícitos.
- Mostrar errores devueltos por la API mediante `errorMessage`.
- No duplicar reglas de negocio que deban permanecer en el backend.
