"use client";

import { useState, useTransition } from "react";
import { closeRoomAction } from "@/app/actions/ver-juntos";
import { Button } from "@/components/Button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { answerOr } from "@/lib/action-answer";

/** FIL-141 · «Cerrar sala», only for whoever opened it. The action itself leaves for «Ver juntos». */
export function CloseRoom({ roomId }: { roomId: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const close = () => {
    setError(null);
    start(async () => {
      const failed = await answerOr<string | null>(
        async () => ((await closeRoomAction(roomId))?.ok === false ? "No se pudo cerrar la sala. Quizá ya estaba cerrada." : null),
        (message) => message,
      );
      setError(failed);
    });
  };

  return (
    <>
      <Button
        variant="danger"
        className="w-full"
        data-sala="cerrar"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Cerrar sala
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title="¿Cerrar esta sala?"
        description="El enlace deja de servir y nadie podrá volver a entrar, ni ver el resultado."
        confirmLabel="Cerrar sala"
        pendingLabel="Cerrando…"
        glyph="unlink"
        pending={pending}
        error={error}
        onConfirm={close}
      />
    </>
  );
}
