import { fetchPage } from './web'

const get = vi.hoisted(() => vi.fn(async () => ({ status: 200, data: '<html></html>', headers: {}, url: '' })))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true }, CapacitorHttp: { get } }))

test('telefonon a letöltésnek van időkorlátja, nem pörög a végtelenségig', async () => {
  await fetchPage('https://pelda.hu/recept')
  expect(get).toHaveBeenCalledWith(expect.objectContaining({ connectTimeout: 15000, readTimeout: 15000 }))
})
