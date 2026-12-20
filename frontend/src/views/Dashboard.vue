<template>
  <div>
    <el-row :gutter="16">
      <el-col :span="8">
        <div class="stat-card gradient-header">
          <div class="stat-label">链上高度</div>
          <div class="stat-num">{{ data.height ?? '-' }}</div>
          <div class="stat-sub">最新区块 #{{ data.height }}</div>
        </div>
      </el-col>
      <el-col :span="8">
        <div class="stat-card" style="background:linear-gradient(135deg,#2ba47a,#1f7a5c)">
          <div class="stat-label" style="color:#fff">溯源总数</div>
          <div class="stat-num" style="color:#fff">{{ data.stats?.totalTraces ?? 0 }}</div>
          <div class="stat-sub" style="color:#d6f5e6">条链上存证</div>
        </div>
      </el-col>
      <el-col :span="8">
        <div class="stat-card" style="background:linear-gradient(135deg,#e08a3c,#b8651f)">
          <div class="stat-label" style="color:#fff">在线节点</div>
          <div class="stat-num" style="color:#fff">{{ onlineCount }}/{{ data.nodes?.length || 4 }}</div>
          <div class="stat-sub" style="color:#fde6cc">联盟链节点健康度</div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="16" style="margin-top:16px">
      <el-col :span="12"><div class="page-card"><div class="page-title">溯源状态分布</div><div ref="pieRef" class="chart"></div></div></el-col>
      <el-col :span="12"><div class="page-card"><div class="page-title">各方上链事件数</div><div ref="barRef" class="chart"></div></div></el-col>
    </el-row>

    <div class="page-card" style="margin-top:16px">
      <div class="page-title">联盟链节点状态</div>
      <el-row :gutter="12">
        <el-col v-for="n in data.nodes" :key="n.index" :span="6">
          <div class="node-card" :class="{ down: !n.online }">
            <div class="node-head">
              <el-tag :type="n.online ? 'success' : 'danger'" effect="dark" round>{{ n.online ? '在线' : '离线' }}</el-tag>
              <span class="node-idx">#{{ n.index }}</span>
            </div>
            <div class="node-org">{{ nodeLabel(n.id) }}</div>
            <div class="node-meta">高度 {{ n.height }} · 对端 {{ Array.isArray(n.peers) ? n.peers.length : 0 }}</div>
          </div>
        </el-col>
      </el-row>
    </div>

    <div class="page-card" style="margin-top:16px">
      <div class="page-title">最新区块</div>
      <el-table :data="data.recentBlocks || []" stripe size="small" @row-click="goBlock">
        <el-table-column prop="height" label="高度" width="100" />
        <el-table-column prop="hash" label="区块哈希">
          <template #default="s">{{ short(s.row.hash) }}</template>
        </el-table-column>
        <el-table-column label="交易数" width="90">
          <template #default="s">{{ s.row.transactions?.length || 0 }}</template>
        </el-table-column>
        <el-table-column label="提交签名" width="100">
          <template #default="s">{{ s.row.signatures?.length || 0 }}</template>
        </el-table-column>
        <el-table-column label="时间" width="180">
          <template #default="s">{{ fmt(s.row.timestamp) }}</template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import * as echarts from 'echarts'
import { api } from '../api'

const router = useRouter()
const pieRef = ref(null), barRef = ref(null)
const data = reactive({})
let pie, bar, timer

const onlineCount = computed(() => (data.nodes || []).filter((n) => n.online).length)

const LABELS = { supplier: '供应商', logistics: '物流商', customs: '海关', regulator: '监管机构' }
function nodeLabel(id) { return LABELS[id] || id }
function short(h) { return h ? h.slice(0, 14) + '…' : '' }
function fmt(ts) { return ts ? new Date(ts).toLocaleString('zh-CN') : '-' }
function goBlock(row) { router.push(`/explorer/block/${row.height}`) }

async function load() {
  try {
    Object.assign(data, await api.dashboardStats())
    renderCharts()
  } catch (e) { /* ignore transient */ }
}

function renderCharts() {
  if (!pieRef.value || !barRef.value) return
  if (!pie) pie = echarts.init(pieRef.value)
  if (!bar) bar = echarts.init(barRef.value)
  const s = data.stats || {}
  pie.setOption({
    tooltip: { trigger: 'item' },
    legend: { bottom: 0 },
    color: ['#0ea5a4', '#37c4b5', '#e08a3c', '#2ba47a', '#c0524b'],
    series: [{ type: 'pie', radius: ['45%', '70%'], data: Object.entries(s.byStatus || {}).map(([k, v]) => ({ name: k, value: v })) }],
  })
  const orgs = ['supplier', 'logistics', 'customs', 'regulator']
  bar.setOption({
    tooltip: { trigger: 'axis' },
    grid: { left: 50, right: 20, top: 30, bottom: 40 },
    xAxis: { type: 'category', data: orgs.map((o) => LABELS[o]) },
    yAxis: { type: 'value', minInterval: 1 },
    series: [{ type: 'bar', data: orgs.map((o) => s.byOrg?.[o] || 0), itemStyle: { color: '#0ea5a4', borderRadius: [6, 6, 0, 0] } }],
  })
}

function resize() { pie?.resize(); bar?.resize() }

onMounted(async () => {
  window.addEventListener('resize', resize)
  await load()
  await nextTick(); renderCharts()
  timer = setInterval(load, 8000)
})
onBeforeUnmount(() => { clearInterval(timer); window.removeEventListener('resize', resize); pie?.dispose(); bar?.dispose() })
</script>

<style scoped>
.stat-card { border-radius: 12px; padding: 20px 24px; color: #fff; }
.stat-label { font-size: 14px; opacity: .9; }
.stat-num { font-size: 36px; font-weight: 700; margin: 6px 0; }
.stat-sub { font-size: 12px; opacity: .85; }
.chart { height: 280px; }
.node-card { background: #f3faf9; border: 1px solid #d8efed; border-radius: 10px; padding: 14px; }
.node-card.down { background: #fdf0f0; border-color: #f3c9c9; }
.node-head { display: flex; justify-content: space-between; align-items: center; }
.node-idx { color: #999; font-size: 12px; }
.node-org { font-size: 16px; font-weight: 600; margin: 8px 0 4px; color: var(--brand-dark); }
.node-meta { color: #7a9393; font-size: 12px; }
</style>
