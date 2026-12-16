"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

interface DeleteRoomButtonProps {
  roomId: string;
  roomTitle: string;
  isFinished?: boolean;
  hostId?: string;
  currentUserId?: string;
}

/**
 * DeleteRoomButton — Client Component.
 * Shows a confirmation dialog before calling DELETE /api/rooms/[id].
 * Rendered by the host to delete active or finished rooms.
 */
export function DeleteRoomButton({ roomId, roomTitle, isFinished }: DeleteRoomButtonProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setIsDeleting(true);
    setError(null);

    try {
      const res = await fetch(`/api/rooms/${roomId}`, { method: "DELETE" });

      if (res.status === 204 || res.ok) {
        // Successfully deleted — navigate home
        router.push("/");
        router.refresh();
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error?.message ?? "Failed to delete room.");
        setConfirming(false);
      }
    } catch {
      setError("Network error. Please try again.");
      setConfirming(false);
    } finally {
      setIsDeleting(false);
    }
  }

  if (confirming) {
    return (
      <div
        className="neo-card p-4 space-y-3"
        style={{
          borderColor: "var(--color-destructive)",
          boxShadow: "var(--shadow-neo-destructive)",
        }}
        role="dialog"
        aria-label="Confirm delete room"
        aria-modal="true"
      >
        <p className="font-bold text-sm">
          Delete <span className="font-black">&ldquo;{roomTitle}&rdquo;</span>?
        </p>
        <p className="text-sm" style={{ color: "var(--color-muted-foreground)" }}>
          {isFinished
            ? "This deletes the draw history. It cannot be undone."
            : "This removes the room and all participant records. It cannot be undone."}
        </p>

        {error && (
          <p className="text-sm font-bold" style={{ color: "var(--color-destructive)" }}>
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <button
            id="delete-room-confirm-btn"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleDelete();
            }}
            disabled={isDeleting}
            className="neo-btn neo-btn-destructive neo-btn-sm flex-1"
            aria-busy={isDeleting}
          >
            {isDeleting ? (
              <>
                <span
                  className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"
                  aria-hidden="true"
                />
                Deleting…
              </>
            ) : (
              "Yes, delete"
            )}
          </button>
          <button
            id="delete-room-cancel-btn"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setConfirming(false);
              setError(null);
            }}
            disabled={isDeleting}
            className="neo-btn neo-btn-outline neo-btn-sm flex-1"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      id="delete-room-btn"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setConfirming(true);
      }}
      className="brutal-press inline-flex min-h-[44px] items-center gap-1.5 bg-destructive text-destructive-foreground border-2 border-border font-bold rounded-lg text-xs px-3 py-2 hover:translate-y-[2px] hover:shadow-none transition-all shadow-[2px_2px_0px_var(--color-border)]"
      aria-label={`Delete room "${roomTitle}"`}
    >
      <Trash2 className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
      Delete room
    </button>
  );
}
