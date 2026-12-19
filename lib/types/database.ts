/**
 * Supabase Database type definitions.
 *
 * This file provides the type shape for the Supabase client.
 * In production, generate this with:
 *   npx supabase gen types typescript --project-id <your-project-id> > lib/types/database.ts
 *
 * For now this is a minimal stub that keeps TypeScript happy.
 * The actual row shapes are in lib/types/index.ts.
 */

export type Database = {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          email: string;
          username: string;
          username_changed_at: string | null;
          avatar_url: string | null;
          created_at: string;
          credits: number;
          role: string;
        };
        Insert: {
          id: string;
          email: string;
          username: string;
          username_changed_at?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          credits?: number;
          role?: string;
        };
        Update: {
          email?: string;
          username?: string;
          username_changed_at?: string | null;
          avatar_url?: string | null;
          credits?: number;
          role?: string;
        };
        Relationships: [];
      };
      rooms: {
        Row: {
          id: string;
          host_id: string;
          title: string;
          description: string;
          min_number: number;
          max_number: number;
          deadline: string;
          total_winners: number;
          prize_pool: number;
          share_code: string;
          host_device_hash: string | null;
          host_legacy_hash: string | null;
          host_model_hash: string | null;
          state: "active" | "drawing" | "finished";
          created_at: string;
          drawing_algorithm: string | null;
          drawing_participant_count: number | null;
          drawing_started_at: string | null;
          drawing_completed_at: string | null;
        };
        Insert: {
          id?: string;
          host_id: string;
          title: string;
          description: string;
          min_number: number;
          max_number: number;
          deadline: string;
          total_winners: number;
          prize_pool?: number;
          state?: "active" | "drawing" | "finished";
          created_at?: string;
          drawing_algorithm?: string | null;
          drawing_participant_count?: number | null;
          drawing_started_at?: string | null;
          drawing_completed_at?: string | null;
        };
        Update: {
          state?: "active" | "drawing" | "finished";
          host_device_hash?: string | null;
          host_legacy_hash?: string | null;
          host_model_hash?: string | null;
          drawing_algorithm?: string | null;
          drawing_participant_count?: number | null;
          drawing_started_at?: string | null;
          drawing_completed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "rooms_host_id_fkey";
            columns: ["host_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      participants: {
        Row: {
          id: string;
          room_id: string;
          user_id: string;
          selected_number: number;
          joined_at: string;
          device_hash: string | null;
          legacy_hash: string | null;
          model_hash: string | null;
          ip_hash: string | null;
        };
        Insert: {
          id?: string;
          room_id: string;
          user_id: string;
          selected_number: number;
          joined_at?: string;
          device_hash?: string | null;
          legacy_hash?: string | null;
          model_hash?: string | null;
          ip_hash?: string | null;
        };
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "participants_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "participants_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      winners: {
        Row: {
          id: string;
          room_id: string;
          user_id: string;
          selected_number: number;
          sequence: number;
          selected_at: string;
          claim_deadline: string | null;
        };
        Insert: {
          id?: string;
          room_id: string;
          user_id: string;
          selected_number: number;
          sequence: number;
          selected_at?: string;
          claim_deadline?: string | null;
        };
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "winners_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "winners_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      transactions: {
        Row: {
          id: string;
          user_id: string;
          amount: number;
          description: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          amount: number;
          description?: string | null;
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      global_chat: {
        Row: {
          id: string;
          user_id: string;
          message: string;
          created_at: string;
          parent_id: string | null;
          reactions: Record<string, string> | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          message: string;
          created_at?: string;
          parent_id?: string | null;
          reactions?: Record<string, string> | null;
        };
        Update: {
          message?: string;
          reactions?: Record<string, string> | null;
        };
        Relationships: [
          {
            foreignKeyName: "global_chat_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      ewallet_bindings: {
        Row: { number_hash: string; user_id: string; last_win_at: string | null; created_at: string };
        Insert: { number_hash: string; user_id: string; last_win_at?: string | null; created_at?: string };
        Update: { user_id?: string; last_win_at?: string | null };
        Relationships: [];
      };
      prize_claims: {
        Row: { id: string; room_id: string; winner_user_id: string; ewallet_type: string; ewallet_number: string; number_hash: string; owner_name: string; owner_name_norm: string | null; name_flag: string | null; status: string; claimed_at: string; sent_at: string | null };
        Insert: { id?: string; room_id: string; winner_user_id: string; ewallet_type: string; ewallet_number: string; number_hash: string; owner_name: string; status?: string; claimed_at?: string; sent_at?: string | null };
        Update: { status?: string; sent_at?: string | null };
        Relationships: [];
      };
      ewallet_name_wins: {
        Row: { name_norm: string; user_id: string | null; claim_id: string | null; last_win_at: string | null; created_at: string };
        Insert: { name_norm: string; user_id?: string | null; claim_id?: string | null; last_win_at?: string | null; created_at?: string };
        Update: { user_id?: string | null; claim_id?: string | null; last_win_at?: string | null };
        Relationships: [];
      };
      welcome_device_claims: {
        Row: { device_hash: string; legacy_hash: string | null; model_hash: string | null; user_id: string; claimed_at: string };
        Insert: { device_hash: string; legacy_hash?: string | null; model_hash?: string | null; user_id: string; claimed_at?: string };
        Update: { user_id?: string; claimed_at?: string };
        Relationships: [];
      };
    };
    Views: {
      public_rooms: {
        Row: {
          id: string;
          title: string;
          description: string;
          min_number: number;
          max_number: number;
          deadline: string;
          total_winners: number;
          prize_pool: number;
          state: "active" | "drawing" | "finished";
          created_at: string;
          drawing_completed_at: string | null;
          drawing_participant_count: number | null;
          host_username: string | null;
          host_avatar_url: string | null;
          is_host: boolean;
          share_code: string | null;
          participant_count: number;
        };
        Relationships: [];
      };
      public_profiles: {
        Row: { id: string; username: string; avatar_url: string | null };
        Relationships: [];
      };
    };
    Functions: {
      adjust_credits: {
        Args: { p_user_id: string; p_amount: number; p_description: string };
        Returns: number;
      };
      create_room_tx: {
        Args: { p_host_id: string; p_title: string; p_description: string;
          p_min_number: number; p_max_number: number; p_deadline: string;
          p_total_winners: number; p_prize_pool: number };
        Returns: Record<string, unknown>;
      };
      draw_room_tx: {
        Args: { p_room_id: string };
        Returns: { status: string; participant_count: number; prize_pool: number;
          winners: { user_id: string; username: string | null;
            avatar_url: string | null; selected_number: number; sequence: number }[] };
      };
      admin_stats: {
        Args: Record<string, never>;
        Returns: {
          total_users: number; guest_users: number; active_rooms: number;
          completed_rooms: number; overdue_rooms: number;
          total_winners: number; total_credits: number; prizes_given: number;
          growth: { day: string; users: number; rooms: number }[];
        };
      };
      claim_prize_tx: {
        Args: { p_room_id: string; p_user_id: string; p_type: string; p_number: string; p_number_hash: string; p_owner_name: string };
        Returns: { ok: boolean; code?: string; claim?: Record<string, unknown> };
      };
      set_chat_reaction: {
        Args: { p_message_id: string; p_emoji: string | null };
        Returns: Record<string, string>;
      };
    };
    CompositeTypes: Record<string, never>;
    Enums: {
      room_state: "active" | "drawing" | "finished";
    };
  };
};
