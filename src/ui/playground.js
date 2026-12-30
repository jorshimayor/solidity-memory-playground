// The playground page: example selection, compilation, playback and rendering.
import { CompilerClient } from './compiler-client.js'
import { compilerDetails, measurementDetails, quickGuide } from './content.js'
import { bindDialog, closeDialog, openDialog, showToast } from './dialog.js'
import { $, $$, capitalize, escapeHtml, formatNumber, icon, richText } from './dom.js'
import { bindEditor, collapseEditor, getSource, isExpanded, markLine, setSource } from './editor.js'
import { carryArguments, inputFormHtml, readInputForm, renderInputControls } from './inputs.js'
import { inspectionHtml, rawHtml, visualHtml } from './visualizer.js'

const NARROW_LAYOUT_WIDTH = 900
const VISIBLE_STEPS = 9
const STEPS_BEFORE_CURRENT = 4

// Long traces play faster, within limits that keep each step readable.
const PLAYBACK = { total: 3800, shortest: 370, longest: 950, firstStep: 650, resume: 120 }

const FOLLOW_UPS = {
  copy: '<button class="follow" data-try="storage">Try a storage reference</button>',
  storage: '<button class="follow" data-try="copy">Try a memory copy</button>',
  calldata: '<button class="follow" data-compare>Compare gas costs</button>',
  decode: '<button class="follow" data-compare>Compare gas costs</button>',
}

const compiler = new CompilerClient()
const drafts = new Map()
let examples = []
let example
let playbackTimer

const state = {
  trace: undefined,
  step: 0,
  inputs: [],
  args: [],
  mode: 'visual',
  /** @type {'stopped' | 'playing' | 'paused'} */
  playback: 'stopped',
  /** The source or arguments no longer match the trace. */
  dirty: false,
  problem: '',
  needsInputs: false,
}

const currentStep = () => state.trace.steps[state.step]
const lastStep = () => state.trace.steps.length - 1
const isNarrow = () => innerWidth < NARROW_LAYOUT_WIDTH
const isTraceHidden = () => state.dirty || compiler.isBusy || Boolean(state.problem)

/* Rendering */

function renderControls() {
  const { isBusy } = compiler
  const [runIcon, runLabel] = isBusy
    ? ['LoaderCircle', 'Running']
    : { playing: ['Pause', 'Pause'], paused: ['Play', 'Resume'], stopped: ['Play', 'Run code'] }[
        state.playback
      ]
  $('#run').disabled = isBusy
  $('#run').innerHTML = icon(runIcon) + runLabel

  $('#step').disabled = isBusy
  if (state.dirty) $('#step').title = 'Compile and start stepping'
  else $('#step').title = state.step === lastStep() ? 'Start from the first step' : 'Next step'
}

/** What to show in place of a trace that is missing, out of date or being produced. */
function describePlaceholder() {
  if (compiler.isBusy) {
    const isLoading = compiler.phase === 'loading'
    return {
      iconName: 'LoaderCircle',
      title: isLoading ? 'Downloading the compiler…' : 'Compiling and running locally…',
      note: isLoading
        ? 'About 7 MB, on the first run only. The seven examples work without it.'
        : 'The compiler and EVM are running in your browser.',
      progress: 'Running…',
      explanation: 'Measuring execution gas on a fresh local contract.',
    }
  }
  if (state.problem) {
    return {
      iconName: 'TriangleAlert',
      title: 'Check your code or inputs',
      note: 'See the execution trace for details.',
      progress: 'Error',
      explanation: `<pre>${escapeHtml(state.problem)}</pre>`,
    }
  }
  return {
    iconName: 'PencilLine',
    title: state.needsInputs ? 'Enter function inputs' : 'Code or inputs changed',
    note: 'Run or step through the updated example to see its state.',
    progress: 'Awaiting run',
    explanation: 'Run your changes with the button above or press Ctrl / ⌘ + Enter.',
  }
}

function renderPlaceholder() {
  const errorLine = Number(state.problem.match(/Playground\.sol:(\d+):/)?.[1] ?? 0)
  markLine(errorLine, errorLine > 0)

  const { iconName, title, note, progress, explanation } = describePlaceholder()
  const html = `<div class="idle">${icon(iconName)}<h3>${title}</h3><p>${note}</p></div>`
  // Replacing identical markup would restart the spinner's animation.
  if ($('#graph').innerHTML !== html) $('#graph').innerHTML = html
  $('#progress').textContent = progress
  $('#gas-val').textContent = '—'
  $('#exp').innerHTML = explanation
}

