/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<object, object, unknown>
  export default component
}

declare module '@/utils/vehicleArchive.js' {
  export const CACHE_VERSION: number
  export function matchUniqueConfiguration(
    rowText: string,
    configs: Array<{ equipment_type?: string; pn?: string | null; sn?: string | null; is_current?: boolean; source?: string }>,
  ): { kind: 'unique' | 'ambiguous' | 'none'; pn?: string; sn?: string }
  export function mileageInputFromTask(taskMileageKm: number | string | null | undefined): string
  export function referenceMileage(latest: { task_no?: string; mileage_km?: number | null; completed_at?: string | null } | null): {
    kind: 'none' | 'missing' | 'value'
    value?: string
    taskNo?: string
    completedAt?: string
  }
  export function mileageReadyToSubmit(
    input: string,
    referenceValue: string,
    confirmed: boolean,
  ): { ok: boolean; reason?: string; value?: string }
  export function fillReferenceEquipment(
    equipment: unknown,
    referenceRowIds: string[],
    rows: Array<{ id?: string; text?: string; needsEquipment?: boolean }>,
    configs: Array<{ equipment_type?: string; pn?: string | null; sn?: string | null; is_current?: boolean; source?: string }>,
  ): { equipment: Record<string, Record<string, string>>; referenceRowIds: string[] }
  export function overhaulDatesByRow(subtasks: unknown): Record<string, string>
  export function sameRecordEquipment(
    items: unknown,
    context: { packId?: string; templateKey?: string; rows?: Array<{ id?: string; text?: string }> },
  ): Record<string, { materialNumber?: string; serialNumber?: string; overhaulOrManufactureDate?: string }>
  export function applyPriorIdentity(
    equipment: unknown,
    referenceRowIds: string[],
    priorByRow: Record<string, { materialNumber?: string; serialNumber?: string; overhaulOrManufactureDate?: string }>,
  ): { equipment: Record<string, Record<string, string>>; referenceRowIds: string[] }
  export function applyOverhaulDates(
    equipment: unknown,
    referenceRowIds: string[],
    datesByRow: Record<string, string>,
  ): { equipment: Record<string, Record<string, string>>; referenceRowIds: string[] }
  export function equipmentForSubmit(
    records: unknown,
    referenceRowIds: string[],
  ): Record<string, { materialNumber?: string; serialNumber?: string; overhaulOrManufactureDate?: string }>
  export function snapshotOf(source: unknown): {
    mileageKm: string
    equipment: Record<string, unknown>
    issues: Record<string, unknown>
    uploads: Record<string, unknown>
  }
  export function decideDraftRestore(
    cache: unknown,
    server: unknown,
    trainNo: string,
  ): { action: string; local?: Record<string, unknown> }
}
