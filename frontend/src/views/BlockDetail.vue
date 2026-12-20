<template>
  <div class="page-card" v-loading="loading">
    <div class="bar">
      <el-button @click="$router.push('/explorer')">← 返回列表</el-button>
      <el-button v-if="block && block.height > 0" @click="$router.push(`/explorer/block/${block.height - 1}`)">← 上一区块</el-button>
    </div>
    <h2 class="page-title" style="margin-top:12px">区块 #{{ block?.height }}</h2>
    <el-descriptions :column="2" border v-if="block">
      <el-descriptions-item label="区块哈希"><code class="hash">{{ block.hash }}</code></el-descriptions-item>
      <el-descriptions-item label="前一区块哈希"><code class="hash">{{ block.prevHash }}</code></el-descriptions-item>
      <el-descriptions-item label="Merkle 根"><code class="hash">{{ block.merkleRoot }}</code></el-descriptions-item>
      <el-descriptions-item label="出块节点(提议者)">{{ block.proposer }}</el-descriptions-item>
      <el-descriptions-item label="交易数">{{ block.transactions?.length || 0 }}</el-descriptions-item>
      <el-descriptions-item label="时间">{{ fmt(block.timestamp) }}</el-descriptions-item>
    </el-descriptions>

    <div style="margin-top:18px">
      <div class="page-title">共识签名（≥3/4 即满足 PBFT quorum）</div>
      <div class="sigs">
        <el-tag v-for="(sg, i) in sigList(block)" :key="i" type="success" effect="plain" size="small" style="margin:3px">{{ sg.signer }}</el-tag>
      </div>
    </div>

    <div style="margin-top:18px">
      <div class="page-title">区块内交易</div>
      <el-table :data="block?.transactions || []" stripe size="small" @row-click="goTx">
        <el-table-column label="交易ID" min-width="200"><template #default="s"><code class="hash">{{ s.row.txId }}</code></template></el-table-column>
        <el-table-column label="类型" width="170"><template #default="s">{{ typeLabel(s.row.type) }}</template></el-table-column>
        <el-table-column label="提交方" width="100" prop="submitter" />
        <el-table-column label="溯源号" min-width="180"><template #default="s">{{ s.row.traceId }}</template></el-table-column>
        <el-table-column label="nonce" width="80" prop="nonce" />
      </el-table>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
const route = useRoute(), router = useRouter()
const block = ref(null), loading = ref(false)
const TYPE = { PRODUCT_REGISTER: '商品注册', LOGISTICS_UPDATE: '物流更新', CUSTOMS_DECLARE: '海关申报', CUSTOMS_CLEAR: '海关放行', REGULATOR_AUDIT: '监管审计' }
function typeLabel(t) { return TYPE[t] || t }
function sigList(b) {
  const s = b?.signatures
  if (!s) return []
  if (Array.isArray(s)) return s.map((x) => (typeof x === 'string' ? { signer: x } : x))
  return Object.entries(s).map(([signer, signature]) => ({ signer, signature }))
}
function fmt(ts) { return ts ? new Date(ts).toLocaleString('zh-CN') : '-' }
function goTx(row) { router.push(`/explorer/tx/${row.txId}`) }
async function load() {
  loading.value = true
  try { block.value = await api.explorerBlock(Number(route.params.height)) } catch (e) {}
  loading.value = false
}
onMounted(load)
</script>
<style scoped>
.bar { display: flex; gap: 8px; }
.hash { color: var(--brand); font-family: monospace; font-size: 12px; word-break: break-all; }
.sigs { display: flex; flex-wrap: wrap; gap: 4px; }
</style>
