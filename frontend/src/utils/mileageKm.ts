/** 与 PostgreSQL integer 一致。库里没有 7 位检查。 */
const MAX_MILEAGE_KM = 2_147_483_647

/** 输入过程中只保留数字，不按位数截断。 */
export function sanitizeMileageKmDigits(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '')
  if (!digits) return ''
  const trimmed = digits.replace(/^0+(?=\d)/, '')
  return trimmed || '0'
}

export function normalizeMileageKmInput(raw: unknown): number | null {
  if (raw === null || raw === undefined || typeof raw === 'boolean') return null
  const text = String(raw).trim().replace(/,/g, '').replace(/，/g, '')
  if (!text) return null
  const num = Number(text)
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0 || num > MAX_MILEAGE_KM) {
    return null
  }
  return num
}

export function formatMileageKmDisplay(raw: unknown): string {
  const n = normalizeMileageKmInput(raw)
  if (n == null) return ''
  return String(n)
}
