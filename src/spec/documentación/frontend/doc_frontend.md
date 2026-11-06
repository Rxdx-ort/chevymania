# Documentación del frontend

Versión `0.1.2` · Vue 3, TypeScript y Vuetify.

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
