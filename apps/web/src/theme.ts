import { computed, ref } from 'vue';

export type ThemeMode = 'chevymaniaDark' | 'chevymaniaLight';

const STORAGE_KEY = 'chevymania_theme';

function readStoredTheme(): ThemeMode {
  const value = localStorage.getItem(STORAGE_KEY);
  return value === 'chevymaniaLight' ? 'chevymaniaLight' : 'chevymaniaDark';
}

export const currentTheme = ref<ThemeMode>(readStoredTheme());
export const isDarkTheme = computed(() => currentTheme.value === 'chevymaniaDark');

export function toggleThemeMode(): ThemeMode {
  currentTheme.value =
    currentTheme.value === 'chevymaniaDark' ? 'chevymaniaLight' : 'chevymaniaDark';
  localStorage.setItem(STORAGE_KEY, currentTheme.value);
  return currentTheme.value;
}
