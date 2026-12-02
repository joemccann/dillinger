import { useCallback } from 'react';
import { useToast } from '@/components/ui/Toast';
import { useStore } from '@/stores/store';
import { acceptedImages } from './fileExport';

function rasterType(header: Uint8Array): string | undefined {
  const starts = (...bytes: number[]) => bytes.every((byte, i) => header[i] === byte);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  const ascii = String.fromCharCode(...Array.from(header));
  if (/^GIF8[79]a/.test(ascii)) return 'image/gif';
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return 'image/webp';
}

function asDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

// No separate image upload: the data URL travels with the Markdown when the document is saved.
export function useImageUpload() {
  const { notify } = useToast();
  const upload = useCallback(async (file: File) => {
    const doc = useStore.getState().currentDocument?.id;
    try {
      if (!acceptedImages.split(',').includes(file.type)) throw new Error('Choose a PNG, JPEG, GIF, or WebP image');
      if (file.size > 5 * 1024 * 1024) throw new Error('File too large. Maximum size is 5MB');
      if (rasterType(new Uint8Array(await file.slice(0, 12).arrayBuffer())) !== file.type) {
        throw new Error('Image contents do not match the selected file type');
      }
      const url = await asDataURL(file);
      // Inspect intrinsic dimensions before requesting a full bitmap decode.
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve(); image.onerror = () => reject(new Error('Failed to read image'));
        image.src = url;
      });
      if (image.naturalWidth * image.naturalHeight > 32_000_000) throw new Error('Image exceeds the 32 megapixel limit');
      await image.decode();
      if (doc !== useStore.getState().currentDocument?.id) return null;
      const alt = file.name.replace(/\.[^.]+$/, '').replace(/([\\\[\]])/g, '\\$1').replace(/[\r\n]/g, ' ');
      return { markdown: `![${alt}](${url})` };
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Failed to read image');
      return null;
    }
  }, [notify]);
  const uploadFromClipboard = useCallback(async (items: DataTransferItemList) => {
    const file = Array.from(items).find(item => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile();
    return file ? upload(file) : null;
  }, [upload]);
  return { upload, uploadFromClipboard };
}