function progressHtml() {
  const { step, trace } = state
  const count = trace.steps.length
  const first = Math.max(0, Math.min(step - STEPS_BEFORE_CURRENT, count - VISIBLE_STEPS))
  const markers = trace.steps.slice(first, first + VISIBLE_STEPS).map(({ title }, offset) => {
    const index = first + offset
    const label = escapeHtml(title)
    const className = index <= step ? 'done' : ''
    const current = index === step ? 'aria-current="step"' : ''
    return `<button class="${className}" data-index="${index}" aria-label="Step ${index + 1} · ${label}" title="${label}" ${current}></button>`
  })
  return `
    <button class="icon" aria-label="Previous step" data-index="${step - 1}" ${step ? '' : 'disabled'}>${icon('ChevronLeft')}</button>
    <span>Step ${step + 1} of ${count}</span>
    <div class="meter">${markers.join('')}</div>
    <button class="icon" aria-label="Next step" data-index="${step + 1}" ${step === count - 1 ? 'disabled' : ''}>${icon('ChevronRight')}</button>`
}

function explanationHtml({ line, title, note }) {
  const isLast = state.step === lastStep()
  const result = isLast ? `<strong class="result">${escapeHtml(title)}</strong> ` : ''
  const followUp = isLast ? (FOLLOW_UPS[example.id] ?? '') : ''
  return `<span class="line-tag">Line ${line}</span><p>${result}${richText(note)}</p>${followUp}`
}

function renderStep() {
  const step = currentStep()
  const previous = state.trace.steps[state.step - 1]
  markLine(step.line)
  $('#graph').innerHTML =
    state.mode === 'visual' ? visualHtml(step, previous) : rawHtml(step, state.trace.call)
  $('#progress').innerHTML = progressHtml()
  $('#gas-val').textContent = formatNumber(step.gas)
  $('#exp').innerHTML = explanationHtml(step)
}

export function render() {
  renderControls()
  for (const button of $$('[data-mode]')) {
    button.setAttribute('aria-pressed', String(state.mode === button.dataset.mode))
  }
  if (isTraceHidden()) renderPlaceholder()
  else renderStep()
}

/* Playback */

export function pause({ canResume = false } = {}) {
  clearTimeout(playbackTimer)
  state.playback = canResume ? 'paused' : 'stopped'
  if (state.trace) renderControls()
}

function play({ resume = false } = {}) {
  const delay = Math.max(
    PLAYBACK.shortest,
    Math.min(PLAYBACK.longest, PLAYBACK.total / state.trace.steps.length),
  )
  const advance = () => {
    if (state.playback !== 'playing') return
    if (state.step < lastStep()) state.step++
    if (state.step >= lastStep()) state.playback = 'stopped'
    render()
    if (state.playback === 'playing') playbackTimer = setTimeout(advance, delay)
  }

  state.playback = 'playing'
  if (!resume) state.step = 0
  render()
  playbackTimer = setTimeout(advance, resume ? PLAYBACK.resume : PLAYBACK.firstStep)
}

export function goToStep(index) {
  pause()
  if (isTraceHidden()) return
  state.step = Math.max(0, Math.min(lastStep(), index))
  render()
}

export const moveStep = (change) => goToStep(state.step + change)

/* Compilation */

/** Stop playback before a dialog covers the trace. */
function showDialog(title, html) {
  pause()
  openDialog(title, html)
}

function showInputControls() {
  renderInputControls(state.inputs, state.args, {
    onChange(value) {
      state.args[0] = value
      invalidate()
    },
    onSubmit: runOrPause,
    onOpen: editInputs,
  })
}

function editInputs() {
  showDialog('Function inputs', inputFormHtml(state.inputs, state.args))
  $('#cancel-inputs').onclick = closeDialog
  $('#values').onsubmit = (event) => {
    event.preventDefault()
    state.args = readInputForm()
    closeDialog()
    showInputControls()
    invalidate()
    runOrPause()
  }
}

/** Mark the trace as out of date after an edit. */
function invalidate() {
  pause()
  compiler.cancel()
  Object.assign(state, { problem: '', dirty: true, needsInputs: false })
  render()
}

function showProblem(message) {
  Object.assign(state, { problem: message, dirty: true })
  render()
  if (isExpanded()) {
    showDialog('Execution error', `<pre class="errbox">${escapeHtml(message)}</pre>`)
  } else if (isNarrow()) {
    $('#exp').scrollIntoView({ block: 'nearest' })
  }
}

function requestInputs(inputs) {
  const args = carryArguments(inputs, state.inputs, state.args)
  Object.assign(state, { inputs, args, needsInputs: true, dirty: true })
  showInputControls()
  render()
  editInputs()
}

