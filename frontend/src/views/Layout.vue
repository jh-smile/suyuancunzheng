<template>
  <el-container style="height: 100vh">
    <el-aside width="220px" class="aside">
      <div class="logo">
        <el-icon :size="22"><Connection /></el-icon>
        <span>溯源联盟链</span>
      </div>
      <el-menu :default-active="activeMenu" router background-color="#0b3b3a" text-color="#cfe6e4" active-text-color="#5fe3df">
        <el-menu-item index="/dashboard"><el-icon><Odometer /></el-icon><span>总览大屏</span></el-menu-item>
        <el-menu-item index="/traces"><el-icon><List /></el-icon><span>溯源列表</span></el-menu-item>
        <el-menu-item v-if="role==='supplier'" index="/supplier/register"><el-icon><Goods /></el-icon><span>商品注册</span></el-menu-item>
        <el-menu-item v-if="role==='logistics'" index="/logistics/event"><el-icon><Van /></el-icon><span>物流上报</span></el-menu-item>
        <el-menu-item v-if="role==='customs'" index="/customs/op"><el-icon><Document /></el-icon><span>海关作业</span></el-menu-item>
        <el-menu-item v-if="role==='regulator'" index="/regulator/audit"><el-icon><Stamp /></el-icon><span>监管审计</span></el-menu-item>
        <el-menu-item index="/explorer"><el-icon><Coin /></el-icon><span>区块浏览器</span></el-menu-item>
      </el-menu>
    </el-aside>
    <el-container>
      <el-header class="header gradient-header">
        <div class="title">自贸港跨境商品溯源与存证联盟链</div>
        <div class="user-area">
          <el-tag effect="dark" type="success" round>{{ auth.roleLabel }}</el-tag>
          <span class="uname">{{ auth.user?.username }}</span>
          <el-button text @click="logout" style="color:#fff">退出</el-button>
        </div>
      </el-header>
      <el-main class="main">
        <router-view v-slot="{ Component }">
          <transition name="fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { ElMessageBox } from 'element-plus'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const role = computed(() => auth.role)
const activeMenu = computed(() => '/' + route.path.split('/').slice(1, 3).join('/'))

async function logout() {
  await ElMessageBox.confirm('确定退出登录？', '提示', { type: 'warning' })
  auth.logout()
  router.push('/login')
}
</script>

<style scoped>
.aside { background: #0b3b3a; }
.logo { display: flex; align-items: center; gap: 8px; color: #5fe3df; font-weight: 700; font-size: 17px; height: 60px; padding: 0 20px; border-bottom: 1px solid rgba(255,255,255,0.08); }
.header { display: flex; align-items: center; justify-content: space-between; height: 60px; }
.title { font-size: 17px; font-weight: 600; letter-spacing: 1px; }
.user-area { display: flex; align-items: center; gap: 10px; }
.uname { color: #eafffd; font-size: 14px; }
.main { background: var(--bg); padding: 18px; overflow-y: auto; }
:deep(.el-menu) { border-right: none; }
.fade-enter-active, .fade-leave-active { transition: opacity .2s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
