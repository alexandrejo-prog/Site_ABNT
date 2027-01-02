/**
 * Leitura de dimensões intrínsecas (pixels) de PNG/JPEG/GIF a partir dos
 * bytes, sem dependências externas.
 *
 * Motivo: imagens importadas de DOCX nem sempre trazem `width`/`height`
 * preenchidos (o `wp:extent` original nem sempre é preservado). Sem a
 * proporção original, o exportador recorre a um fallback paisagem e DISTORCE a
 * ilustração — o que viola o Manual UFLA §3.2.9 (imagem "deve ser inserida
 * mantendo a proporção original") e a NBR 17225 (integridade do conteúdo).
 */

export interface ImagePixelSize {
  width: number;
  height: number;
}

function readUint16BE(data: Uint8Array, offset: number): number {
  return (data[offset] << 8) | data[offset + 1];
}

function readUint32BE(data: Uint8Array, offset: number): number {
  return (
    ((data[offset] << 24) >>> 0) +
    (data[offset + 1] << 16) +
    (data[offset + 2] << 8) +
    data[offset + 3]
  );
}

function pngPixelSize(data: Uint8Array): ImagePixelSize | undefined {
  // Assinatura (8) + "IHDR" (4) + largura (4) + altura (4)
  if (data.length < 24) return undefined;
  const width = readUint32BE(data, 16);
  const height = readUint32BE(data, 20);
  if (!width || !height) return undefined;
  return { width, height };
}

function gifPixelSize(data: Uint8Array): ImagePixelSize | undefined {
  if (data.length < 10) return undefined;
  const width = data[6] | (data[7] << 8);
  const height = data[8] | (data[9] << 8);
  if (!width || !height) return undefined;
  return { width, height };
}

function jpegPixelSize(data: Uint8Array): ImagePixelSize | undefined {
  let offset = 2; // após SOI
  while (offset + 9 < data.length) {
    if (data[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = data[offset + 1];
    // SOF0–SOF15, exceto DHT (C4), JPG (C8) e DAC (CC)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const height = readUint16BE(data, offset + 5);
      const width = readUint16BE(data, offset + 7);
      if (!width || !height) return undefined;
      return { width, height };
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      offset += 2;
      continue;
    }
    const segmentLength = readUint16BE(data, offset + 2);
    if (segmentLength < 2) return undefined;
    offset += 2 + segmentLength;
  }
  return undefined;
}

export function readImagePixelSize(data?: Uint8Array | ArrayBuffer | null): ImagePixelSize | undefined {
  if (!data) return undefined;
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (bytes.length < 24) return undefined;

  const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (pngSignature.every((byte, index) => bytes[index] === byte)) return pngPixelSize(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return jpegPixelSize(bytes);
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return gifPixelSize(bytes);
  return undefined;
}

/**
 * Converte o tamanho declarado (ou intrínseco) em dimensões finais preservando
 * a proporção e respeitando a largura máxima permitida.
 *
 * @param maxWidthPx largura máxima em pixels (96 dpi). 15 cm ≈ 567 px
 *   (Manual UFLA §3.2.9: "não deve ultrapassar 15 cm de largura").
 */
export function fitImageSize(
  declared: { width?: number; height?: number },
  data: Uint8Array | ArrayBuffer | undefined,
  maxWidthPx = 567,
): ImagePixelSize {
  const intrinsic = readImagePixelSize(data);
  const width = declared.width || intrinsic?.width || 0;
  const height = declared.height || intrinsic?.height || 0;

  if (width > 0 && height > 0) {
    if (width <= maxWidthPx) return { width, height };
    return {
      width: maxWidthPx,
      height: Math.max(1, Math.round((height * maxWidthPx) / width)),
    };
  }

  // Último recurso: caixa paisagem conservadora (não distorce conteúdo real
  // porque só é atingida quando nem bytes nem dimensões permitiram leitura).
  return { width: Math.min(420, maxWidthPx), height: 260 };
}
