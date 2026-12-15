const RE = /(másfél|fél|\d+(?:,\d+)?)(?:\s*[-–]\s*\d+(?:,\d+)?)?\s*(perc|óra|órá)/gi

/** Időtartamok a lépés szövegében, percben, ismétlés nélkül; „30-40 perc” esetén a rövidebb. */
export function stepTimes(text: string): number[] {
  const out: number[] = []
  for (const m of text.matchAll(RE)) {
    const w = m[1].toLowerCase()
    const n = w === 'fél' ? 0.5 : w === 'másfél' ? 1.5 : parseFloat(w.replace(',', '.'))
    const min = m[2].toLowerCase().startsWith('ó') ? n * 60 : n
    if (min > 0 && min <= 1440 && !out.includes(min)) out.push(min)
  }
  return out
}
