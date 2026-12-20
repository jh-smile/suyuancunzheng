<template>
  <div class="page-card">
    <h2 class="page-title">物流商 · 物流事件上报</h2>
    <p class="muted" style="margin-top:-10px">选择一条在途溯源，上报揽收/运输/到港等事件，含温湿度等物流数据，由物流节点签名上链。</p>
    <div style="margin-top:16px">
      <el-select v-model="traceId" placeholder="选择溯源批次" filterable style="width:100%" @change="onPick">
        <el-option v-for="t in eligible" :key="t.traceId" :label="`${t.traceId}  ·  ${t.name || t.batchNo}  ·  ${t.status}`" :value="t.traceId" />
      </el-select>
    </div>
    <el-alert v-if="anomaly" type="warning" :closable="false" show-icon style="margin-top:12px">
      当前温度 {{ form.temperature }}℃ 偏离建议区间 [0, 40]℃，该异常将被记录在链上，监管方可审计。
    </el-alert>
    <el-form :model="form" label-width="100px" style="max-width:680px;margin-top:14px" @submit.prevent>
      <el-form-item label="事件类型">
        <el-select v-model="form.event" style="width:100%">
          <el-option label="揽收 PICKUP" value="PICKUP" />
          <el-option label="运输中 TRANSIT" value="TRANSIT" />
          <el-option label="离港 DEPART" value="DEPART" />
          <el-option label="到港 ARRIVE" value="ARRIVE" />
        </el-select>
      </el-form-item>
      <el-form-item label="地点"><el-input v-model="form.location" placeholder="如：马村港" /></el-form-item>
      <el-form-item label="温度(℃)"><el-input-number v-model="form.temperature" :precision="1" controls-position="right" style="width:100%" /></el-form-item>
      <el-form-item label="备注"><el-input v-model="form.note" type="textarea" :rows="2" /></el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="loading" :disabled="!traceId" @click="submit">提交上链</el-button>
        <el-button @click="load">刷新列表</el-button>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { api } from '../api'

const router = useRouter()
const list = ref([]), traceId = ref(''), loading = ref(false)
const form = reactive({ event: 'TRANSIT', location: '', temperature: 25, note: '' })
const eligible = computed(() => list.value.filter((t) => ['REGISTERED', 'IN_TRANSIT'].includes(t.status)))
const anomaly = computed(() => form.temperature != null && (form.temperature < 0 || form.temperature > 40))
function onPick() { form.location = '' }
async function load() { try { list.value = await api.listTraces() } catch (e) {} }
async function submit() {
  loading.value = true
  try {
    await api.logistics(traceId.value, { ...form })
    ElMessage.success('物流事件已上链')
    router.push(`/traces/${traceId.value}`)
  } catch (e) { ElMessage.error(e.message) }
  loading.value = false
}
onMounted(load)
</script>
