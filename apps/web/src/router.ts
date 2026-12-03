import { createRouter, createWebHistory } from 'vue-router';
import { auth, hasSession } from './auth';
import CustomersView from './views/CustomersView.vue';
import DashboardView from './views/DashboardView.vue';
import LoginView from './views/LoginView.vue';
import OrdersView from './views/OrdersView.vue';
import RegisterView from './views/RegisterView.vue';
import RolesView from './views/RolesView.vue';
import UsersView from './views/UsersView.vue';
import WorkshopsView from './views/WorkshopsView.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'Acceso', component: LoginView, meta: { guest: true } },
    { path: '/register', name: 'Crear cuenta', component: RegisterView, meta: { guest: true } },
    { path: '/', name: 'Inicio', component: DashboardView, meta: { auth: true } },
    {
      path: '/customers',
      name: 'Clientes',
      component: CustomersView,
      meta: { auth: true, permission: 'customers:read' },
    },
    { path: '/orders', name: 'Órdenes', component: OrdersView, meta: { auth: true, orders: true } },
    {
      path: '/users',
      name: 'Usuarios',
      component: UsersView,
      meta: { auth: true, permission: 'users:read' },
    },
    {
      path: '/roles',
      name: 'Roles',
      component: RolesView,
      meta: { auth: true, permission: 'roles:read' },
    },
    {
      path: '/workshops',
      name: 'Talleres',
      component: WorkshopsView,
      meta: { auth: true, permission: 'workshops:read' },
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

router.beforeEach(to => {
  if (to.meta.guest && hasSession()) return '/';
  if (to.meta.auth && !hasSession()) return { path: '/login', query: { redirect: to.fullPath } };
  if (!auth.user) return true;
  if (typeof to.meta.permission === 'string' && !auth.user.permissions.includes(to.meta.permission)) {
    return '/';
  }
  if (to.meta.orders && auth.user.role !== 'CUSTOMER' && !auth.user.permissions.includes('orders:read')) {
    return '/';
  }
  return true;
});

export default router;
