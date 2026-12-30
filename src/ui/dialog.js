import { $ } from './dom.js'

const TOAST_DURATION = 2400

const modal = $('#modal')
let toastTimer

export const isDialogOpen = () => modal.open
export const closeDialog = () => modal.close()

export function openDialog(title, html) {
  $('#dialog-title').textContent = title
  $('#contents').innerHTML = html
  if (!modal.open) modal.showModal()
  $('#contents').scrollTop = 0
}

export function showToast(message) {
  clearTimeout(toastTimer)
  $('#toast').textContent = message
  $('#toast').classList.add('show')
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), TOAST_DURATION)
}

export function bindDialog() {
  $('#close').onclick = closeDialog
  modal.onpointerdown = ({ target, clientX, clientY }) => {
    const { left, right, top, bottom } = modal.getBoundingClientRect()
    const isOutside = clientX < left || clientX > right || clientY < top || clientY > bottom
    if (target === modal && isOutside) closeDialog()
  }
}
