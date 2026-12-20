<template>
  <div class="page-card">
    <h2 class="page-title">监管机构 · 存证审计</h2>
    <p class="muted" style="margin-top:-10px">对已放行的溯源进行合规审计，核对单证与物流数据（含温度异常），审计结论上链公示。</p>
    <el-select v-model="traceId" placeholder="选择已放行(CLEARED)且未审计的溯源" filterable style="width:100%;margin-top:16px" @change="onPick">
      <el-option v-for="t in eligible" :key="t.traceId" :label="`${t.traceId}  ·  ${t.name || t.batchNo}`" :value="t.traceId" />
    </el-select>

    <div v-if="detail" style="margin-top:16px">
      <el-alert v-if="anomalies.length" type="warning" :closable="false" show-icon>
        发现 {{ anomalies.length }} 条温度异常（建议区间 [0, 40]℃）：
        <span v-for="(a, i) in anomalies" :key="i" style="margin-left:10px">{{ a.location }} {{ a.temperature }}℃</span>
      </el-alert>
      <el-alert v-else type="success" :closable="false" show-icon>物流温度数据正常，未发现异常。</el-alert>

      <el-form :model="form" label-width="100px" style="max-width:680px;margin-top:14px" @submit.prevent>
        <el-form-item label="审计结论">
          <el-radio-group v-model="form.result">
            <el-radio-button label="PASS">通过</el-radio-button>
            <el-radio-button label="REJECT">驳回</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="审计说明"><el-input v-model="form.note" type="textarea" :rows="3" placeholder="核对原产地证、检疫证、报关单等" /></el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" :disabled="!traceId" @click="submit">提交审计上链</el-button>
          <el-button @click="load">刷新列表</el-button>
        </el-form-item>
      </el-form>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { api } from '../api'

const router = useRouter()
const list = ref([]), traceId = ref(''), detail = ref(null), loading = ref(false)
const form = reactive({ result: 'PASS', note: '' })
const eligible = computed(() => list.value.filter((t) => t.status === 'CLEARED' && !t.audited))
const anomalies = computed(() => {
  const evs = detail.value?.events || []
  return evs.filter((e) => e.type === 'LOGISTICS_UPDATE' && e.payload?.temperature != null && (e.payload.temperature < 0 || e.payload.temperature > 40))
})
async function load() { try { list.value = await api.listTraces() } catch (e) {} }
async function onPick() { try { detail.value = await api.getTrace(traceId.value) } catch (e) { ElMessage.error(e.message) } }
async function submit() {
  loading.value = true
  try {
    await api.audit(traceId.value, { ...form })
    ElMessage.success('审计结论已上链公示')
    router.push(`/traces/${traceId.value}`)
  } catch (e) { ElMessage.error(e.message) }
  loading.value = false
}
onMounted(load)
</script>
