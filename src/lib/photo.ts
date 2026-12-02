/** Foto de perfil: recorta no meio (quadrada), diminui e vira texto (data URL) para sincronizar junto com os ajustes. */

const SIZE = 256
export const MAX_PHOTO_CHARS = 200_000

export const isPhoto = (s: unknown): s is string =>
  typeof s === 'string' &&
  /^data:image\/(jpeg|png|webp);base64,/.test(s) &&
  s.length <= MAX_PHOTO_CHARS

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Não deu para abrir essa imagem. Tente uma foto JPG ou PNG.'))
    }
    img.src = url
  })
}

export async function resizePhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Escolha uma imagem.')
  const img = await loadImage(file)
  const side = Math.min(img.naturalWidth, img.naturalHeight)
  const sx = (img.naturalWidth - side) / 2
  const sy = (img.naturalHeight - side) / 2
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Não deu para preparar a foto.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, sx, sy, side, side, 0, 0, SIZE, SIZE)
  for (const q of [0.85, 0.7, 0.55]) {
    const out = canvas.toDataURL('image/jpeg', q)
    if (out.length <= MAX_PHOTO_CHARS) return out
  }
  throw new Error('A foto ficou grande demais. Tente outra.')
}
