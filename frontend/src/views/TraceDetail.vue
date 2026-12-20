<template>
  <div v-loading="loading">
    <div class="page-card" v-if="trace">
      <div class="head">
        <div>
          <h2 class="page-title" style="margin:0">溯源详情</h2>
          <code class="tid">{{ trace.traceId }}</code>
        </div>
        <div class="tags">
          <el-tag :type="statusType(trace.status)" size="large">{{ trace.status }}</el-tag>
          <el-tag v-if="trace.audited" type="danger" effect="dark">已审计</el-tag>
          <el-button @click="copyPublic">复制公开查询链接</el-button>
        </div>
      </div>
      <el-descriptions :column="3" border size="small" style="margin-top:16px">
        <el-descriptions-item label="商品名称">{{ trace.events?.[0]?.payload?.name }}</el-descriptions-item>
        <el-descriptions-item label="批次号">{{ trace.events?.[0]?.payload?.batchNo }}</el-descriptions-item>
        <el-descriptions-item label="HS编码">{{ trace.events?.[0]?.payload?.hsCode }}</el-descriptions-item>
        <el-descriptions-item label="原产地">{{ trace.events?.[0]?.payload?.originCountry }}</el-descriptions-item>
        <el-descriptions-item label="数量">{{ trace.events?.[0]?.payload?.quantity }} {{ trace.events?.[0]?.payload?.unit }}</el-descriptions-item>
        <el-descriptions-item label="单价">{{ trace.events?.[0]?.payload?.price }}</el-descriptions-item>
      </el-descriptions>
    </div>
    <div class="page-card" style="margin-top:16px" v-if="trace">
      <div class="page-title">链上存证时间线</div>
      <TraceTimeline :trace="trace" />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { api } from '../api'
import TraceTimeline from '../components/TraceTimeline.vue'

const route = useRoute()
const trace = ref(null), loading = ref(false)
function statusType(s) { return { REGISTERED: 'info', IN_TRANSIT: 'warning', DECLARED: '', CLEARED: 'success' }[s] || '' }
function copyPublic() {
  const url = `${location.origin}/trace/${trace.value.traceId}`
  navigator.clipboard.writeText(url)
  ElMessage.success('公开查询链接已复制：' + url)
}
async function load() {
  loading.value = true
  try { trace.value = await api.getTrace(route.params.id) } catch (e) { ElMessage.error(e.message) }
  loading.value = false
}
onMounted(load)
</script>

<style scoped>
.head { display: flex; justify-content: space-between; align-items: flex-start; }
.tags { display: flex; gap: 10px; align-items: center; }
.tid { color: var(--brand); font-size: 14px; }
</style>
