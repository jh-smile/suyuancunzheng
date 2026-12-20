import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const routes = [
  { path: '/login', component: () => import('../views/Login.vue'), meta: { public: true } },
  { path: '/trace', component: () => import('../views/PublicQuery.vue'), meta: { public: true } },
  { path: '/trace/:id', component: () => import('../views/PublicQuery.vue'), meta: { public: true } },
  {
    path: '/',
    component: () => import('../views/Layout.vue'),
    redirect: '/dashboard',
    children: [
      { path: 'dashboard', component: () => import('../views/Dashboard.vue'), meta: { title: '总览大屏' } },
      { path: 'traces', component: () => import('../views/TraceList.vue'), meta: { title: '溯源列表' } },
      { path: 'traces/:id', component: () => import('../views/TraceDetail.vue'), meta: { title: '溯源详情' } },
      { path: 'supplier/register', component: () => import('../views/SupplierRegister.vue'), meta: { title: '商品注册', roles: ['supplier'] } },
      { path: 'logistics/event', component: () => import('../views/LogisticsEvent.vue'), meta: { title: '物流上报', roles: ['logistics'] } },
      { path: 'customs/op', component: () => import('../views/CustomsOp.vue'), meta: { title: '海关作业', roles: ['customs'] } },
      { path: 'regulator/audit', component: () => import('../views/RegulatorAudit.vue'), meta: { title: '监管审计', roles: ['regulator'] } },
      { path: 'explorer', component: () => import('../views/Explorer.vue'), meta: { title: '区块浏览器' } },
      { path: 'explorer/block/:height', component: () => import('../views/BlockDetail.vue'), meta: { title: '区块详情' } },
      { path: 'explorer/tx/:txId', component: () => import('../views/TxDetail.vue'), meta: { title: '交易详情' } },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/dashboard' },
]

const router = createRouter({ history: createWebHistory(), routes })

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (to.meta.public) return true
  if (!auth.isLoggedIn) return { path: '/login', query: { redirect: to.fullPath } }
  if (!auth.user) await auth.fetchMe()
  if (to.meta.roles && !to.meta.roles.includes(auth.role)) return '/dashboard'
  return true
})

export default router
