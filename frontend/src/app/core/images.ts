/** Desenha a imagem reduzida para no máximo `maxSide` px, com fundo branco no lugar da transparência. */
function shrink(image: HTMLImageElement | ImageBitmap, maxSide: number): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height)), canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Lê a foto escolhida e reduz para no máximo `maxSide` px (JPEG em data URL) antes de mandar ao servidor. */
export async function readImage(file: File, maxSide: number, quality: number): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return shrink(image, maxSide).toDataURL('image/jpeg', quality);
  } finally { URL.revokeObjectURL(url); }
}

const LIGHT_ENOUGH = 450 * 1024;
/** Fotos e prints ficam leves antes de subir. Se não der para reduzir, sobe o arquivo como está. */
export async function lightPhoto(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp|bmp)$/.test(file.type) || file.size < LIGHT_ENOUGH) return file;
  try {
    const canvas = shrink(await createImageBitmap(file), 1800);
    const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.85));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}

/** Os arquivos escolhidos num <input type="file">, já liberando o campo para escolher os mesmos de novo. */
export function pickedFiles(event: Event): File[] {
  const input = event.target as HTMLInputElement, files = [...input.files ?? []];
  input.value = '';
  return files;
}
export const pickedFile = (event: Event): File | null => pickedFiles(event)[0] ?? null;
