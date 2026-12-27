/** Bounded pointer motion: no global listener, no animation loop, no touch tracking. */
export function stickerOffset(x: number, y: number, width: number, height: number) {
  const axis = (value: number, size: number) =>
    Number.isFinite(value) && Number.isFinite(size) && size > 0 ? Math.max(-1, Math.min(1, value / size * 2 - 1)) : 0
  const horizontal = axis(x, width)
  const vertical = axis(y, height)
  return { x: horizontal * 8, y: vertical * 8, rotate: horizontal * 5 }
}

export function createStickerMotion() {
  let frame = 0
  let element: HTMLElement | null = null
  const reset = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    if (element) {
      element.style.removeProperty('--sticker-x')
      element.style.removeProperty('--sticker-y')
      element.style.removeProperty('--sticker-rotate')
    }
    element = null
  }
  const move = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return
    const target = event.currentTarget
    if (!(target instanceof HTMLElement)) return
    if (element !== target) reset()
    element = target
    if (frame) cancelAnimationFrame(frame)
    const { clientX, clientY } = event
    frame = requestAnimationFrame(() => {
      frame = 0
      const rect = target.getBoundingClientRect()
      const offset = stickerOffset(clientX - rect.left, clientY - rect.top, rect.width, rect.height)
      target.style.setProperty('--sticker-x', offset.x + 'px')
      target.style.setProperty('--sticker-y', offset.y + 'px')
      target.style.setProperty('--sticker-rotate', offset.rotate + 'deg')
    })
  }
  return { move, reset }
}
