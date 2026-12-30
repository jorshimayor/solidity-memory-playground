// The Solidity editor: a transparent textarea over a highlighted copy of its text.
import { showToast } from './dialog.js'
import { $, $$, icon, setIconButton } from './dom.js'
import { highlightSolidity } from './highlight.js'

const INDENT = '    '
const COPY_FEEDBACK_DURATION = 1500
const LINES_ABOVE_ACTIVE = 3

const input = $('#code')
const panel = $('.editor')
const lineBar = $('#linebar')

export const getSource = () => input.value
export const isExpanded = () => panel.classList.contains('big')

/** Keep the highlighted text, line numbers and line marker aligned with the textarea. */
function syncScroll() {
  const { scrollLeft, scrollTop } = input
  const line = Number(lineBar.dataset.line || 1)
  $('#highlight').style.transform = `translate(${-scrollLeft}px,${-scrollTop}px)`
  $('#lines').style.transform = `translateY(${-scrollTop}px)`
  lineBar.style.transform = `translateY(calc(${line - 1} * var(--lh) - ${scrollTop}px))`
}

function paint() {
  const lineCount = input.value.split('\n').length
  $('#highlight').innerHTML = highlightSolidity(input.value) + '\n'
  $('#lines').innerHTML = Array.from({ length: lineCount }, (_, i) => `<span>${i + 1}</span>`).join(
    '',
  )
  syncScroll()
}

export function setSource(source) {
  input.value = source
  input.scrollTop = input.scrollLeft = 0
  paint()
}

function scrollToLine(line) {
  const style = getComputedStyle(input)
  const lineHeight = parseFloat(style.lineHeight)
  const top = (line - 1) * lineHeight + parseFloat(style.paddingTop)
  const isVisible =
    top >= input.scrollTop && top + lineHeight <= input.scrollTop + input.clientHeight
  if (!isVisible) input.scrollTop = Math.max(0, top - LINES_ABOVE_ACTIVE * lineHeight)
}

/** Highlight a line, or clear the marker when `line` is 0. */
export function markLine(line, isError = false) {
  lineBar.hidden = !line
  lineBar.dataset.line = line || 1
  lineBar.classList.toggle('err', isError)
  $$('#lines .hot').forEach((element) => element.classList.remove('hot'))
  if (line) {
    $('#lines').children[line - 1]?.classList.add('hot')
    scrollToLine(line)
  }
  syncScroll()
}

function toggleExpanded() {
  const expanded = panel.classList.toggle('big')
  setIconButton(
    $('#expand'),
    expanded ? 'Minimize2' : 'Maximize2',
    expanded ? 'Restore split view' : 'Expand editor',
  )
  syncScroll()
}

export function collapseEditor() {
  if (isExpanded()) toggleExpanded()
}

async function copySource() {
  try {
    await navigator.clipboard.writeText(input.value)
  } catch {
    // The Clipboard API needs a secure context and permission. Fall back to a selection.
    input.focus()
    input.select()
    if (!document.execCommand('copy')) {
      showToast('Code selected. Press Ctrl / ⌘ + C to copy.')
      return
    }
  }
  $('#copy').innerHTML = icon('Check')
  showToast('Code copied')
  setTimeout(() => ($('#copy').innerHTML = icon('Copy')), COPY_FEEDBACK_DURATION)
}

/** @param {() => void} onEdit Called after each change to the source. */
export function bindEditor(onEdit) {
  const handleInput = () => {
    paint()
    onEdit()
  }
  input.oninput = handleInput
  input.onscroll = syncScroll
  input.onkeydown = (event) => {
    if (event.key !== 'Tab' || event.shiftKey) return
    event.preventDefault()
    // execCommand is deprecated, but it is the only insertion that keeps the undo history.
    if (!document.execCommand('insertText', false, INDENT)) {
      input.setRangeText(INDENT, input.selectionStart, input.selectionEnd, 'end')
      handleInput()
    }
  }
  $('#copy').onclick = copySource
  $('#expand').onclick = toggleExpanded
  addEventListener('resize', syncScroll)
}
