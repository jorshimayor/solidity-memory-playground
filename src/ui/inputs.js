// Controls for the entry point's arguments: one inline box, or a dialog for longer lists.
import { $, $$, escapeHtml, icon } from './dom.js'

const MAX_INLINE_NAME_LENGTH = 9

const isInline = (inputs) =>
  inputs.length === 1 &&
  !inputs[0].type.includes('[') &&
  inputs[0].type !== 'tuple' &&
  inputs[0].name.length <= MAX_INLINE_NAME_LENGTH

/**
 * @param {{name: string, type: string}[]} inputs
 * @param {string[]} args
 * @param {{onChange: (value: string) => void, onSubmit: () => void, onOpen: () => void}} handlers
 */
export function renderInputControls(inputs, args, { onChange, onSubmit, onOpen }) {
  const container = $('#args')
  if (!inputs.length) {
    container.innerHTML = ''
    return
  }
  if (!isInline(inputs)) {
    container.innerHTML = `<button class="outline" id="open-inputs">${icon('SlidersHorizontal')}Inputs</button>`
    $('#open-inputs').onclick = onOpen
    return
  }

  const name = escapeHtml(inputs[0].name)
  const type = escapeHtml(inputs[0].type)
  container.innerHTML = `<label title="${type}">${name}<input id="argument" aria-label="${name} (${type})" spellcheck="false" autocomplete="off" value="${escapeHtml(args[0] || '')}"></label>`
  $('#argument').oninput = ({ target }) => onChange(target.value)
  $('#argument').onkeydown = ({ key }) => {
    if (key === 'Enter') onSubmit()
  }
}

export function inputFormHtml(inputs, args) {
  const fields = inputs.map(({ name, type }, index) => {
    const placeholder = type.includes('[') ? '[10, 20, 30]' : '99'
    const label = escapeHtml(name)
    return `<label class="field">${label} <code>${escapeHtml(type)}</code><input aria-label="${label}" data-arg="${index}" autocomplete="off" spellcheck="false" value="${escapeHtml(args[index] || '')}" placeholder="${placeholder}"></label>`
  })
  return `
    <form id="values">
      <p>Use decimal integers or JSON arrays. Quote integers longer than 15 digits inside arrays.</p>
      ${fields.join('')}
      <div class="modal-actions">
        <button class="outline" type="button" id="cancel-inputs">Cancel</button>
        <button class="primary" type="submit">${icon('Play')}Run code</button>
      </div>
    </form>`
}

export const readInputForm = () => $$('[data-arg]').map(({ value }) => value)

/** Keep the values of parameters that survive an edit, matched by name and type. */
export function carryArguments(nextInputs, inputs, args) {
  return nextInputs.map(({ name, type }) => {
    const index = inputs.findIndex((input) => input.name === name && input.type === type)
    return index < 0 ? '' : args[index]
  })
}
