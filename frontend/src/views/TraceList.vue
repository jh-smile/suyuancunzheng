<template>
  <div>
    <div class="page-card">
      <div class="bar">
        <h2 class="page-title" style="margin:0">溯源列表</h2>
        <div class="bar-right">
          <el-input v-model="kw" placeholder="搜索溯源号 / 商品名" clearable style="width:240px" :prefix-icon="Search" />
          <el-select v-model="statusFilter" placeholder="全部状态" clearable style="width:140px">
            <el-option v-for="s in statuses" :key="s" :label="s" :value="s" />
          </el-select>
          <el-button v-if="role==='supplier'" type="primary" @click="$router.push('/supplier/register')">
            <el-icon><Plus /></el-icon> 注册新商品
          </el-button>
        </div>
      </div>
      <el-table :data="filtered" stripe v-loading="loading" @row-click="goDetail" style="margin-top:14px;cursor:pointer">
        <el-table-column label="溯源号" width="230">
          <template #default="s"><code class="tid">{{ s.row.traceId }}</code></template>
        </el-table-column>
        <el-table-column label="商品 / 批次">
          <template #default="s">{{ productName(s.row) }}　<span class="muted">{{ s.row.batchNo }}</span></template>
        </el-table-column>
        <el-table-column label="状态" width="170">
          <template #default="s">
            <el-tag :type="statusType(s.row.status)">{{ s.row.status }}</el-tag>
            <el-tag v-if="s.row.audited" type="danger" size="small" effect="plain">已审计</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="事件数" width="80" prop="eventCount" />
        <el-table-column label="更新时间" width="180">
          <template #default="s">{{ fmt(s.row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="100" fixed="right">
          <template #default="s">
            <el-button type="primary" link @click.stop="goDetail(s.row)">查看</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { Search, Plus } from '@element-plus/icons-vue'
import { api } from '../api'
import { useAuthStore } from '../stores/auth'

const router = useRouter()
const auth = useAuthStore()
const role = computed(() => auth.role)
const list = ref([]), loading = ref(false)
const kw = ref(''), statusFilter = ref('')
const statuses = ['REGISTERED', 'IN_TRANSIT', 'DECLARED', 'CLEARED']

const filtered = computed(() => list.value.filter((t) => {
  const mk = !kw.value || t.traceId.toLowerCase().includes(kw.value.toLowerCase()) || (t.name || '').includes(kw.value)
  const ms = !statusFilter.value || t.status === statusFilter.value
  return mk && ms
}))

function productName(t) { return t.name || t.batchNo || t.traceId }
function statusType(s) { return { REGISTERED: 'info', IN_TRANSIT: 'warning', DECLARED: '', CLEARED: 'success' }[s] || '' }
function fmt(ts) { return ts ? new Date(ts).toLocaleString('zh-CN') : '-' }
function goDetail(row) { router.push(`/traces/${row.traceId}`) }

async function load() {
  loading.value = true
  try { list.value = await api.listTraces() } catch (e) { /* ignore */ }
  loading.value = false
}
let timer
onMounted(() => { load(); timer = setInterval(load, 10000) })
onBeforeUnmount(() => clearInterval(timer))
</script>

<style scoped>
.bar { display: flex; justify-content: space-between; align-items: center; }
.bar-right { display: flex; gap: 10px; align-items: center; }
.tid { color: var(--brand); font-family: monospace; }
</style>
