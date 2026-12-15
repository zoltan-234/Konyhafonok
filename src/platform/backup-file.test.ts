import { toBase64 } from './backup-file'

test('base64 nagy fájlon is', () => {
  const big = new Uint8Array(3 * 1024 * 1024).map((_, i) => (i * 31) % 256)
  const b64 = toBase64(big)
  const back = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  expect(back).toEqual(big)
})
