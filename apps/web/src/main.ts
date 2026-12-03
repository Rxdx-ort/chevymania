import '@mdi/font/css/materialdesignicons.css';
import 'vuetify/styles';
import './style.css';
import { createApp } from 'vue';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import App from './App.vue';
import router from './router';
import { currentTheme } from './theme';

const vuetify = createVuetify({
  components,
  directives,
  theme: {
    defaultTheme: currentTheme.value,
    themes: {
      chevymaniaDark: {
        dark: true,
        colors: {
          background: '#070C18',
          surface: '#0F172A',
          'surface-variant': '#131E36',
          primary: '#6366F1',
          secondary: '#94A3B8',
          accent: '#6366F1',
          info: '#38BDF8',
          success: '#10B981',
          warning: '#F59E0B',
          error: '#EF4444',
        },
      },
      chevymaniaLight: {
        dark: false,
        colors: {
          background: '#F1F5F9',
          surface: '#FFFFFF',
          'surface-variant': '#F8FAFC',
          primary: '#4F46E5',
          secondary: '#64748B',
          accent: '#4F46E5',
          info: '#0284C7',
          success: '#10B981',
          warning: '#F59E0B',
          error: '#DC2626',
        },
      },
    },
  },
  defaults: {
    VCard: {
      elevation: 0,
      rounded: 'lg',
    },
    VBtn: {
      rounded: 'lg',
      style: 'text-transform: none; letter-spacing: 0.01em; font-weight: 600;',
    },
    VTextField: {
      variant: 'outlined',
      density: 'comfortable',
      color: 'primary',
    },
    VSelect: {
      variant: 'outlined',
      density: 'comfortable',
      color: 'primary',
    },
    VTextarea: {
      variant: 'outlined',
      density: 'comfortable',
      color: 'primary',
    },
    VFileInput: {
      variant: 'outlined',
      density: 'comfortable',
      color: 'primary',
    },
    VChip: {
      rounded: 'lg',
      fontWeight: '600',
    },
    VDialog: {
      scrim: '#020617',
    },
  },
});

createApp(App).use(vuetify).use(router).mount('#app');
