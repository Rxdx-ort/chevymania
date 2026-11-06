<script setup lang="ts">
defineProps<{ modelValue: boolean; message?: string }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; confirm: [] }>();
function cancel() { emit('update:modelValue', false); }
function accept() { emit('confirm'); emit('update:modelValue', false); }
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="420" @update:model-value="value => !value && cancel()">
    <v-card title="Confirmar edición">
      <v-card-text>{{ message || '¿Deseas confirmar los cambios realizados?' }}</v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="cancel">Cancelar</v-btn>
        <v-btn color="primary" @click="accept">Confirmar</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
