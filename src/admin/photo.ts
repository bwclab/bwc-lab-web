// 올릴 그림을 알맞은 크기로 줄인다.

/** 올릴 수 있는 형식과 파일의 확장자 */
export const KINDS = new Map([['image/png', 'png'], ['image/jpeg', 'jpg'], ['image/webp', 'webp'], ['image/gif', 'gif'], ['image/svg+xml', 'svg']]);
/** 사진 저장소가 받는 크기 */
export const HEAVY = 10 * 1024 * 1024;

const sizeOf = async (file: Blob) => {
  const pic = new Image(), url = URL.createObjectURL(file);
  try {
    pic.src = url;
    await pic.decode();
    return { w: pic.naturalWidth, h: pic.naturalHeight };
  } catch { return { w: 0, h: 0 }; } finally { URL.revokeObjectURL(url); }
};

/** 파일의 이름은 믿지 않고 안을 본다. bare: 찍은 곳 등을 적은 것(EXIF, XMP)이 없는 PNG나 WebP */
const peek = async (file: Blob) => {
  const bytes = new Uint8Array(await file.arrayBuffer()), view = new DataView(bytes.buffer);
  const text = (at: number, n: number) => String.fromCharCode(...bytes.subarray(at, at + n));
  const png = text(0, 4) === '\x89PNG', webp = text(0, 4) === 'RIFF' && text(8, 4) === 'WEBP';
  const type = text(0, 3) === '\xff\xd8\xff' ? 'image/jpeg' : text(0, 4) === 'GIF8' ? 'image/gif' : png ? 'image/png' : webp ? 'image/webp' : file.type;
  let bare = png || webp;
  // 두 형식 모두 이름과 길이가 붙은 조각이 이어진다
  for (let at = png ? 8 : 12; bare && at + 8 <= bytes.length;) {
    const name = text(png ? at + 4 : at, 4), size = view.getUint32(png ? at : at + 4, webp);
    // PNG에는 제목을 붙인 글로 적는 도구도 있다
    bare = !/^(eXIf|EXIF|XMP )$/.test(name) && !(/^(tEXt|zTXt|iTXt)$/.test(name) && /^(XML:com\.adobe\.xmp|Raw profile type (?!ic)|exif:)/i.test(text(at + 8, 24)));
    at += png ? size + 12 : size + 8 + size % 2;
  }
  return { type, bare };
};

/** most: 긴 변의 픽셀. JPEG와 무엇이 적힌 그림은 작아도 다시 그린다: 카메라가 적어 둔 것(찍은 곳 등)이 사이트에 나가지 않게 */
export const fit = async (file: Blob, most: number): Promise<{ blob: Blob; w: number; h: number }> => {
  const { type, bare } = await peek(file);
  if (!/^image\/(png|jpeg|webp)$/.test(type)) return { blob: file, ...(await sizeOf(file)) };
  const pic = await createImageBitmap(file), k = Math.min(1, most / Math.max(pic.width, pic.height));
  const [w, h] = [pic.width, pic.height].map((n) => Math.max(1, Math.round(n * k))) as [number, number];
  if (k === 1 && bare) return { blob: file, w, h };
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  canvas.getContext('2d')?.drawImage(pic, 0, 0, w, h);
  pic.close();
  // 그 형식으로 만들지 못하는 브라우저는 PNG를 준다
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.9));
  if (!blob) throw new Error('canvas');
  return { blob, w, h };
};
