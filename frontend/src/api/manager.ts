import { apiGet, apiPost } from './client'
import type { ManagerAssignment, ManagerDashboard } from '@/types/manager'
import { cachedRequest, clearRequestCache } from './requestCache'

export function fetchManagerDashboard(
  query: string | { month?: string; dateFrom?: string; dateTo?: string } = {},
  scope: 'mine' | 'all' = 'all',
): Promise<ManagerDashboard> {
  const src = typeof query === 'string' ? { month: query } : (query || {})
  const params: Record<string, string> = {}
  const month = String(src.month || '').trim()
  const dateFrom = String(src.dateFrom || '').trim()
  const dateTo = String(src.dateTo || '').trim()
  if (month) params.month = month
  if (dateFrom) params.dateFrom = dateFrom
  if (dateTo) params.dateTo = dateTo
  if (scope) params.scope = scope
  const rangeKey = dateFrom || dateTo ? `${dateFrom}:${dateTo}` : (month || 'current')
  const cacheKey = `manager-dashboard:${scope || 'all'}:${rangeKey}`
  return cachedRequest(cacheKey, () => apiGet<ManagerDashboard>('/api/manager/dashboard', params), 60_000)
}

export interface CreateAssignmentPayload {
  assignedToEmployeeId: string
  maint?: string
  vehicleNo: string
  trainModel?: string
  depot: string
  plannedStart: string
  deadline: string
  requiresSpecialWorkCertificate?: boolean
  requiredCertificateName?: string
  createdBy: { employeeId: string; name: string }
}

export function postAssignment(payload: CreateAssignmentPayload) {
  return apiPost<{ ok: boolean; assignment?: ManagerAssignment }>('/api/manager/assignments', payload).then((data) => {
    // 与工程师 createTaskCentreTask 一致：写成功后清缓存，列表/看板立刻能拉到新数据
    clearRequestCache('manager-dashboard:')
    const assigneeId = String(payload.assignedToEmployeeId || '').trim()
    if (assigneeId) {
      clearRequestCache(`home-config:${assigneeId}`)
      clearRequestCache(`task-centre:${assigneeId}`)
      clearRequestCache(`task-status:${assigneeId}`)
    }
    return data
  })
}
