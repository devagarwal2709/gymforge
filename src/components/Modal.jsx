import { useEffect, useRef } from 'react'

// The browser handles focus trapping and returns focus to the opener on close.
export default function Modal({ open, titleId, descriptionId, onClose, children }) {
  const modal = useRef(null)

  useEffect(() => {
    const dialog = modal.current
    if (open && !dialog.open) {
      dialog.showModal()
      dialog.querySelector('[data-initial-focus]')?.focus()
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
