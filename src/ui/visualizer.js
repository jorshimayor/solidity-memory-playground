// Render one step of a trace as cards, raw words or a detailed inspection.
import { hasName } from '../field-names.js'
import { art } from './art.js'
import { pick, VISIBLE_VALUES } from './cards.js'
import { locationInfo, locations } from './content.js'
import { capitalize, escapeHtml, icon, toHex } from './dom.js'

const VISIBLE_OTHER_FIELDS = 2
const VALUES_PER_OTHER_FIELD = 4
const WORD_BYTES = 32
const WORD_HEX_DIGITS = 64
const SELECTOR_HEX_LENGTH = 10

const EMPTY_LOCATION = {
  storage: 'No state variables',
  memory: 'No local arrays',
  calldata: 'No arguments',
  stack: 'Stack empty',
}

const FLOW_CLASS = {
  'storage-memory': '',
  'memory-storage': 'reverse',
  'calldata-memory': 'diag',
  'calldata-storage': 'up',
}

const INSPECTION_HELP = {
  storage:
    'Variables by name, then selected slots as unsigned words. Packed fields share one slot.',
  memory:
    'Offsets are in bytes. The free memory pointer lives at 0x40. Memory includes scratch space and ABI encoding.',
  calldata:
    'Offsets include the four-byte function selector. The rest of the input uses the contract ABI.',
  stack: 'Top first, including compiler temporaries. Each row holds a 256-bit word.',
}

const emptyText = (field) => field.empty || 'Empty array'

/** Where a field lives, in the terms that suit its location. */
function describePosition(location, field, step) {
  if (location === 'storage') return `slot ${field.slot}`
  if (location === 'memory' && field.offset) return toHex(field.offset)
  if (location === 'stack') return `Depth ${step.depth}`
  return field.type || ''
}

function captionHtml(location, field, position) {
  const name = escapeHtml(field.name)
  let marker = `<small>${escapeHtml(position)}</small>`
  if (location === 'calldata') marker = icon('LockKeyhole')
  if (field.alias) marker = icon('Link2')
  return `<span class="loc-caption"><span title="${name}">${name}</span>${marker}</span>`
}

function valueLabel(field, index, position) {
  if (field.labels?.[index]) return field.labels[index]
  const isList = field.type?.includes('[') || field.values.length > 1
  return isList ? `[${index}]` : field.type || position
}

/** Memory addresses on the stack read better in hex, matching the memory card. */
function isMemoryAddress(location, label, value, step) {
  if (location !== 'stack') return false
  return (
    label === 'offset' ||
    step.vars.memory.some((field) => field.offset === value && hasName(field, label))
  )
}

function cellsHtml(location, { field, changed, start }, position, step) {
  const visible = field.values.slice(start, start + VISIBLE_VALUES)
  if (!visible.length) return `<span class="loc-empty">${emptyText(field)}</span>`

  const hasMore = field.values.length > start + VISIBLE_VALUES
  return visible
    .map((value, offset) => {
      const index = start + offset
      const label = valueLabel(field, index, position)
      const display = isMemoryAddress(location, label, value, step) ? toHex(value) : value
      const ellipsis = hasMore && offset === VISIBLE_VALUES - 1 ? ' …' : ''
      const className = changed.has(index) ? 'cell changed' : 'cell'
      return `<span class="${className}"><strong title="${escapeHtml(value)}">${escapeHtml(display)}</strong><small>${escapeHtml(label)}${ellipsis}</small></span>`
    })
    .join('')
}

function summarize({ values, empty }) {
  if (!values.length) return empty || 'empty'
  const ellipsis = values.length > VALUES_PER_OTHER_FIELD ? ', …' : ''
  return values.slice(0, VALUES_PER_OTHER_FIELD).join(', ') + ellipsis
}

function otherFieldsHtml(others) {
  if (!others.length) return ''
  const rows = others.slice(0, VISIBLE_OTHER_FIELDS).map((field) => {
    const title = escapeHtml(`${field.name}: ${field.values.join(', ')}`)
    return `<span title="${title}"><b>${escapeHtml(field.name)}</b> ${escapeHtml(summarize(field))}</span>`
  })
  const hidden = others.length - rows.length
  const more = hidden ? `<small>${hidden} more on inspection</small>` : ''
  return `<span class="loc-more">${rows.join('')}${more}</span>`
}

