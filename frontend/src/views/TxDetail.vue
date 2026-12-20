<template>
  <div class="page-card" v-loading="loading">
    <el-button @click="$router.back()">← 返回</el-button>
    <h2 class="page-title" style="margin-top:12px">交易详情</h2>
    <el-descriptions :column="1" border v-if="tx">
      <el-descriptions-item label="交易ID"><code class="hash">{{ tx.txId }}</code></el-descriptions-item>
      <el-descriptions-item label="类型">{{ typeLabel(tx.type) }} ({{ tx.type }})</el-descriptions-item>
      <el-descriptions-item label="提交方">{{ tx.submitter }}</el-descriptions-item>
      <el-descriptions-item label="溯源号">
        <router-link :to="`/traces/${tx.traceId}`" class="hash">{{ tx.traceId }}</router-link>
      </el-descriptions-item>
      <el-descriptions-item label="nonce">{{ tx.nonce }}</el-descriptions-item>
      <el-descriptions-item label="所在区块">#{{ tx.blockHeight }}</el-descriptions-item>
      <el-descriptions-item label="时间">{{ fmt(tx.timestamp) }}</el-descriptions-item>
      <el-descriptions-item label="签名"><code class="hash">{{ tx.signature }}</code></el-descriptions-item>
      <el-descriptions-item label="载荷">
        <pre class="payload">{{ JSON.stringify(tx.payload, null, 2) }}</pre>
      </el-descriptions-item>
    </el-descriptions>
    <el-empty v-if="!tx && !loading" description="未找到该交易" />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../api'
const route = useRoute()
const tx = ref(null), loading = ref(false)
const TYPE = { PRODUCT_REGISTER: '商品注册', LOGISTICS_UPDATE: '物流更新', CUSTOMS_DECLARE: '海关申报', CUSTOMS_CLEAR: '海关放行', REGULATOR_AUDIT: '监管审计' }
function typeLabel(t) { return TYPE[t] || t }
function fmt(ts) { return ts ? new Date(ts).toLocaleString('zh-CN') : '-' }
async function load() {
  loading.value = true
  try { tx.value = await api.explorerTx(route.params.txId) } catch (e) {}
  loading.value = false
}
onMounted(load)
</script>
<style scoped>
.hash { color: var(--brand); font-family: monospace; font-size: 12px; word-break: break-all; }
.payload { background: #f3faf9; padding: 10px; border-radius: 6px; font-size: 12px; margin: 0; }
</style>
