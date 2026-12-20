<template>
  <div class="pub-bg">
    <div class="pub-card">
      <div class="pub-head">
        <el-icon :size="26"><Connection /></el-icon>
        <h2>跨境商品溯源公开查询</h2>
        <p class="muted">输入溯源号，验证商品全流程链上存证（免登录）</p>
      </div>
      <div class="search">
        <el-input v-model="q" placeholder="例如 TRACE-DEMO-..." size="large" clearable @keyup.enter="search">
          <template #append><el-button type="primary" @click="search">查询</el-button></template>
        </el-input>
      </div>
      <div class="hint muted">或从链上已有溯源中选择：</div>
      <el-select v-model="q" placeholder="选择一条溯源" filterable style="width:100%" @change="search">
        <el-option v-for="t in available" :key="t.traceId" :label="`${t.traceId}  ·  ${t.name || ''}  ·  ${t.status}`" :value="t.traceId" />
      </el-select>

      <div v-loading="loading" style="margin-top:18px">
        <el-alert v-if="err" type="error" :closable="false">{{ err }}</el-alert>
        <template v-if="trace">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="溯源号">{{ trace.traceId }}</el-descriptions-item>
            <el-descriptions-item label="当前状态">
              <el-tag :type="statusType(trace.status)">{{ trace.status }}</el-tag>
              <el-tag v-if="trace.audited" type="danger" size="small" effect="plain">已审计</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="商品名称">{{ trace.events?.[0]?.payload?.name }}</el-descriptions-item>
            <el-descriptions-item label="批次号">{{ trace.events?.[0]?.payload?.batchNo }}</el-descriptions-item>
            <el-descriptions-item label="原产地">{{ trace.events?.[0]?.payload?.originCountry }}</el-descriptions-item>
            <el-descriptions-item label="数量">{{ trace.events?.[0]?.payload?.quantity }} {{ trace.events?.[0]?.payload?.unit }}</el-descriptions-item>
          </el-descriptions>
          <div style="margin-top:18px"><TraceTimeline :trace="trace" /></div>
        </template>
      </div>
      <div class="foot">
        <el-link type="primary" @click="$router.push('/login')">← 返回登录</el-link>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../api'
import TraceTimeline from '../components/TraceTimeline.vue'

const route = useRoute()
const q = ref(''), trace = ref(null), err = ref(''), loading = ref(false), available = ref([])
function statusType(s) { return { REGISTERED: 'info', IN_TRANSIT: 'warning', DECLARED: '', CLEARED: 'success' }[s] || '' }
async function search() {
  if (!q.value) return
  err.value = ''; trace.value = null; loading.value = true
  try { trace.value = await api.publicTrace(q.value.trim()) } catch (e) { err.value = e.message }
  loading.value = false
}
async function loadAvailable() { try { available.value = await api.publicTraces() } catch (e) {} }
onMounted(() => {
  loadAvailable()
  if (route.params.id) { q.value = route.params.id; search() }
})
</script>

<style scoped>
.pub-bg { min-height: 100vh; background: linear-gradient(135deg, #0b7a78, #0ea5a4); padding: 40px 16px; }
.pub-card { max-width: 900px; margin: 0 auto; background: #fff; border-radius: 14px; padding: 30px; box-shadow: 0 16px 50px rgba(0,0,0,.25); }
.pub-head { text-align: center; color: var(--brand-dark); }
.pub-head h2 { margin: 8px 0 4px; }
.search { margin-top: 20px; }
.hint { margin-top: 10px; text-align: center; }
.foot { margin-top: 24px; text-align: center; }
</style>