function cardHtml(location, step, previous) {
  const selection = pick(step, previous, location)
  const { field, others } = selection
  if (!field) return `<span class="loc-empty">${EMPTY_LOCATION[location]}</span>`
  if (!field.values.length && !others.length) {
    return `<span class="loc-empty">${escapeHtml(field.name)} · ${emptyText(field)}</span>`
  }

  const position = describePosition(location, field, step)
  return `
    <span class="loc-data">
      ${captionHtml(location, field, position)}
      <span class="cell-row">${cellsHtml(location, selection, position, step)}</span>
      ${otherFieldsHtml(others)}
    </span>`
}

export function visualHtml(step, previous) {
  const cards = locations.map(
    (location) => `
      <button class="location ${location}" data-location="${location}" title="Inspect ${location}">
        <span class="loc-head">
          ${art(location)}
          <span><b>${capitalize(location)}</b><small>${locationInfo[location].subtitle}</small></span>
        </span>
        ${cardHtml(location, step, previous)}
      </button>`,
  )
  const flow = step.flow
    ? `<div class="flow ${FLOW_CLASS[step.flow]}" aria-hidden="true"><span>copy</span></div>`
    : ''
  return `<div class="map">${cards.join('')}${flow}</div>`
}

function calldataWords(call) {
  const rows = [['Selector', call.slice(0, SELECTOR_HEX_LENGTH)]]
  for (let start = SELECTOR_HEX_LENGTH; start < call.length; start += WORD_HEX_DIGITS) {
    const byteOffset = (start - 2) / 2
    const word = BigInt('0x' + call.slice(start, start + WORD_HEX_DIGITS))
    rows.push([toHex(byteOffset), word.toString()])
  }
  return rows
}

function wordRows(location, step, call) {
  switch (location) {
    case 'storage':
      return Object.entries(step.storage).map(([slot, word]) => [`Slot ${slot}`, word])
    case 'memory':
      return step.mem.map((word, index) => [toHex(index * WORD_BYTES), word])
    case 'stack':
      return step.stack.toReversed().map((word, index) => [index ? `Top − ${index}` : 'Top', word])
    default:
      return calldataWords(call)
  }
}

function wordTable(location, step, call, { showHex }) {
  const rows = wordRows(location, step, call)
  if (!rows.length) return '<p>No words in this snapshot.</p>'
  const html = rows.map(([name, word]) => {
    const hex =
      showHex && name !== 'Selector' ? `<small>${toHex(word, WORD_HEX_DIGITS)}</small>` : ''
    return `<div><span>${escapeHtml(name)}</span><span>${escapeHtml(word)}${hex}</span></div>`
  })
  return `<div class="word-table">${html.join('')}</div>`
}

export function rawHtml(step, call) {
  const sections = locations.map(
    (location) => `
      <section class="${location}">
        <button data-location="${location}">${capitalize(location)}${icon('Maximize2')}</button>
        ${wordTable(location, step, call, { showHex: false })}
      </section>`,
  )
  return `
    <div class="raw-view"><div class="raw-inner">
      <p>PC ${step.pc} · ${step.op} · ${step.memSize} bytes of memory · ${step.depth} stack words</p>
      ${sections.join('')}
      <p>Snapshots show up to 64 memory words, the top 32 stack words and selected storage slots.</p>
    </div></div>`
}

function fieldTable(location, step) {
  const fields = location === 'stack' ? [] : step.vars[location]
  if (!fields.length) return ''
  const rows = fields.map(({ name, values, labels, empty }) => {
    const labelled = values.map((value, index) =>
      labels?.[index] ? `${labels[index]}: ${value}` : value,
    )
    const text = labelled.length ? labelled.join(', ') : empty || 'empty'
    return `<div><span>${escapeHtml(name)}</span><span>${escapeHtml(text)}</span></div>`
  })
  return `<div class="word-table">${rows.join('')}</div>`
}

/** Every named value and every captured word for one location. */
export function inspectionHtml(location, { steps, call }, stepIndex) {
  const step = steps[stepIndex]
  const { summary, exampleId, action } = locationInfo[location]
  return `
    <div class="inspect ${location}">
      <div class="definition">${art(location)}<p>${summary}</p></div>
      <h3>Step ${stepIndex + 1} of ${steps.length}</h3>
      ${fieldTable(location, step)}
      <p>${INSPECTION_HELP[location]}</p>
      ${wordTable(location, step, call, { showHex: true })}
      <p class="fine">Showing up to 64 memory words, 32 stack words or selected storage slots.</p>
      <div class="modal-actions"><button data-try="${exampleId}" class="outline">${action}</button></div>
    </div>`
}
