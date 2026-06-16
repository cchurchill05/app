import { useEffect, useRef, useState } from "react";
import { api, API, getToken, formatApiErrorDetail } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { ImagePlus, X, Loader2 } from "lucide-react";
import { toast } from "sonner";

export function buildImageUrl(path) {
  if (!path) return null;
  const token = getToken();
  return `${API}/files/${path}?auth=${token}`;
}

export default function SermonImageUpload({ value, onChange }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [drag, setDrag] = useState(false);

  useEffect(() => {
    if (value) setPreview(buildImageUrl(value));
    else setPreview(null);
  }, [value]);

  const handleFiles = async (files) => {
    const file = files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be 5 MB or smaller");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const { data } = await api.post("/uploads/sermon-image", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      onChange?.(data.path);
      toast.success("Image uploaded");
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDrag(false);
    handleFiles(e.dataTransfer.files);
  };

  const onPaste = (e) => {
    if (e.clipboardData?.files?.length) handleFiles(e.clipboardData.files);
  };

  const clear = () => {
    onChange?.("");
    setPreview(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div className="space-y-2" onPaste={onPaste}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
        data-testid="sermon-image-file"
      />
      {preview ? (
        <div className="relative rounded-sm overflow-hidden border border-border bg-muted" data-testid="sermon-image-preview">
          <img src={preview} alt="Sermon graphic" className="w-full h-48 object-cover" />
          <div className="absolute top-2 right-2 flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="rounded-sm h-8"
              onClick={() => inputRef.current?.click()}
              data-testid="sermon-image-replace"
            >
              Replace
            </Button>
            <Button
              type="button"
              size="icon"
              variant="secondary"
              className="rounded-sm h-8 w-8"
              onClick={clear}
              data-testid="sermon-image-remove"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          disabled={uploading}
          className={`w-full rounded-sm border border-dashed transition-colors duration-200 px-4 py-8 flex flex-col items-center justify-center gap-2 text-sm ${
            drag ? "border-primary bg-primary/5" : "border-border bg-transparent hover:bg-muted/50"
          }`}
          data-testid="sermon-image-dropzone"
        >
          {uploading ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              <span className="text-muted-foreground">Uploading…</span>
            </>
          ) : (
            <>
              <ImagePlus className="h-5 w-5 text-muted-foreground" strokeWidth={1.5} />
              <span className="text-muted-foreground">
                <span className="text-foreground font-medium">Click to upload</span> or drag &amp; drop
              </span>
              <span className="text-xs text-muted-foreground/70">JPG, PNG, GIF, WebP — up to 5 MB</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}
