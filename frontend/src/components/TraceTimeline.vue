<template>
  <div v-if="trace">
    <el-alert v-if="proof?.verified" type="success" :closable="false" show-icon style="margin-bottom:14px">
      <template #title>
        <b>链上存证已验证</b>　该溯源全流程已记入区块 #{{ proof?.height }}，Merkle 根 <code>{{ short(proof?.root) }}</code>，经联盟节点共识校验通过。
      </template>
    </el-alert>
    <el-alert v-else-if="proof" type="warning" :closable="false" show-icon style="margin-bottom:14px">
      存证尚未完成链上确认（Merkle 证明暂不可用），请稍后刷新。
    </el-alert>

    <el-timeline>
      <el-timeline-item
        v-for="(ev, i) in events"
        :key="i"
        :type="color(ev.submitter)"
        :timestamp="fmt(ev.timestamp)"
        placement="top"
      >
        <div class="ev-head">
          <el-tag :type="color(ev.submitter)" effect="dark" size="small">{{ label(ev.submitter) }}</el-tag>
          <span class="ev-type">{{ typeLabel(ev.type) }}</span>
          <span class="ev-meta">交易 <router-link :to="`/explorer/tx/${ev.txId}`" class="hash">{{ short(ev.txId) }}</router-link></span>
          <span v-if="ev.blockHeight != null" class="ev-meta">区块 #{{ ev.blockHeight }}</span>
        </div>
        <div class="ev-body">
          <div v-for="(v, k) in cleanPayload(ev.payload)" :key="k" class="kv">
            <span class="k">{{ fieldLabel(k) }}：</span><span class="v">{{ v }}</span>
          </div>
        </div>
      </el-timeline-item>
    </el-timeline>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({ trace: { type: Object, default: null } })

const LABEL = { supplier: '供应商', logistics: '物流商', customs: '海关', regulator: '监管机构' }
const TYPE = { PRODUCT_REGISTER: '商品注册', LOGISTICS_UPDATE: '物流更新', CUSTOMS_DECLARE: '海关申报', CUSTOMS_CLEAR: '海关放行', REGULATOR_AUDIT: '监管审计' }
const FIELD = { name: '商品名称', hsCode: 'HS编码', originCountry: '原产地', quantity: '数量', unit: '单位', price: '单价', batchNo: '批次号', supplier: '供应商', event: '事件', location: '地点', temperature: '温度(℃)', note: '备注', declarationNo: '报关单号', declareCountry: '申报目的国', tariffNo: '税则号', clearNo: '放行单号', officer: '经办关员', result: '审计结论' }

const events = computed(() => props.trace?.events || [])
const proof = computed(() => props.trace?.proof)
function label(s) { return LABEL[s] || s }
function typeLabel(t) { return TYPE[t] || t }
function color(s) { return { supplier: 'success', logistics: 'warning', customs: '', regulator: 'danger' }[s] || 'info' }
function short(h) { return h ? h.slice(0, 12) + '…' : '' }
function fmt(ts) { return ts ? new Date(ts).toLocaleString('zh-CN') : '-' }
function fieldLabel(k) { return FIELD[k] || k }
function cleanPayload(p) {
  if (!p) return {}
  const out = {}
  for (const [k, v] of Object.entries(p)) if (v !== '' && v != null) out[k] = v
  return out
}
</script>

<style scoped>
.ev-head { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; flex-wrap: wrap; }
.ev-type { font-weight: 600; color: var(--brand-dark); }
.ev-meta { color: #8aa0a0; font-size: 12px; }
.hash { color: var(--brand); font-family: monospace; }
.ev-body { background: #f3faf9; border-radius: 8px; padding: 8px 12px; margin-top: 4px; }
.kv { line-height: 1.9; font-size: 13px; }
.k { color: #6b8a87; margin-right: 4px; }
.v { color: #16333a; }
</style>
