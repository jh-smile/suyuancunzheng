<template>
  <div>
    <div class="page-card">
      <div class="page-title">联盟链节点</div>
      <el-row :gutter="12">
        <el-col v-for="n in nodes" :key="n.index" :span="6">
          <div class="node-card" :class="{ down: !n.online }">
            <div class="node-head">
              <el-tag :type="n.online ? 'success' : 'danger'" effect="dark" round>{{ n.online ? '在线' : '离线' }}</el-tag>
              <span class="muted">#{{ n.index }}</span>
            </div>
            <div class="node-org">{{ label(n.id) }}</div>
            <div class="node-meta">高度 {{ n.height }} · 对端 {{ Array.isArray(n.peers) ? n.peers.length : 0 }} · mempool {{ n.mempoolSize ?? '-' }}</div>
          </div>
        </el-col>
      </el-row>
    </div>

    <div class="page-card" style="margin-top:16px">
      <div class="bar">
        <div class="page-title" style="margin:0">区块列表</div>
        <el-input v-model="txQuery" placeholder="按交易哈希查询" style="width:300px" @keyup.enter="goTx">
          <template #append><el-button @click="goTx">查询</el-button></template>
        </el-input>
      </div>
      <el-table :data="blocks" stripe v-loading="loading" style="margin-top:12px" @row-click="goBlock">
        <el-table-column prop="height" label="高度" width="90" />
        <el-table-column label="区块哈希" min-width="200">
          <template #default="s"><code class="hash">{{ s.row.hash }}</code></template>
        </el-table-column>
        <el-table-column label="交易" width="80"><template #default="s">{{ s.row.transactions?.length || 0 }}</template></el-table-column>
        <el-table-column label="共识签名" width="100">
          <template #default="s">
            <el-tag size="small" :type="sigCount(s.row) >= 3 ? 'success' : 'warning'">{{ sigCount(s.row) }}/3</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="时间" width="180"><template #default="s">{{ fmt(s.row.timestamp) }}</template></el-table-column>
      </el-table>
      <el-pagination style="margin-top:14px;justify-content:flex-end;display:flex" background layout="prev, pager, next, total" :total="total" :page-size="size" :current-page="page" @current-change="(p)=>{page=p;load()}" />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'

const router = useRouter()
const nodes = ref([]), blocks = ref([]), total = ref(0), page = ref(1), size = 10, loading = ref(false), txQuery = ref('')
const LABEL = { supplier: '供应商', logistics: '物流商', customs: '海关', regulator: '监管机构' }
function label(id) { return LABEL[id] || id }
function sigCount(row) {
  const s = row?.signatures
  if (!s) return 0
  return Array.isArray(s) ? s.length : Object.keys(s).length
}
function fmt(ts) { return ts ? new Date(ts).toLocaleString('zh-CN') : '-' }
function goBlock(row) { router.push(`/explorer/block/${row.height}`) }
function goTx() { if (txQuery.value.trim()) router.push(`/explorer/tx/${txQuery.value.trim()}`) }
async function load() {
  loading.value = true
  try {
    const [n, b] = await Promise.all([api.explorerNodes(), api.explorerBlocks(page.value, size.value)])
    nodes.value = n; blocks.value = b.blocks; total.value = b.total
  } catch (e) {}
  loading.value = false
}
onMounted(load)
</script>

<style scoped>
.bar { display: flex; justify-content: space-between; align-items: center; }
.node-card { background: #f3faf9; border: 1px solid #d8efed; border-radius: 10px; padding: 14px; }
.node-card.down { background: #fdf0f0; border-color: #f3c9c9; }
.node-head { display: flex; justify-content: space-between; align-items: center; }
.node-org { font-size: 16px; font-weight: 600; margin: 8px 0 4px; color: var(--brand-dark); }
.node-meta { color: #7a9393; font-size: 12px; }
.hash { color: var(--brand); font-family: monospace; font-size: 12px; }
</style>
