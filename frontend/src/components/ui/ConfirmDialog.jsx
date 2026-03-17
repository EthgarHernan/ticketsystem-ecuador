import { AlertTriangle } from "lucide-react";

import { Button } from "./Button";
import { Modal } from "./Modal";

export function ConfirmDialog({
  isOpen,
  title = "Estas seguro?",
  description = "Confirma esta accion para continuar.",
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  confirmVariant = "danger",
  loading = false,
  onConfirm,
  onClose,
}) {
  return (
    <Modal
      isOpen={isOpen}
      title={title}
      onClose={onClose}
      size="md"
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>{cancelLabel}</Button>
          <Button variant={confirmVariant} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      }
    >
      <div className="flex items-start gap-4">
        <div className="rounded-full bg-amber-100 p-3 text-amber-700">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <p className="text-sm text-textMuted">{description}</p>
      </div>
    </Modal>
  );
}

export default ConfirmDialog;
