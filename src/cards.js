// Choose what a visual card shows. A change comes first, then a variable the statement names.
const same = (a, b) => a && b && a.key === b.key
export function pick(step, previous, type) {
  const fields = step.vars[type]
  const changedIn = (field) => {
    const before = type === 'stack' ? undefined : previous?.vars[type].find((v) => same(v, field))
    return new Set(
      before
        ? field.values.flatMap((v, i) =>
            (before.values[i] !== undefined && before.values[i] !== v) || i >= before.values.length
              ? [i]
              : [],
          )
        : [],
    )
  }
  const changes = fields.map(changedIn)
  let index = changes.findIndex((c) => c.size)
  if (index < 0) index = fields.findIndex((v) => v.active)
  if (index < 0) index = 0
  const field = fields[index],
    changed = changes[index] || new Set()
  // Keep the first changed element among the three visible cells.
  const start = changed.size ? Math.max(0, Math.min(...changed) - 2) : 0
  return { field, changed, start, others: fields.filter((_, i) => i !== index) }
}
