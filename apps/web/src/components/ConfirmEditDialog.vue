<script setup lang="ts">
defineProps<{ modelValue: boolean; message?: string }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; confirm: [] }>();

function cancel(): void {
  emit('update:modelValue', false);
}

function accept(): void {
  emit('confirm');
  emit('update:modelValue', false);
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="440"
    @update:model-value="value => !value && cancel()"
  >
    <v-card class="cm-card pa-2">
      <v-card-item>
        <template #prepend>
          <span class="cm-icon-badge cm-icon-badge--amber">
            <v-icon icon="mdi-shield-alert-outline" size="20" />
          </span>
        </template>
        <v-card-title class="font-weight-bold">Confirmar edición</v-card-title>
      </v-card-item>
      <v-card-text class="text-body-2 text-medium-emphasis">
        {{ message || '¿Deseas confirmar los cambios realizados?' }}
      </v-card-text>
      <v-card-actions class="px-4 pb-4">
        <v-spacer />
        <v-btn variant="text" @click="cancel">Cancelar</v-btn>
        <v-btn color="primary" variant="flat" @click="accept">Confirmar cambios</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
