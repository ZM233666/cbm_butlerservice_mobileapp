import { apiGet } from './client'

export interface VehicleListRow {
  train_no: string
  train_model: string
  loco_no?: string
  section_no?: string | null
  group_name?: string | null
  bureau_name?: string | null
  depot_name?: string | null
}

export interface VehicleListResult {
  ok: boolean
  page?: number
  limit?: number
  total?: number
  rows: VehicleListRow[]
}

export interface VehicleConfigurationRow {
  id?: number
  equipment_type: string
  position_code?: string
  pn?: string | null
  sn?: string | null
  is_current?: boolean
  source?: string
  change_type?: string
  observed_at?: string
  installed_on?: string | null
}

export interface VehicleDetail extends VehicleListRow {
  oem_name?: string | null
  project_no?: string | null
  warranty_start?: string | null
  warranty_end?: string | null
  latest_equipment?: Array<{
    row_id?: string
    pack_id?: string
    template_key?: string
    position_code?: string
    equipment_type?: string
    material_number?: string
    serial_number?: string
    overhaul_or_manufacture_date?: string
  }>
  inspection_summary?: {
    message?: string
    latest?: {
      id?: number
      task_no?: string
      mileage_km?: number | null
      completed_at?: string | null
    } | null
  }
}

export function fetchVehicleDetail(trainNo: string): Promise<{ ok: boolean; vehicle: VehicleDetail }> {
  const id = String(trainNo || '').trim()
  return apiGet(`/api/vehicles/${encodeURIComponent(id)}`, undefined, { quiet: true })
}

export function searchVehicles(params: {
  trainNo?: string
  trainNoQuery?: string
  trainNoPrefix?: string
  page?: number
  limit?: number
}): Promise<VehicleListResult> {
  const query: Record<string, string> = {}
  const trainNo = String(params.trainNo || '').trim()
  const queryText = String(params.trainNoQuery || '').trim()
  const prefix = String(params.trainNoPrefix || '').trim()
  if (trainNo) query.train_no = trainNo
  else if (queryText) query.train_no_q = queryText
  else if (prefix) query.train_no_prefix = prefix
  if (params.page) query.page = String(params.page)
  if (params.limit) query.limit = String(params.limit)
  return apiGet<VehicleListResult>('/api/vehicles', query, { quiet: true })
}

export function fetchVehicleInspectionDetail(
  trainNo: string,
  taskId: number | string,
): Promise<{ ok: boolean; inspection: { subtasks?: Array<{ equipment?: { items?: Array<{ row_id?: string; overhaul_or_manufacture_date?: string }> } }> } }> {
  const id = String(trainNo || '').trim()
  return apiGet(`/api/vehicles/${encodeURIComponent(id)}/inspections/${encodeURIComponent(String(taskId))}`, undefined, { quiet: true })
}

export function fetchVehicleConfigurations(trainNo: string): Promise<{ ok: boolean; rows: VehicleConfigurationRow[] }> {
  const id = String(trainNo || '').trim()
  return apiGet(`/api/vehicles/${encodeURIComponent(id)}/configurations`, undefined, { quiet: true })
}

export function fetchVehicleInspections(
  trainNo: string,
  group: 'known' | 'unknown',
  page = 1,
  limit = 10,
): Promise<{
  ok: boolean
  total?: number
  group?: string
  orderingNote?: string
  rows: Array<Record<string, unknown>>
}> {
  return apiGet(`/api/vehicles/${encodeURIComponent(trainNo)}/inspections`, {
    group,
    page: String(page),
    limit: String(limit),
  }, { quiet: true })
}