function showTrace(trace, autoplay) {
  const { inputs } = trace
  const args = inputs.length ? state.args : []
  Object.assign(state, { trace, inputs, args, dirty: false, problem: '', step: 0 })
  showInputControls()
  collapseEditor()
  if (isNarrow()) {
    $('.visualizer').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  if (autoplay) play()
  else render()
}

async function compileAndRun({ autoplay }) {
  if (compiler.isBusy) return
  Object.assign(state, { problem: '', needsInputs: false })
  const request = {
    source: getSource(),
    args: state.args,
    signature: JSON.stringify(state.inputs),
  }
  const pending = compiler.run(request, render)
  render()

  const result = await pending
  if (!result) return
  if (result.error) showProblem(result.error)
  else if (result.inputs) requestInputs(result.inputs)
  else showTrace(result.trace, autoplay)
}

/** The Run button also pauses and resumes playback. */
export function runOrPause() {
  if (state.playback === 'playing') pause({ canResume: true })
  else if (state.playback === 'paused' && !state.dirty) play({ resume: true })
  else compileAndRun({ autoplay: true })
}

/** The Step button compiles first if the trace is out of date, and wraps at the end. */
function stepOrCompile() {
  if (isTraceHidden()) compileAndRun({ autoplay: false })
  else goToStep(state.step === lastStep() ? 0 : state.step + 1)
}

/* Examples */

export const isMenuOpen = () => !$('#examples').hidden

export function toggleMenu(open) {
  $('#examples').hidden = !open
  $('#choose').setAttribute('aria-expanded', String(open))
  if (open) $('#examples .selected')?.focus({ preventScroll: true })
}

function saveDraft() {
  const { trace, inputs, args, step, dirty, problem } = state
  drafts.set(example.id, {
    source: getSource(),
    values: { trace, inputs, args: [...args], step, dirty, problem },
  })
}

function renderMenu() {
  $('#example-name').textContent = example.title
  $('#examples').innerHTML = examples
    .map(({ id, title, hint }) => {
      const isSelected = id === example.id
      return `<button data-id="${id}" class="${isSelected ? 'selected' : ''}"><span>${title}<small>${hint}</small></span>${isSelected ? icon('Check') : ''}</button>`
    })
    .join('')
}

/** Open an example, restoring any unsaved edits unless `reset` discards them. */
export function chooseExample(id, { reset = false } = {}) {
  toggleMenu(false)
  pause()
  compiler.cancel()
  if (reset) drafts.delete(id)
  else if (example) saveDraft()

  example = examples.find((item) => item.id === id)
  const draft = drafts.get(id)
  Object.assign(
    state,
    { needsInputs: false },
    draft?.values ?? {
      trace: example.trace,
      inputs: example.trace.inputs,
      args: [...example.args],
      step: reset ? 0 : example.focus,
      dirty: false,
      problem: '',
    },
  )
  setSource(draft?.source ?? example.code)
  renderMenu()
  showInputControls()
  render()
}

/* Dialogs and events */

export function setMode(mode) {
  state.mode = mode
  render()
}

export function inspect(location) {
  showDialog(capitalize(location), inspectionHtml(location, state.trace, state.step))
}

function showCompilerDetails() {
  showDialog(
    'Compiler and local EVM',
    `${compilerDetails}
    <p>The playground uses a fixed compiler configuration to keep the source trace readable. The gas comparison also includes optimized builds.</p>
    ${measurementDetails}
    <p class="fine"><a href="./notices.txt" target="_blank" rel="noopener">Open-source notices</a></p>`,
  )
}

function showGasDetails() {
  const reading = state.dirty
    ? ''
    : `<h3>${formatNumber(currentStep().gas)} gas through step ${state.step + 1} of ${state.trace.steps.length}</h3>`
  showDialog(
    'Measured execution gas',
    `${reading}${measurementDetails}${compilerDetails}
    <div class="modal-actions"><button class="outline" data-compare>Compare gas costs</button></div>`,
  )
}

function moveMenuFocus(event) {
  if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
  event.preventDefault()
  const buttons = $$('#examples button')
  const change = event.key === 'ArrowDown' ? 1 : -1
  const index = buttons.indexOf(document.activeElement) + change
  buttons[(index + buttons.length) % buttons.length].focus()
}

/** Load the recorded examples and connect the page's controls. */
export function startPlayground(recordedExamples) {
  examples = recordedExamples
  bindDialog()
  bindEditor(invalidate)

  $('#run').onclick = runOrPause
  $('#step').onclick = stepOrCompile
  $('#reset').onclick = () => {
    chooseExample(example.id, { reset: true })
    showToast('Example reset')
  }
  $('#choose').onclick = () => toggleMenu(!isMenuOpen())
  $('#choose').onkeydown = (event) => {
    if (event.key !== 'ArrowDown') return
    event.preventDefault()
    toggleMenu(true)
  }
  $('#examples').onkeydown = moveMenuFocus
  $('#guide').onclick = () => showDialog('Quick guide', quickGuide)
  $('#compiler').onclick = $('#local').onclick = showCompilerDetails
  $('#gas-info').onclick = showGasDetails

  chooseExample(examples[0].id)
}
