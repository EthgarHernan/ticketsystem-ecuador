import { X } from "lucide-react";
import { useEffect } from "react";

function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

export function Modal({
  isOpen,
  title,
  children,
  onClose,
  footer = null,
  size = "lg",
  className = "",
}) {
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        onClose?.();
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const sizeClass = {
    sm: "max-w-md",
    md: "max-w-lg",
    lg: "max-w-2xl",
    xl: "max-w-4xl",
  }[size] || "max-w-2xl";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 py-6 backdrop-blur-sm animate-in fade-in duration-200" onClick={onClose}>
      <div
        className={cn(
          "w-full rounded-[28px] border border-white/10 bg-white shadow-ticket animate-in zoom-in-95 duration-200",
          sizeClass,
          className,
        )}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-borderSoft px-6 py-5">
          <h3 className="font-heading text-2xl font-bold text-ink">{title}</h3>
          <button
            type="button"
            className="rounded-full border border-borderSoft p-2 text-textMuted transition hover:border-primary hover:text-primary"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-6 py-6">{children}</div>
        {footer ? <div className="border-t border-borderSoft px-6 py-4">{footer}</div> : null}
      </div>
    </div>
  );
}

export default Modal;
