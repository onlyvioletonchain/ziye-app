const AVATAR_SIZE = 160;
const AVATAR_SOFT_LIMIT = 60000;

export class AvatarImageError extends Error {
  constructor() {
    super("invalid-image");
    this.name = "AvatarImageError";
  }
}

function loadImage(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      if (!image.naturalWidth || !image.naturalHeight) {
        reject(new AvatarImageError());
        return;
      }
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new AvatarImageError());
    };
    image.src = url;
  });
}

function encodeCanvas(canvas: HTMLCanvasElement, type: string, quality: number) {
  return canvas.toDataURL(type, quality);
}

export async function prepareAvatar(file: File) {
  if (!file || !file.type.startsWith("image/") || file.type === "image/svg+xml") {
    throw new AvatarImageError();
  }
  let image: HTMLImageElement;
  try {
    image = await loadImage(file);
  } catch {
    throw new AvatarImageError();
  }

  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new AvatarImageError();

  const side = Math.min(image.naturalWidth, image.naturalHeight);
  const sx = (image.naturalWidth - side) / 2;
  const sy = (image.naturalHeight - side) / 2;
  context.drawImage(image, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);

  let dataUrl = encodeCanvas(canvas, "image/webp", 0.82);
  let mime = "image/webp";
  if (!dataUrl.startsWith("data:image/webp")) {
    dataUrl = encodeCanvas(canvas, "image/jpeg", 0.82);
    mime = "image/jpeg";
  }
  if (dataUrl.length > AVATAR_SOFT_LIMIT) {
    dataUrl = encodeCanvas(canvas, mime, 0.65);
  }
  if (!dataUrl.startsWith(`data:${mime}`) || dataUrl.length > 65536) {
    throw new AvatarImageError();
  }
  return dataUrl;
}
