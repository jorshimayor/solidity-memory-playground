// Application entry point: load the recorded data, route between pages and handle global events.
import { closeDialog, isDialogOpen } from './dialog.js'
import { $, $$, icon, setIconButton } from './dom.js'
import { collapseEditor } from './editor.js'
import { renderGasPage, setComparison, updateGasSettings } from './gas-page.js'
import {
  chooseExample,
  goToStep,
  inspect,
  isMenuOpen,
  moveStep,
  pause,
  render,
  runOrPause,
  setMode,
  startPlayground,
  toggleMenu,
} from './playground.js'
import { renderReferencePage } from './reference-page.js'

const THEME_KEY = 'lab-theme'

const pages = {
  playground: { title: 'Solidity Memory Playground', render },
  gas: { title: 'Gas comparison', render: renderGasPage },
  reference: { title: 'Data location reference', render: renderReferencePage },
}

let currentPage

function route() {
  const requested = location.hash.slice(1)
  const page = Object.hasOwn(pages, requested) ? requested : 'playground'
  if (page !== currentPage) {
    pause()
    collapseEditor()
    toggleMenu(false)
  }
  currentPage = page

  for (const link of $$('nav a')) {
    const isSelected = link.dataset.page === page
    link.classList.toggle('active', isSelected)
    if (isSelected) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
    $('#' + link.dataset.page).hidden = !isSelected
  }
  pages[page].render()
  document.title = `${pages[page].title} · Solidity Lab`
  scrollTo(0, 0)
}

function renderThemeButton() {
  const isLight = document.documentElement.dataset.theme === 'light'
  setIconButton(
    $('#theme'),
    isLight ? 'Moon' : 'Sun',
    isLight ? 'Use dark theme' : 'Use light theme',
  )
}

function toggleTheme() {
  const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Storage can be blocked. The theme still applies until the page reloads.
  }
  renderThemeButton()
}

function openExample(id) {
  closeDialog()
  collapseEditor()
  chooseExample(id)
  if (location.hash === '#playground') scrollTo(0, 0)
  else location.hash = 'playground'
}

/** Buttons inside rendered markup declare their action in a data attribute. */
function handleClick({ target }) {
  if (!target.closest('.example-picker')) toggleMenu(false)
  const button = target.closest('button')
  if (!button || button.disabled) return

  const {
    id,
    mode,
    location: dataLocation,
    index,
    size,
    opt,
    try: exampleId,
    compare,
  } = button.dataset
  if (id) {
    chooseExample(id)
    $('#choose').focus()
  }
  if (mode) setMode(mode)
  if (dataLocation) inspect(dataLocation)
  if (index !== undefined) {
    goToStep(Number(index))
    $('#progress [aria-current]')?.focus({ preventScroll: true })
  }
  if (size || opt) updateGasSettings({ size, opt })
  if (compare !== undefined) {
    closeDialog()
    location.hash = 'gas'
  }
  if (exampleId) openExample(exampleId)
}

function handleKeydown(event) {
  if (isDialogOpen()) return
  if (event.key === 'Escape') {
    if (isMenuOpen()) {
      toggleMenu(false)
      $('#choose').focus()
    } else {
      collapseEditor()
    }
  }
  if (currentPage !== 'playground') return
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault()
    runOrPause()
    return
  }
  if (event.target.matches('input,textarea') || isMenuOpen()) return
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    moveStep(event.key === 'ArrowLeft' ? -1 : 1)
  }
}

async function start() {
  for (const element of $$('[data-icon]')) element.outerHTML = icon(element.dataset.icon)
  renderThemeButton()

  const response = await fetch('./fixtures.json')
  const { examples, comparison } = await response.json()
  setComparison(comparison)
  startPlayground(examples)

  $('#theme').onclick = toggleTheme
  document.addEventListener('click', handleClick)
  document.addEventListener('keydown', handleKeydown)
  addEventListener('hashchange', route)
  route()
}

start().catch((error) => {
  $('#exp').textContent = 'Unable to initialize the playground. ' + error.message
})
