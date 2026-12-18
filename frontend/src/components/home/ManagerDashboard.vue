<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, computed, watch, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { fetchManagerDashboard } from '@/api/manager'
import { dispatchWorkOrder } from '@/api/workOrders'
import { fetchUsers } from '@/api/users'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import type {
  FseMember,
  ManagerAssignment,
  ManagerDashboard,
  ManagerReport,
} from '@/types/manager'
import { useI18n } from '@/composables/useI18n'
import DatePicker from '@/components/common/DatePicker.vue'
import { formatMaintLabel } from '@/utils/maint'

type DashTab = 'mine' | 'all'
type ProgressFilter = 'all' | 'done' | 'doing'

function currentMonthKey(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function monthBounds(month = currentMonthKey()): { from: string; to: string } {
  const [yText, mText] = String(month || '').split('-')
  const year = Number(yText)
  const monthIndex = Number(mText) - 1
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    return monthBounds(currentMonthKey())
  }
  const from = `${year}-${String(monthIndex + 1).padStart(2, '0')}-01`
  const end = new Date(year, monthIndex + 1, 0)
  const to = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`
  return { from, to }
}

const { t, lang } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const toastStore = useToastStore()

const activeTab = ref<DashTab>('all')
const initialRange = monthBounds()
const dateFrom = ref(initialRange.from)
const dateTo = ref(initialRange.to)
const hintKey = ref('')
const hintErr = ref(false)
const progressFilter = ref<ProgressFilter>('all')

const overviewTotal = ref(0)
const overviewTodo = ref(0)
const overviewDoing = ref(0)
const overviewDone = ref(0)
const monthlyTotal = ref(0)
const progressDone = ref(0)
const progressDoing = ref(0)
const progressTotal = ref(0)
const progressPct = ref(0)
const reports = ref<ManagerReport[]>([])
const tasks = ref<ManagerAssignment[]>([])
const fseMembers = ref<FseMember[]>([])
const fseLoading = ref(false)

const reassignTask = ref<ManagerAssignment | null>(null)
const reassignCertificate = ref('')
const reassignAssigneeId = ref('')
const reassignSubmitting = ref(false)
const reassignError = ref('')

const currentManagerId = computed(() => String(auth.user?.employeeId || '').trim())

const reassignCertificateOptions = computed(() =>
  fseMembers.value
    .flatMap((member) => member.specialWorkCertificates || [])
    .map((cert) => String(cert.name || '').trim())
    .filter((name, index, list) => !!name && list.indexOf(name) === index),
)

const filteredReassignMembers = computed(() => {
  if (!reassignCertificate.value) return fseMembers.value
  return fseMembers.value.filter((member) =>
    (member.specialWorkCertificates || []).some(
      (cert) => String(cert.name || '').trim() === reassignCertificate.value,
    ),
  )
})

watch([reassignCertificate, fseMembers], () => {
  if (!reassignAssigneeId.value) return
  if (filteredReassignMembers.value.some((m) => m.employeeId === reassignAssigneeId.value)) return
  reassignAssigneeId.value = ''
})

const hintText = computed(() => {
  if (!hintKey.value) return ''
  return (t.value as Record<string, string>)[hintKey.value] || ''
})

const sectionTitle = computed(() =>
  activeTab.value === 'all' ? t.value.mgrAllTitle : t.value.mgrTitle,
)

const overviewSplit = computed(
  () => `${t.value.filterTodo} ${overviewTodo.value} / ${t.value.filterDoing} ${overviewDoing.value} / ${t.value.filterDone} ${overviewDone.value}`,
)

const progressText = computed(() =>
  t.value.mgrProgressText
    .replace('{done}', String(progressDone.value))
    .replace('{total}', String(progressTotal.value))
    .replace('{pct}', String(progressPct.value)),
)

const filteredTasks = computed(() => {
  const rows = tasks.value.slice()
  if (progressFilter.value === 'all') return rows
  return rows.filter((row) => normalizeStatus(row.status, row) === progressFilter.value)
})

const returnedRejectedCount = computed(() =>
  filteredTasks.value.filter((row) => isReturnedToCurrentManager(row)).length,
)

const filteredReports = computed(() => {
  const rows = reports.value.slice()
  if (progressFilter.value === 'all') return rows
  return rows.filter((row) => normalizeStatus(row.status || '') === progressFilter.value)
})

function normalizeStatus(status: string, row?: { rejected?: boolean } | null): string {
  const value = String(status || '').trim().toLowerCase()
  if (value === 'rejected' || (row && row.rejected === true && value !== 'doing' && value !== 'done')) {
    return 'rejected'
  }
  if (value === 'done' || value === 'doing' || value === 'todo') return value
  return 'todo'
}

function isRejectedRow(row: ManagerAssignment): boolean {
  return normalizeStatus(row.status, row) === 'rejected'
}

function isReturnedToCurrentManager(row: ManagerAssignment): boolean {
  if (!isRejectedRow(row)) return false
  const creatorId = String(row.createdBy?.employeeId || '').trim()
  const me = currentManagerId.value
  if (creatorId && me) return creatorId === me
  return true
}

function managerStatusLabel(status: string, row?: { rejected?: boolean } | null): string {
  const normalized = normalizeStatus(status, row)
  if (normalized === 'done') return t.value.tcStatusDone
  if (normalized === 'doing') return t.value.tcStatusDoing
  if (normalized === 'rejected') return (t.value as any).rejectedBtn || (lang.value === 'zh' ? '已拒绝' : 'Rejected')
  return t.value.tcStatusTodo
}

function normalizeRange() {
  let from = String(dateFrom.value || '').trim()
  let to = String(dateTo.value || '').trim()
  if (from && to && from > to) {
    const swap = from
    from = to
    to = swap
    dateFrom.value = from
    dateTo.value = to
  }
  return { from, to }
}

function applyData(data: ManagerDashboard) {
  if (data.dateFrom) dateFrom.value = data.dateFrom
  if (data.dateTo) dateTo.value = data.dateTo
  overviewTotal.value = data.overview?.total ?? 0
  overviewTodo.value = data.overview?.todo ?? 0
  overviewDoing.value = data.overview?.doing ?? 0
  overviewDone.value = data.overview?.done ?? 0
  monthlyTotal.value = data.monthlyServiceTotal ?? 0
  const d = data.progress?.done ?? 0
  const dg = data.progress?.doing ?? 0
  const total = data.progress?.total ?? 0
  const pct = data.progress?.percentage ?? 0
  progressDone.value = d
  progressDoing.value = dg
  progressTotal.value = total
  progressPct.value = pct
  reports.value = data.reports || []
  if (Array.isArray(data.fseMembers) && data.fseMembers.length && !fseMembers.value.length) {
    fseMembers.value = data.fseMembers
  }
  const taskRows = Array.isArray(data.tasks) && data.tasks.length
    ? data.tasks
    : (data.assignments || [])
  tasks.value = taskRows.slice().sort((a, b) => {
    const ra = isReturnedToCurrentManager(a) ? 0 : (isRejectedRow(a) ? 1 : 2)
    const rb = isReturnedToCurrentManager(b) ? 0 : (isRejectedRow(b) ? 1 : 2)
    if (ra !== rb) return ra - rb
    const ta = String(a.updatedAt || a.createdAt || a.deadline || '')
    const tb = String(b.updatedAt || b.createdAt || b.deadline || '')
    return tb.localeCompare(ta)
  })
}

async function load() {
  const { from, to } = normalizeRange()
  try {
    const data = await fetchManagerDashboard(
      { dateFrom: from || undefined, dateTo: to || undefined },
      activeTab.value,
    )
    applyData(data)
    hintKey.value = ''
    hintErr.value = false
  } catch (e: unknown) {
    const err = e as { status?: number }
    if (err.status === 404) {
      hintKey.value = 'mgrHintApiMissing'
      hintErr.value = true
    } else if (err.status === 403) {
      hintKey.value = 'mgrHintForbidden'
      hintErr.value = true
    } else {
      hintKey.value = 'mgrHintLoadFail'
      hintErr.value = true
    }
  }
}

async function onRangeChange() {
  hintKey.value = 'mgrHintRefreshing'
  hintErr.value = false
  progressFilter.value = 'all'
  await load()
}

function setTab(tab: DashTab) {
  if (activeTab.value === tab) return
  activeTab.value = tab
  progressFilter.value = 'all'
}

function setProgressFilter(next: ProgressFilter) {
  progressFilter.value = progressFilter.value === next && next !== 'all' ? 'all' : next
}

function openReport(r: ManagerReport) {
  if (r.reportUrl) {
    window.open(r.reportUrl, '_blank', 'noopener,noreferrer')
    closeReportMenu()
    return
  }
  window.alert(t.value.mgrReportNotReady)
}

type ReportMenuState = {
  taskId: string
  reports: ManagerReport[]
  style: Record<string, string>
}

const reportMenu = ref<ReportMenuState | null>(null)

function taskReports(row: ManagerAssignment): ManagerReport[] {
  if (Array.isArray(row.reports) && row.reports.length) return row.reports
  const url = String(row.reportUrl || '').trim()
  if (!url) return []
  return [
    {
      id: String(row.id || 'report'),
      title: String(row.report || row.title || row.id || t.value.mgrReportsTitle),
      reportUrl: url,
      vehicleNo: row.vehicleNo,
      status: row.status,
    },
  ]
}

function hasTaskReports(row: ManagerAssignment): boolean {
  return normalizeStatus(row.status) === 'done' && taskReports(row).length > 0
}

function closeReportMenu() {
  reportMenu.value = null
}

function toggleReportMenu(row: ManagerAssignment, event: MouseEvent) {
  event.preventDefault()
  event.stopPropagation()
  const taskId = String(row.id || '').trim()
  if (!taskId) return
  if (reportMenu.value?.taskId === taskId) {
    closeReportMenu()
    return
  }
  const reports = taskReports(row)
  if (!reports.length) {
    window.alert(t.value.mgrNoTaskReports)
    return
  }
  const btn = event.currentTarget as HTMLElement | null
  const rect = btn?.getBoundingClientRect()
  const panelWidth = Math.min(280, Math.max(200, window.innerWidth - 24))
  let left = rect ? rect.right - panelWidth : 12
  left = Math.max(12, Math.min(left, window.innerWidth - panelWidth - 12))
  const top = rect ? rect.bottom + 6 : 72
  reportMenu.value = {
    taskId,
    reports,
    style: {
      position: 'fixed',
      top: `${Math.round(top)}px`,
      left: `${Math.round(left)}px`,
      width: `${Math.round(panelWidth)}px`,
    },
  }
  void nextTick(() => {
    // 若底部空间不足，翻转到按钮上方
    const panel = document.querySelector('.manager-task-report-menu') as HTMLElement | null
    if (!panel || !rect) return
    const box = panel.getBoundingClientRect()
    if (box.bottom > window.innerHeight - 8) {
      const nextTop = Math.max(8, rect.top - box.height - 6)
      reportMenu.value = {
        ...reportMenu.value!,
        style: {
          ...reportMenu.value!.style,
          top: `${Math.round(nextTop)}px`,
        },
      }
    }
  })
}

function onReportMenuPointerDown(e: PointerEvent) {
  if (!reportMenu.value) return
  const target = e.target as Node | null
  const panel = document.querySelector('.manager-task-report-menu')
  const btns = document.querySelectorAll('.manager-task-report__btn')
  if (panel?.contains(target)) return
  for (const btn of btns) {
    if (btn.contains(target)) return
  }
  closeReportMenu()
}

function formatReportMeta(r: ManagerReport): string {
  const when = String(r.createdAt || '').trim()
  if (!when) return r.kind === 'docx' ? 'DOCX' : 'PDF'
  const text = when.includes('T') ? when.replace('T', ' ').slice(0, 19) : when
  return text
}

function taskLine(row: Pick<ManagerAssignment, 'vehicleNo' | 'maint' | 'assignedTo' | 'deadline'>): string {
  const vehicle = String(row.vehicleNo || '-').trim() || '-'
  const maint = String(row.maint || '').trim()
    ? formatMaintLabel(row.maint)
    : (lang.value === 'zh' ? '待选修程' : 'Maint TBD')
  const owner = row.assignedTo?.name || row.assignedTo?.employeeId || (lang.value === 'zh' ? '待指派' : 'Unassigned')
  const due = row.deadline || '-'
  return `${vehicle} · ${maint} · ${t.value.mgrOwner} ${owner} · ${t.value.mgrDue} ${due}`
}

async function ensureFseMembersLoaded() {
  if (fseLoading.value) return
  fseLoading.value = true
  try {
    const usersResp = await fetchUsers('fse')
    if (Array.isArray(usersResp?.users) && usersResp.users.length) {
      fseMembers.value = usersResp.users.map((user) => ({
        employeeId: user.employeeId,
        name: user.username,
        email: user.email,
        specialWorkCertificates: user.specialWorkCertificates || [],
      }))
    }
  } catch {
    /* keep existing fseMembers if any */
  } finally {
    fseLoading.value = false
  }
}

function openReassignModal(row: ManagerAssignment) {
  closeReportMenu()
  reassignTask.value = row
  reassignCertificate.value = String(row.requiredCertificateName || '').trim()
  reassignAssigneeId.value = ''
  reassignError.value = ''
  void ensureFseMembersLoaded()
}

function closeReassignModal() {
  if (reassignSubmitting.value) return
  reassignTask.value = null
  reassignCertificate.value = ''
  reassignAssigneeId.value = ''
  reassignError.value = ''
}

async function confirmReassign() {
  const target = reassignTask.value
  if (!target || reassignSubmitting.value) return
  const employeeId = String(reassignAssigneeId.value || '').trim()
  if (!employeeId) {
    reassignError.value = lang.value === 'zh' ? '请选择新的现场服务工程师' : 'Please select an engineer'
    return
  }
  reassignSubmitting.value = true
  reassignError.value = ''
  try {
    await dispatchWorkOrder(target.id, {
      assignedToEmployeeId: employeeId,
    })
    const picked = fseMembers.value.find((m) => m.employeeId === employeeId)
    const pickedName = picked?.name || employeeId
    reassignSubmitting.value = false
    reassignTask.value = null
    reassignCertificate.value = ''
    reassignAssigneeId.value = ''
    toastStore.show(
      lang.value === 'zh' ? `已重新派发给 ${pickedName}` : `Reassigned to ${pickedName}`,
      'success',
    )
    await load()
  } catch {
    reassignError.value = lang.value === 'zh' ? '重新派发失败，请稍后重试' : 'Reassignment failed. Please try again.'
  } finally {
    reassignSubmitting.value = false
  }
}

function onTaskRowClick(row: ManagerAssignment) {
  if (isReturnedToCurrentManager(row)) {
    openReassignModal(row)
    return
  }
  openTask(row)
}

function openTask(row: {
  id?: string
  title?: string
  vehicleNo?: string
  maint?: string
  deadline?: string
}) {
  const taskId = String(row.id || '').trim()
  if (!taskId) {
    window.alert(t.value.mgrHintLoadFail)
    return
  }
  const maint = String(row.maint || '').trim().toLowerCase()
  const title = String(row.title || row.vehicleNo || taskId).trim()
  const deadline = String(row.deadline || '').trim()
  void router
    .push({
      path: '/task-list',
      query: {
        maint,
        title,
        deadline,
        taskId,
        k: taskId,
        readonly: '1',
      },
    })
    .catch((err) => {
      console.error('[ManagerDashboard] openTask navigation failed', err)
    })
}

watch(activeTab, () => {
  closeReportMenu()
  void load()
})

watch(progressFilter, () => {
  closeReportMenu()
})

onMounted(() => {
  document.addEventListener('pointerdown', onReportMenuPointerDown, true)
  window.addEventListener('scroll', closeReportMenu, true)
  window.addEventListener('resize', closeReportMenu)
  void load()
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onReportMenuPointerDown, true)
  window.removeEventListener('scroll', closeReportMenu, true)
  window.removeEventListener('resize', closeReportMenu)
})
</script>

<template>
  <section class="manager-board manager-board--ios-home" :aria-label="sectionTitle">
    <div class="manager-board__tabs" role="tablist" :aria-label="t.mgrTabsLabel">
      <button
        type="button"
        role="tab"
        class="manager-board__tab"
        :class="{ 'is-active': activeTab === 'all' }"
        :aria-selected="activeTab === 'all'"
        @click="setTab('all')"
      >
        {{ t.mgrAllTitle }}
      </button>
      <button
        type="button"
        role="tab"
        class="manager-board__tab"
        :class="{ 'is-active': activeTab === 'mine' }"
        :aria-selected="activeTab === 'mine'"
        @click="setTab('mine')"
      >
        {{ t.mgrTitle }}
      </button>
    </div>

    <div class="manager-board__head">
      <div class="manager-board__title-wrap">
        <h2 class="manager-board__title">{{ sectionTitle }}</h2>
        <p v-if="t.mgrSubtitle" class="manager-board__subtitle">{{ t.mgrSubtitle }}</p>
      </div>
      <div class="manager-board__range-picker">
        <span>{{ t.mgrDateRange }}</span>
        <div class="manager-board__range-inputs">
          <DatePicker
            v-model="dateFrom"
            compact
            size="sm"
            span-parent-selector=".manager-board__range-inputs"
            :placeholder="t.mgrDateFrom"
            @change="onRangeChange"
          />
          <span class="manager-board__range-sep" aria-hidden="true">–</span>
          <DatePicker
            v-model="dateTo"
            compact
            size="sm"
            span-parent-selector=".manager-board__range-inputs"
            :placeholder="t.mgrDateTo"
            @change="onRangeChange"
          />
        </div>
      </div>
    </div>

    <div class="manager-board__cards">
      <article class="manager-kpi">
        <p class="manager-kpi__label">{{ t.mgrTaskOverview }}</p>
        <p class="manager-kpi__value">{{ overviewTotal }}</p>
        <p class="manager-kpi__meta">{{ overviewSplit }}</p>
      </article>
      <article class="manager-kpi">
        <p class="manager-kpi__label">{{ t.mgrMonthlyServiceTotal }}</p>
        <p class="manager-kpi__value">{{ monthlyTotal }}</p>
        <p class="manager-kpi__meta">{{ t.mgrMonthlyServiceDone }}</p>
      </article>
    </div>

    <p v-if="hintText" class="manager-hint" :style="{ color: hintErr ? '#dc2626' : '#0f766e' }">{{ hintText }}</p>

    <div class="manager-board__panel">
      <h3 class="manager-board__panel-title">{{ t.mgrProgressTitle }}</h3>
      <div class="manager-progress">
        <div class="manager-progress__stats">
          <button
            type="button"
            class="manager-progress__stat is-clickable"
            :class="{ 'is-active': progressFilter === 'done' }"
            @click="setProgressFilter('done')"
          >
            <span class="manager-progress__stat-label">{{ t.mgrDone }}</span>
            <strong>{{ progressDone }}</strong>
          </button>
          <button
            type="button"
            class="manager-progress__stat is-clickable"
            :class="{ 'is-active': progressFilter === 'doing' }"
            @click="setProgressFilter('doing')"
          >
            <span class="manager-progress__stat-label">{{ t.mgrDoing }}</span>
            <strong>{{ progressDoing }}</strong>
          </button>
          <button
            type="button"
            class="manager-progress__stat is-clickable"
            :class="{ 'is-active': progressFilter === 'all' }"
            @click="setProgressFilter('all')"
          >
            <span class="manager-progress__stat-label">{{ t.mgrTotal }}</span>
            <strong>{{ progressTotal }}</strong>
          </button>
        </div>
        <div class="manager-progress__bar">
          <div class="manager-progress__fill" :style="{ width: `${Math.max(0, Math.min(100, progressPct))}%` }" />
        </div>
        <p class="manager-progress__text">{{ progressText }}</p>
      </div>
    </div>

    <div class="manager-board__panel manager-board__panel--scroll-list">
      <div class="manager-board__panel-head">
        <h3 class="manager-board__panel-title">{{ t.mgrTaskListTitle }}</h3>
        <span v-if="returnedRejectedCount > 0" class="manager-task-alert-count">
          {{ lang === 'zh' ? `${returnedRejectedCount} 条被拒待重派` : `${returnedRejectedCount} rejected · reassign` }}
        </span>
      </div>
      <ul class="manager-list manager-list--fixed">
        <li v-if="!filteredTasks.length" class="manager-list__empty">{{ t.mgrNoTasks }}</li>
        <li
          v-for="row in filteredTasks"
          :key="row.id"
          class="manager-list__item manager-list__item--action"
          :class="{
            'is-rejected-returned': isReturnedToCurrentManager(row),
            'is-rejected-other': isRejectedRow(row) && !isReturnedToCurrentManager(row),
          }"
        >
          <div class="manager-task-row">
            <button type="button" class="manager-task-btn" @click="onTaskRowClick(row)">
              <strong>{{ taskLine(row) }}</strong>
              <span class="manager-task-btn__meta">
                <span class="manager-task-btn__id">{{ row.id }}</span>
                <em v-if="isReturnedToCurrentManager(row)" class="manager-task-badge--rejected">
                  {{ lang === 'zh' ? '待重派' : 'Reassign' }}
                </em>
                <em v-else class="manager-task-btn__status">{{ managerStatusLabel(row.status, row) }}</em>
              </span>
            </button>
            <button
              v-if="hasTaskReports(row)"
              type="button"
              class="manager-task-report__btn"
              :class="{ 'is-open': reportMenu?.taskId === row.id }"
              :aria-label="t.mgrOpenTaskReport"
              :aria-expanded="reportMenu?.taskId === row.id ? 'true' : 'false'"
              @click="toggleReportMenu(row, $event)"
            >
              <svg class="manager-task-report__icon" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm0 2.5L18.5 9H14zM8 13h8v1.5H8zm0 3h8v1.5H8zm0-6h5v1.5H8z"
                />
              </svg>
            </button>
          </div>
        </li>
      </ul>
    </div>

    <div
      v-if="reportMenu"
      class="manager-task-report-menu"
      :style="reportMenu.style"
      role="listbox"
      :aria-label="t.mgrPickTaskReport"
    >
      <p class="manager-task-report-menu__title">{{ t.mgrPickTaskReport }}</p>
      <button
        v-for="(rep, idx) in reportMenu.reports"
        :key="`${rep.id}-${idx}`"
        type="button"
        class="manager-task-report-menu__item"
        role="option"
        @click="openReport(rep)"
      >
        <strong>{{ rep.title || `${t.mgrReportVersion} ${idx + 1}` }}</strong>
        <span>{{ formatReportMeta(rep) }}</span>
      </button>
    </div>

    <div class="manager-board__panel manager-board__panel--scroll-list">
      <h3 class="manager-board__panel-title">{{ t.mgrReportsTitle }}</h3>
      <ul class="manager-list manager-list--fixed">
        <li v-if="!filteredReports.length" class="manager-list__empty">{{ t.mgrNoReports }}</li>
        <li
          v-for="r in filteredReports"
          :key="r.id"
          class="manager-list__item"
        >
          <button type="button" class="manager-report-btn" @click="openReport(r)">
            <strong>{{ r.title }}</strong>
            <span>{{ r.vehicleNo || '-' }} · {{ managerStatusLabel(r.status || '') }}</span>
          </button>
        </li>
      </ul>
    </div>

    <Teleport to="body">
      <div
        v-if="reassignTask"
        class="manager-reassign-backdrop"
        role="presentation"
        @click.self="closeReassignModal"
      >
        <div
          class="manager-reassign-modal"
          role="dialog"
          aria-modal="true"
          :aria-label="lang === 'zh' ? '重新选择人员并派发' : 'Reassign Task'"
        >
          <header class="manager-reassign-modal__head">
            <h3>{{ lang === 'zh' ? '任务已被拒绝 · 重新派发' : 'Task Rejected · Reassign' }}</h3>
            <button
              type="button"
              class="manager-reassign-modal__detail"
              @click="openTask(reassignTask); closeReassignModal()"
            >
              {{ lang === 'zh' ? '查看详情' : 'View details' }}
            </button>
          </header>

          <dl class="manager-reassign-modal__info">
            <div><dt>{{ t.mgrTaskId }}</dt><dd>{{ reassignTask.id }}</dd></div>
            <div><dt>{{ t.mgrVehicle }}</dt><dd>{{ reassignTask.vehicleNo || '-' }}</dd></div>
            <div><dt>{{ t.mgrMaint }}</dt><dd>{{ reassignTask.maint ? formatMaintLabel(reassignTask.maint) : (lang === 'zh' ? '待选修程' : 'Maint TBD') }}</dd></div>
            <div><dt>{{ t.mgrDepot }}</dt><dd>{{ reassignTask.depot || '-' }}</dd></div>
            <div><dt>{{ t.mgrDeadline }}</dt><dd>{{ reassignTask.deadline || '-' }}</dd></div>
          </dl>

          <div class="manager-reassign-modal__fields">
            <label v-if="reassignCertificateOptions.length" class="manager-field">
              <span class="manager-field__label">
                {{ t.mgrCertificateType }}
                <em class="manager-field__opt">{{ lang === 'zh' ? '可选' : 'Optional' }}</em>
              </span>
              <select v-model="reassignCertificate">
                <option value="">{{ t.mgrCertificateNone }}</option>
                <option v-for="certName in reassignCertificateOptions" :key="certName" :value="certName">
                  {{ certName }}
                </option>
              </select>
            </label>
            <label class="manager-field">
              <span class="manager-field__label">
                {{ t.mgrFse }}
                <em class="manager-field__req" aria-hidden="true">*</em>
              </span>
              <select v-model="reassignAssigneeId" :disabled="fseLoading || reassignSubmitting" required>
                <option value="">{{ fseLoading ? (lang === 'zh' ? '加载工程师列表…' : 'Loading engineers…') : t.mgrSelectFse }}</option>
                <option v-for="member in filteredReassignMembers" :key="member.employeeId" :value="member.employeeId">
                  {{ member.name }} ({{ member.employeeId }}){{ member.email ? ` · ${member.email}` : '' }}
                </option>
              </select>
            </label>
          </div>

          <p v-if="reassignError" class="manager-reassign-modal__error">{{ reassignError }}</p>

          <div class="manager-reassign-modal__actions">
            <button
              type="button"
              class="manager-submit manager-submit--ghost"
              :disabled="reassignSubmitting"
              @click="closeReassignModal"
            >
              {{ lang === 'zh' ? '取消' : 'Cancel' }}
            </button>
            <button
              type="button"
              class="manager-submit"
              :disabled="reassignSubmitting || !reassignAssigneeId"
              @click="confirmReassign"
            >
              {{ reassignSubmitting ? t.mgrAssigning : (lang === 'zh' ? '确认重新派发' : 'Confirm Reassign') }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>
