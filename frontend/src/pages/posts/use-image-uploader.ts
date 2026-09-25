import { friendlyError, type MediaItem } from '@hbac/contract';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { prepareImage } from '../../lib/image-upload';
import { useUploadImage } from '../../services/queries';

/** Shrink in the browser, upload, report. Resolves to null when it failed (already toasted). */
export function useImageUploader() {
  const upload = useUploadImage();
  const toast = useToast();
  const handleAuthError = useAuthGuard();

  const run = async (file: File): Promise<MediaItem | null> => {
    try {
      const prepared = await prepareImage(file);
      return await upload.mutateAsync({ filename: prepared.filename, dataBase64: prepared.dataBase64 });
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
      return null;
    }
  };

  return { upload: run, busy: upload.isPending };
}
