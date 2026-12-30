// A field lists every name for the same data, for example `numbers = ref`.
// The engine writes these names and the interface reads them, so this file has no dependencies.
const SEPARATOR = ' = '

export const joinNames = (names) => names.join(SEPARATOR)
export const namesOf = (field) => field.name.split(SEPARATOR)
export const hasName = (field, name) => Boolean(field) && namesOf(field).includes(name)
