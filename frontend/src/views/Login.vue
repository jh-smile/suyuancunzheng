<template>
  <div class="login-bg">
    <div class="login-card">
      <div class="brand">
        <el-icon :size="34"><Connection /></el-icon>
        <h1>自贸港跨境商品溯源与存证联盟链</h1>
        <p>自研联盟链 · 四方共治 · 链上存证可验证</p>
      </div>
      <el-form @submit.prevent="doLogin">
        <el-form-item>
          <el-input v-model="form.username" placeholder="用户名" size="large" :prefix-icon="User" />
        </el-form-item>
        <el-form-item>
          <el-input v-model="form.password" type="password" placeholder="密码" size="large" show-password :prefix-icon="Lock" @keyup.enter="doLogin" />
        </el-form-item>
        <el-button type="primary" size="large" style="width:100%" :loading="loading" @click="doLogin">登 录</el-button>
      </el-form>
      <div class="quick">
        <span class="muted">演示账号一键登录：</span>
        <el-button v-for="q in quickAccounts" :key="q.user" size="small" @click="quick(q)">{{ q.label }}</el-button>
      </div>
      <div class="public-link">
        <el-link type="primary" @click="$router.push('/trace')">消费者溯源公开查询（免登录）→</el-link>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { User, Lock } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const form = reactive({ username: '', password: '' })
const loading = ref(false)

const quickAccounts = [
  { user: 'supplier', pass: 'supplier123', label: '供应商' },
  { user: 'logistics', pass: 'logistics123', label: '物流商' },
  { user: 'customs', pass: 'customs123', label: '海关' },
  { user: 'regulator', pass: 'regulator123', label: '监管机构' },
  { user: 'consumer', pass: 'consumer123', label: '消费者' },
]

async function doLogin() {
  if (!form.username || !form.password) return ElMessage.warning('请输入用户名和密码')
  loading.value = true
  try {
    await auth.login(form.username, form.password)
    ElMessage.success('登录成功')
    router.push(route.query.redirect || '/dashboard')
  } catch (e) {
    ElMessage.error(e.message)
  } finally {
    loading.value = false
  }
}
function quick(q) { form.username = q.user; form.password = q.pass; doLogin() }
</script>

<style scoped>
.login-bg {
  min-height: 100vh; display: flex; align-items: center; justify-content: center;
  background: linear-gradient(135deg, #0b7a78 0%, #0ea5a4 50%, #37c4b5 100%);
  position: relative; overflow: hidden;
}
.login-bg::before, .login-bg::after {
  content: ''; position: absolute; border-radius: 50%; background: rgba(255,255,255,0.08);
}
.login-bg::before { width: 500px; height: 500px; top: -180px; right: -120px; }
.login-bg::after { width: 380px; height: 380px; bottom: -140px; left: -100px; }
.login-card {
  width: 420px; background: rgba(255,255,255,0.97); border-radius: 16px;
  padding: 36px 34px; box-shadow: 0 20px 60px rgba(0,0,0,0.25); position: relative; z-index: 2;
}
.brand { text-align: center; color: var(--brand-dark); margin-bottom: 24px; }
.brand h1 { font-size: 20px; margin: 10px 0 6px; }
.brand p { color: #6b8a87; font-size: 13px; margin: 0; }
.quick { margin-top: 18px; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.public-link { margin-top: 14px; text-align: center; }
</style>
