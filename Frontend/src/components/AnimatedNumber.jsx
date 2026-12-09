import { useEffect, useRef, useState } from 'react'

export default function AnimatedNumber({ value, formatter }) {
  const target = Number(value || 0)
  const [display, setDisplay] = useState(target)
  const previousRef = useRef(target)

  useEffect(() => {
    const start = previousRef.current
    const diff = target - start
    if (diff === 0) return undefined

    const duration = 520
    const startTime = performance.now()
    let frameId

    function step(now) {
      const elapsed = now - startTime
      const progress = Math.min(1, elapsed / duration)
      const eased = 1 - ((1 - progress) ** 3)
      setDisplay(start + (diff * eased))
      if (progress < 1) {
        frameId = requestAnimationFrame(step)
      } else {
        previousRef.current = target
        setDisplay(target)
      }
    }

    frameId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frameId)
  }, [target])

  return <span>{formatter ? formatter(display) : Math.round(display)}</span>
}
