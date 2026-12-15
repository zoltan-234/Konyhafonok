// A telefon vissza gombja: a legutóbb megnyitott ablak zárul be először.
const stack: (() => void)[] = []

export function onBack(fn: () => void): () => void {
  stack.push(fn)
  return () => {
    const i = stack.lastIndexOf(fn)
    if (i >= 0) stack.splice(i, 1)
  }
}

/** true, ha valami kezelte (pl. bezárt egy ablakot). */
export function handleBack(): boolean {
  const fn = stack[stack.length - 1]
  if (!fn) return false
  fn()
  return true
}
