import {
  Activity,
  Binary,
  Blocks,
  BookMarked,
  BookOpen,
  BookOpenText,
  Box,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  CodeXml,
  Copy,
  Cpu,
  Database,
  Dot,
  FileCode2,
  Fuel,
  GraduationCap,
  Info,
  LayoutGrid,
  Link2,
  LoaderCircle,
  LockKeyhole,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  PencilLine,
  Play,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  StepForward,
  Sun,
  TriangleAlert,
  X,
} from 'lucide'

const icons = {
  Activity,
  Binary,
  Blocks,
  BookMarked,
  BookOpen,
  BookOpenText,
  Box,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  CodeXml,
  Copy,
  Cpu,
  Database,
  Dot,
  FileCode2,
  Fuel,
  GraduationCap,
  Info,
  LayoutGrid,
  Link2,
  LoaderCircle,
  LockKeyhole,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  PencilLine,
  Play,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  StepForward,
  Sun,
  TriangleAlert,
  X,
}

const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export const $ = (selector) => document.querySelector(selector)
export const $$ = (selector) => [...document.querySelectorAll(selector)]

/** Escape text before placing it in markup. Source code, inputs and errors all come from users. */
export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => HTML_ENTITIES[char])

/** Escape text, then turn `backticks` into code elements. */
export const richText = (text) => escapeHtml(text).replace(/`([^`]+)`/g, '<code>$1</code>')

export const formatNumber = (value) => Number(value).toLocaleString('en-US')
export const toHex = (value, digits = 2) => '0x' + BigInt(value).toString(16).padStart(digits, '0')
export const capitalize = (text) => text[0].toUpperCase() + text.slice(1)

export function icon(name) {
  const shapes = icons[name].map(([tag, attributes]) => {
    const pairs = Object.entries(attributes).map(([key, value]) => `${key}="${value}"`)
    return `<${tag} ${pairs.join(' ')}/>`
  })
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${shapes.join('')}</svg>`
}

/** Label an icon-only button for pointer and screen-reader users. */
export function setIconButton(button, iconName, label) {
  button.innerHTML = icon(iconName)
  button.title = label
  button.setAttribute('aria-label', label)
}
