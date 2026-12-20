<template>
  <div class="page-card">
    <h2 class="page-title">供应商 · 商品批次注册（上链存证）</h2>
    <p class="muted" style="margin-top:-10px">注册信息将由供应商节点签名提交，经联盟链共识后生成不可篡改的溯源存证。</p>
    <el-form :model="form" label-width="100px" style="max-width:680px;margin-top:16px" @submit.prevent>
      <el-form-item label="商品名称" required>
        <el-input v-model="form.name" placeholder="如：海南兴隆咖啡豆" />
      </el-form-item>
      <el-form-item label="HS编码">
        <el-input v-model="form.hsCode" placeholder="如：090111" />
      </el-form-item>
      <el-form-item label="原产地">
        <el-input v-model="form.originCountry" placeholder="如：中国海南" />
      </el-form-item>
      <el-row :gutter="12">
        <el-col :span="12"><el-form-item label="数量"><el-input-number v-model="form.quantity" :min="0" controls-position="right" style="width:100%" /></el-form-item></el-col>
        <el-col :span="12"><el-form-item label="单位"><el-input v-model="form.unit" placeholder="kg / 个 / 箱" /></el-form-item></el-col>
      </el-row>
      <el-row :gutter="12">
        <el-col :span="12"><el-form-item label="单价"><el-input-number v-model="form.price" :min="0" :precision="2" controls-position="right" style="width:100%" /></el-form-item></el-col>
        <el-col :span="12"><el-form-item label="批次号"><el-input v-model="form.batchNo" placeholder="如：HN-2026-001" /></el-form-item></el-col>
      </el-row>
      <el-form-item>
        <el-button type="primary" :loading="loading" @click="submit">提交上链</el-button>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { api } from '../api'

const router = useRouter()
const loading = ref(false)
const form = reactive({ name: '', hsCode: '', originCountry: '', quantity: 1, unit: 'kg', price: 0, batchNo: '' })

async function submit() {
  if (!form.name) return ElMessage.warning('请填写商品名称')
  loading.value = true
  try {
    const res = await api.register({ ...form })
    ElMessage.success(`已上链存证，溯源号：${res.traceId}`)
    router.push(`/traces/${res.traceId}`)
  } catch (e) { ElMessage.error(e.message) }
  loading.value = false
}
</script>
