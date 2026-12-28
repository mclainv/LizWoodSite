import { REMOVABLE, type Removable } from './removal.ts'

// What the Editor's page sends is checked before anything is done with it.

const refuse = () => new Error('Bad request.')

function fields(data: unknown): Record<string, unknown> {
  if (typeof data !== 'object' || data === null) throw refuse()
  return data as Record<string, unknown>
}
function text(value: unknown): string {
  if (typeof value !== 'string' || value === '' || value.length > 200) throw refuse()
  return value
}

export function versionInput(data: unknown): { version: number } {
  const { version } = fields(data)
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) throw refuse()
  return { version }
}

export function removeInput(data: unknown): { kind: Removable; id: string } {
  const { kind, id } = fields(data)
  const known = REMOVABLE.find((one) => one === kind)
  if (!known) throw refuse()
  return { kind: known, id: text(id) }
}

export const restoreInput = (data: unknown): { removal: string } => ({ removal: text(fields(data).removal) })
