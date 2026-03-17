import { FileImage, FileText, UploadCloud } from "lucide-react";
import { useEffect, useRef, useState } from "react";

function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

export function FileUpload({
  label,
  helperText,
  error,
  accept,
  mode = "image",
  value = null,
  onChange,
  className = "",
}) {
  const inputRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [fileName, setFileName] = useState(value?.name || "");
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!value || typeof value === "string") {
      setPreviewUrl(typeof value === "string" ? value : null);
      setFileName(typeof value === "string" ? value.split("/").pop() || "" : "");
      return;
    }

    const nextUrl = URL.createObjectURL(value);
    setPreviewUrl(nextUrl);
    setFileName(value.name || "");

    return () => URL.revokeObjectURL(nextUrl);
  }, [value]);

  function handleFile(file) {
    if (!file) {
      return;
    }

    setFileName(file.name);
    onChange?.(file);
  }

  return (
    <div className="space-y-2">
      {label ? <p className="text-sm font-semibold text-ink">{label}</p> : null}
      <button
        type="button"
        className={cn(
          "flex w-full flex-col items-center justify-center gap-3 rounded-[24px] border-2 border-dashed bg-white px-5 py-8 text-center transition",
          dragging ? "border-primary bg-primary/5" : "border-borderSoft hover:border-primary/40",
          error ? "border-red-300" : "",
          className,
        )}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          handleFile(event.dataTransfer.files?.[0]);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(event) => handleFile(event.target.files?.[0])}
        />

        <div className="rounded-full bg-primary/10 p-3 text-primary">
          <UploadCloud className="h-6 w-6" />
        </div>

        {mode === "image" && previewUrl ? (
          <img src={previewUrl} alt="Preview" className="max-h-40 rounded-2xl object-contain" />
        ) : null}

        {mode === "document" ? (
          <div className="flex items-center gap-2 text-sm text-ink">
            <FileText className="h-4 w-4 text-primary" />
            <span>{fileName || "Arrastra o selecciona un documento"}</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm text-ink">
            <FileImage className="h-4 w-4 text-primary" />
            <span>{fileName || "Arrastra o selecciona una imagen"}</span>
          </div>
        )}
      </button>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {!error && helperText ? <p className="text-sm text-textMuted">{helperText}</p> : null}
    </div>
  );
}

export default FileUpload;
