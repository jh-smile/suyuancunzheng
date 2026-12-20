<template>
  <div class="page-card">
    <h2 class="page-title">海关 · 申报与放行</h2>
    <p class="muted" style="margin-top:-10px">海关节点对在途商品进行申报登记，审核通过后放行；两步均由海关签名上链存证。</p>
    <el-tabs v-model="tab" style="margin-top:16px">
      <el-tab-pane label="海关申报" name="declare">
        <el-select v-model="traceId" placeholder="选择状态为 IN_TRANSIT 的溯源" filterable style="width:100%" @change="onPick">
          <el-option v-for="t in declareList" :key="t.traceId" :label="`${t.traceId}  ·  ${t.name || t.batchNo}`" :value="t.traceId" />
        </el-select>
        <el-form :model="dec" label-width="100px" style="max-width:680px;margin-top:14px" @submit.prevent>
          <el-form-item label="报关单号"><el-input v-model="dec.declarationNo" /></el-form-item>
          <el-form-item label="目的国"><el-input v-model="dec.declareCountry" /></el-form-item>
          <el-form-item label="税则号"><el-input v-model="dec.tariffNo" /></el-form-item>
          <el-form-item label="备注"><el-input v-model="dec.note" type="textarea" :rows="2" /></el-form-item>
          <el-form-item><el-button type="primary" :loading="loading" :disabled="!traceId" @click="submit('declare')">提交申报上链</el-button><el-button @click="load">刷新</el-button></el-form-item>
        </el-form>
      </el-tab-pane>
      <el-tab-pane label="海关放行" name="clear">
        <el-select v-model="traceId" placeholder="选择状态为 DECLARED 的溯源" filterable style="width:100%" @change="onPick">
          <el-option v-for="t in clearList" :key="t.traceId" :label="`${t.traceId}  ·  ${t.name || t.batchNo}`" :value="t.traceId" />
        </el-select>
        <el-form :model="clr" label-width="100px" style="max-width:680px;margin-top:14px" @submit.prevent>
          <el-form-item label="放行单号"><el-input v-model="clr.clearNo" /></el-form-item>
          <el-form-item label="经办关员"><el-input v-model="clr.officer" /></el-form-item>
          <el-form-item label="备注"><el-input v-model="clr.note" type="textarea" :rows="2" /></el-form-item>
          <el-form-item><el-button type="success" :loading="loading" :disabled="!traceId" @click="submit('clear')">放行上链</el-button><el-button @click="load">刷新</el-button></el-form-item>
        </el-form>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { api } from '../api'

const router = useRouter()
const tab = ref('declare'), list = ref([]), traceId = ref(''), loading = ref(false)
const dec = reactive({ declarationNo: '', declareCountry: '', tariffNo: '', note: '' })
const clr = reactive({ clearNo: '', officer: '', note: '' })
const declareList = computed(() => list.value.filter((t) => t.status === 'IN_TRANSIT'))
const clearList = computed(() => list.value.filter((t) => t.status === 'DECLARED'))
function onPick() {}
async function load() { try { list.value = await api.listTraces() } catch (e) {} }
async function submit(kind) {
  loading.value = true
  try {
    if (kind === 'declare') { await api.declare(traceId.value, { ...dec }); ElMessage.success('海关申报已上链') }
    else { await api.clear(traceId.value, { ...clr }); ElMessage.success('海关放行已上链') }
    router.push(`/traces/${traceId.value}`)
  } catch (e) { ElMessage.error(e.message) }
  loading.value = false
}
onMounted(load)
</script>
