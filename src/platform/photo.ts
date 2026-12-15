/** Arányos kicsinyítés úgy, hogy a hosszabbik oldal legfeljebb max legyen; nagyítani nem nagyít. */
export function fitSize(w: number, h: number, max = 1600): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h))
  return { w: Math.round(w * k), h: Math.round(h * k) }
}

/** A kiválasztott képet legfeljebb max px-re kicsinyíti, JPEG-be (kb. 300 KB). */
export async function resizeImage(file: Blob, max = 1600, quality = 0.8): Promise<Blob> {
  const img = await createImageBitmap(file)
  const { w, h } = fitSize(img.width, img.height, max)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(img, 0, 0, w, h)
  img.close()
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('a képet nem sikerült átalakítani'))), 'image/jpeg', quality))
}

/**
 * Telefonon: a rendszer választója (fénykép készítése vagy galéria), kicsinyítve.
 * Ha a felhasználó megszakítja, null, üzenet nélkül; más hibánál dob.
 */
export async function takePhoto(): Promise<Blob | null> {
  const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera')
  let path: string | undefined
  try {
    const p = await Camera.getPhoto({
      source: CameraSource.Prompt, resultType: CameraResultType.Uri, quality: 80,
      promptLabelHeader: 'Fotó', promptLabelPhoto: 'Galériából', promptLabelPicture: 'Fénykép készítése', promptLabelCancel: 'Mégse',
    })
    path = p.webPath
  } catch {
    return null
  }
  if (!path) return null
  return resizeImage(await (await fetch(path)).blob())
}
