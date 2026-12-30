// Choose which variable, and which of its values, a visual card shows.

/** Values shown on a card at once. */
export const VISIBLE_VALUES = 3

/** Indexes whose value changed or was added since the previous step. */
function changedIndexes(field, before) {
  if (!before) return new Set()
  const indexes = field.values
    .keys()
    .filter((index) => field.values[index] !== before.values[index])
  return new Set(indexes)
}

/**
 * Show a change first, then a variable the current statement names, then the first variable.
 *
 * @returns {{field?: object, changed: Set<number>, start: number, others: object[]}}
 *   `start` is the index of the first visible value.
 */
export function pick(step, previous, location) {
  const fields = step.vars[location]
  const changes = fields.map((field) => {
    // The stack changes at every step, so highlighting it would say nothing.
    if (location === 'stack') return new Set()
    return changedIndexes(
      field,
      previous?.vars[location].find(({ key }) => key === field.key),
    )
  })

  const candidates = [
    changes.findIndex(({ size }) => size > 0),
    fields.findIndex(({ active }) => active),
    0,
  ]
  const selected = candidates.find((index) => index >= 0)
  const changed = changes[selected] ?? new Set()
  return {
    field: fields[selected],
    changed,
    start: changed.size ? Math.max(0, Math.min(...changed) - (VISIBLE_VALUES - 1)) : 0,
    others: fields.filter((_, index) => index !== selected),
  }
}
