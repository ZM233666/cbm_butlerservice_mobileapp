<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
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
const activeIndex = ref(-1)
const rootRef = ref<HTMLElement | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null
let generation = 0

const listId = `train-picker-${Math.random().toString(36).slice(2, 8)}`
const activeOptionId = computed(() => (activeIndex.value >= 0 ? `${listId}-opt-${activeIndex.value}` : undefined))

watch(
  () => props.committedTrainNo,
  (value) => {
    const next = String(value || '')
    if (next !== query.value) query.value = next
  },
  { immediate: true },
)

function onDocumentPointer(event: Event) {
  const target = event.target
  if (!(target instanceof Node) || !rootRef.value?.contains(target)) closeMenu()
}

watch(open, (value) => {
  if (value) document.addEventListener('pointerdown', onDocumentPointer, true)
  else document.removeEventListener('pointerdown', onDocumentPointer, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointer, true)
  if (timer) clearTimeout(timer)
})

function closeMenu() {
  open.value = false
  activeIndex.value = -1
}

function scheduleLoad(prefix: string) {
  if (timer) clearTimeout(timer)
  const current = ++generation
  open.value = true
  loading.value = true
  rows.value = []
  message.value = ''
  activeIndex.value = -1
  timer = setTimeout(() => {
    void load(prefix, current)
  }, 250)
}

function onInput(raw: string) {
  query.value = raw
  emit('cleared')
  const text = raw.trim()
  if (!text) {
    generation += 1
    loading.value = false
    rows.value = []
    message.value = '输入车号开始筛选'
    open.value = true
    activeIndex.value = -1
    return
  }
  scheduleLoad(text)
}

function openMenu() {
  open.value = true
  const text = query.value.trim()
  if (!text) {
    rows.value = []
    message.value = '输入车号开始筛选'
    loading.value = false
    return
  }
  if (!rows.value.length) scheduleLoad(text)
}

function toggleMenu() {
  if (open.value) {
    closeMenu()
    return
  }
  openMenu()
}

async function load(prefix: string, current: number) {
  try {
    const data = await searchVehicles({ trainNoPrefix: prefix, page: 1, limit: 20 })
    if (current !== generation) return
    rows.value = Array.isArray(data.rows) ? data.rows : []
    message.value = rows.value.length ? '' : '没有匹配的车辆档案'
    activeIndex.value = rows.value.length ? 0 : -1
  } catch (err) {
    if (current !== generation) return
    rows.value = []
    activeIndex.value = -1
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
  message.value = ''
  closeMenu()
  emit('picked', { trainNo, trainModel })
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    if (!open.value) openMenu()
    if (rows.value.length) activeIndex.value = Math.min(rows.value.length - 1, activeIndex.value + 1)
    return
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    if (rows.value.length) activeIndex.value = Math.max(0, activeIndex.value - 1)
    return
  }
  if (event.key === 'Enter' && open.value && activeIndex.value >= 0) {
    event.preventDefault()
    const row = rows.value[activeIndex.value]
    if (row) choose(row)
    return
  }
  if (event.key === 'Escape') closeMenu()
}
</script>

<template>
  <div ref="rootRef" class="train-picker" :class="{ 'is-open': open }">
    <div class="train-picker__control">
      <input
        :value="query"
        type="text"
        role="combobox"
        autocomplete="off"
        aria-autocomplete="list"
        :aria-expanded="open"
        :aria-controls="listId"
        :aria-activedescendant="activeOptionId"
        :placeholder="placeholder || '输入车号筛选'"
        @input="onInput(($event.target as HTMLInputElement).value)"
        @focus="openMenu"
        @keydown="onKeydown"
      />
      <button type="button" class="train-picker__toggle" aria-label="展开车号列表" @click="toggleMenu">
        <span aria-hidden="true"></span>
      </button>
    </div>
    <ul v-if="open" :id="listId" class="train-picker__list" role="listbox">
      <li v-if="loading" class="train-picker__note">正在查询</li>
      <li v-else-if="message" class="train-picker__note">{{ message }}</li>
      <li v-for="(row, index) in rows" :key="row.train_no" role="presentation">
        <button
          :id="`${listId}-opt-${index}`"
          type="button"
          class="train-picker__option"
          role="option"
          :aria-selected="index === activeIndex"
          :class="{ 'is-active': index === activeIndex }"
          @click="choose(row)"
        >
          <strong>{{ row.train_no }}</strong>
          <span>{{ row.train_model }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.train-picker { position: relative; }
.train-picker.is-open { z-index: 40; }
.train-picker__control {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 2.15rem;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  background: #fff;
  overflow: hidden;
}
.train-picker input {
  width: 100%;
  min-width: 0;
  min-height: 2.15rem;
  box-sizing: border-box;
  border: 0;
  border-radius: 10px;
  background: transparent;
  padding: 0.35rem 0.2rem 0.35rem 0.55rem;
  font: inherit;
  font-size: 0.82rem;
  color: #0f172a;
  appearance: none;
}
.train-picker input:focus { outline: none; }
.train-picker__control:focus-within {
  border-color: #94a3b8;
}
.train-picker__toggle {
  flex: 0 0 2rem;
  align-self: stretch;
  width: 2rem;
  border: 0;
  border-radius: 0 10px 10px 0;
  background: transparent;
  cursor: pointer;
}
.train-picker__toggle span {
  display: block;
  width: 0.42rem;
  height: 0.42rem;
  margin: 0 auto;
  border-right: 1.5px solid #334155;
  border-bottom: 1.5px solid #334155;
  transform: translateY(-2px) rotate(45deg);
}
.train-picker__list {
  position: absolute;
  z-index: 30;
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
  cursor: pointer;
}
.train-picker__option.is-active,
.train-picker__option:hover { background: #eef5ff; }
.train-picker__option span { color: #5c6b8a; }
.train-picker__note { padding: 8px 10px; color: #5c6b8a; }
</style>
