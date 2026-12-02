import { useEffect, useRef } from 'react'

// The browser handles focus trapping and returns focus to the opener on close.
export default function Modal({ open, titleId, descriptionId, onClose, children }) {
  const modal = useRef(null)

  useEffect(() => {
    const dialog = modal.current
    if (open && !dialog.open) {
      const opener = document.activeElement
      dialog.showModal()
      dialog.querySelector('[data-initial-focus]')?.focus()
      if (opener instanceof HTMLElement && opener !== document.body &&
          !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const from = opener.getBoundingClientRect()
        const to = dialog.getBoundingClientRect()
        dialog.style.transformOrigin = (from.left + from.width / 2 - to.left) + 'px ' +
          (from.top + from.height / 2 - to.top) + 'px'
      } else dialog.style.removeProperty('transform-origin')
    }
    if (!open && dialog.open) dialog.close()
    return () => { if (dialog.open) dialog.close() }
  }, [open])

  return (
    <dialog
      ref={modal}
      className="modal"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={event => { event.preventDefault(); onClose?.() }}
      onClick={event => {
        if (event.target !== event.currentTarget || !onClose) return
        const box = event.currentTarget.getBoundingClientRect()
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onClose()
      }}
    >
      {children}
    </dialog>
  )
}
