// Files in and out: download, share and pick. Inside the Android app the work goes to the native bridge.

const bridge = () => window.AndroidShell;

const toBase64 = blob =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export async function saveFile(name, content, type) {
  const blob = new Blob([content], { type });
  if (bridge()) {
    bridge().saveFile(name, type, await toBase64(blob));
    return;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Opens the share sheet of the device; where there is none, downloads. Returns 'shared', 'cancelled' or 'saved'. */
export async function shareFile(name, content, type, text = '') {
  if (bridge()) {
    bridge().shareFile(name, type, await toBase64(new Blob([content], { type })), text);
    return 'shared';
  }
  const file = new File([content], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
    }
  }
  await saveFile(name, content, type);
  return 'saved';
}

/** Opens WhatsApp with the text ready; the person chooses who receives it unless there is a phone number. */
export function whatsappLink(text, phone = '') {
  const digits = phone.replace(/\D/g, '');
  const number = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Photo from the camera or gallery as a JPEG no larger than `maxSide`. Redrawing also drops the GPS of the photo. */
export async function photoToJpeg(file, maxSide = 1280, quality = 0.72) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      blob => (blob ? resolve(blob) : reject(new Error('Photo could not be converted'))),
      'image/jpeg',
      quality
    )
  );
}
