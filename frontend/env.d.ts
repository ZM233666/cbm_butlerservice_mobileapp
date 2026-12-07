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
    configs: Array<{ equipment_type?: string; pn?: string | null; sn?: string | null; is_current?: boolean }>,
  ): { kind: 'unique' | 'ambiguous' | 'none'; pn?: string; sn?: string }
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
