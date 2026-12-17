"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

type ConnectionState = "connected" | "reconnecting" | "disconnected";

interface ConnectionStatusProps {
  roomId: string;
}

/**
 * ConnectionStatus — Client Component.
 * Shows a status dot and label for the Supabase Realtime connection state on a room channel.
 */
export function ConnectionStatus({ roomId }: ConnectionStatusProps) {
  const [state, setState] = useState<ConnectionState>("connected");

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`connection-status:${roomId}`)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") setState("connected");
        else if (status === "CHANNEL_ERROR" || status === "CLOSED") setState("disconnected");
        else setState("reconnecting");
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  // Silent when healthy: users only need to know when realtime is broken.
  if (state === "connected") return null;
  const config = {
    reconnecting: { dot: "connection-dot-reconnecting", label: "Reconnecting..." },
    disconnected: { dot: "connection-dot-disconnected", label: "Offline. Updates paused." },
  } as const;

  const { dot, label } = config[state];

  return (
    <div
      className="relative z-10 inline-flex shrink-0 items-center gap-1.5 rounded-md border-2 border-[var(--color-border)] bg-card px-2.5 py-1 shadow-[2px_2px_0px_var(--color-border)]"
      role="status"
      aria-label={`Realtime: ${label}`}
      title={`Realtime: ${label}`}
    >
      <span className={`connection-dot ${dot}`} aria-hidden="true" />
      <span className="text-xs font-bold" style={{ color: "var(--color-muted-foreground)" }}>
        {label}
      </span>
    </div>
  );
}
