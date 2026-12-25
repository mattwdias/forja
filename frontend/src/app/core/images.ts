/** Lê a foto escolhida e reduz para no máximo `maxSide` px (JPEG em data URL) antes de mandar ao servidor. */
export async function readImage(file: File, maxSide: number, quality: number): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height)), canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally { URL.revokeObjectURL(url); }
}

/** O arquivo escolhido num <input type="file">, já liberando o campo para escolher o mesmo de novo. */
export function pickedFile(event: Event): File | null {
  const input = event.target as HTMLInputElement, file = input.files?.[0] ?? null;
  input.value = '';
  return file;
}
