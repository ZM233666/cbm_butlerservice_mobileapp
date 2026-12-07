<script setup lang="ts">
import { ref, watch } from 'vue'
import { searchVehicles, type VehicleListRow } from '@/api/vehicles'
import { ApiError } from '@/api/client'

const props = defineProps<{
  committedTrainNo: string
  placeholder?: string
}>()

const emit = defineEmits<{
  picked: [row: { trainNo: string; trainModel: string }]
  cleared: []
  denied: []
}>()

const query = ref('')
const open = ref(false)
const loading = ref(false)
const rows = ref<VehicleListRow[]>([])
const message = ref('')
let timer: ReturnType<typeof setTimeout> | null = null
let generation = 0

watch(
  () => props.committedTrainNo,
  (value) => {
    const next = String(value || '')
    if (next !== query.value) query.value = next
  },
  { immediate: true },
)

function onInput(raw: string) {
  query.value = raw
  emit('cleared')
  message.value = ''
  rows.value = []
  if (timer) clearTimeout(timer)
  const text = raw.trim()
  if (!text) {
    open.value = false
    loading.value = false
    return
  }
  open.value = true
  loading.value = true
  const current = ++generation
  timer = setTimeout(() => {
    void load(text, current)
  }, 250)
}

async function load(prefix: string, current: number) {
  try {
    const data = await searchVehicles({ trainNoPrefix: prefix, page: 1, limit: 20 })
    if (current !== generation) return
    rows.value = Array.isArray(data.rows) ? data.rows : []
    message.value = rows.value.length ? '' : '没有匹配的车辆档案'
  } catch (err) {
    if (current !== generation) return
    rows.value = []
    const status = err instanceof ApiError ? err.status : 0
    if (status === 403) {
      message.value = '没有权限读取车辆档案'
      emit('denied')
    } else {
      message.value = '车辆档案加载失败'
    }
  } finally {
    if (current === generation) loading.value = false
  }
}

function choose(row: VehicleListRow) {
  const trainNo = String(row.train_no || '')
  const trainModel = String(row.train_model || '')
  if (!trainNo) return
  generation += 1
  query.value = trainNo
  rows.value = []
  open.value = false
  message.value = ''
  emit('picked', { trainNo, trainModel })
}
</script>

<template>
  <div class="train-picker">
    <input
      :value="query"
      type="text"
      autocomplete="off"
      :placeholder="placeholder || '输入车号筛选'"
      @input="onInput(($event.target as HTMLInputElement).value)"
      @focus="query.trim() && (open = true)"
    />
    <ul v-if="open" class="train-picker__list" role="listbox">
      <li v-if="loading" class="train-picker__note">正在查询</li>
      <li v-else-if="message" class="train-picker__note">{{ message }}</li>
      <li v-for="row in rows" :key="row.train_no">
        <button type="button" class="train-picker__option" @click="choose(row)">
          <strong>{{ row.train_no }}</strong>
          <span>{{ row.train_model }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.train-picker { position: relative; }
.train-picker input { width: 100%; }
.train-picker__list {
  position: absolute;
  z-index: 20;
  left: 0;
  right: 0;
  margin: 4px 0 0;
  padding: 4px;
  list-style: none;
  max-height: 220px;
  overflow: auto;
  background: #fff;
  border: 1px solid #d9deea;
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(20, 32, 66, 0.12);
}
.train-picker__option {
  width: 100%;
  display: flex;
  justify-content: space-between;
  gap: 8px;
  border: 0;
  background: transparent;
  text-align: left;
  padding: 8px 10px;
  border-radius: 8px;
}
.train-picker__option span { color: #5c6b8a; }
.train-picker__note { padding: 8px 10px; color: #5c6b8a; }
</style>
