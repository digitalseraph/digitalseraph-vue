import { computed, ref, shallowRef } from "vue";
import type { UploadResult } from "#shared/types/admin";

type UploadError = { message: string };

/** What the author is told about the uploads of the Markdown editor. */
export function useUploadStatus(send: (file: File) => Promise<UploadResult>) {
  const uploads = ref(0);
  const hasUploaded = ref(false);
  const uploadErrors = shallowRef<readonly UploadError[]>([]);
  /** The errors from before the uploads that are running. */
  let earlier: readonly UploadError[] = [];

  const uploadStatus = computed(() => {
    if (uploads.value) return `Uploading ${uploads.value} ${uploads.value === 1 ? "image" : "images"}`;
    return hasUploaded.value ? "Uploads finished" : "";
  });

  function onUploading(count: number): void {
    if (uploads.value === 0) earlier = uploadErrors.value;
    uploads.value = count;
    hasUploaded.value = true;
  }

  /**
   * An error stays until the author dismisses it, since a failed upload can leave a part of its image in the text. A
   * later success clears it; one that ran at the same time does not, or the author might never see it.
   */
  async function upload(file: File): Promise<UploadResult> {
    const result = await send(file);
    uploadErrors.value = uploadErrors.value.filter((error) => !earlier.includes(error));
    return result;
  }

  function onUploadError(message: string): void {
    uploadErrors.value = [...uploadErrors.value, { message }];
  }
  function dismissUploadErrors(): void {
    uploadErrors.value = [];
  }

  return { uploads, uploadStatus, uploadErrors, upload, onUploading, onUploadError, dismissUploadErrors };
}
