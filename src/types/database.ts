export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      achievement_seen: {
        Row: {
          code: string
          seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          seen_at?: string
          user_id?: string
        }
        Update: {
          code?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_requests: {
        Row: {
          created_at: string
          id: string
          kind: string
          local_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          local_date?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          local_date?: string
          user_id?: string
        }
        Relationships: []
      }
      budgets: {
        Row: {
          amount_minor: number | null
          category_id: string | null
          created_at: string
          currency: string
          id: string
          starts_on: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_minor?: number | null
          category_id?: string | null
          created_at?: string
          currency?: string
          id?: string
          starts_on: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount_minor?: number | null
          category_id?: string | null
          created_at?: string
          currency?: string
          id?: string
          starts_on?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budgets_category_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "finance_categories"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      days: {
        Row: {
          closed_at: string | null
          created_at: string
          energy: number | null
          id: string
          local_date: string
          mood: number | null
          reflection: string | null
          reviewed_at: string | null
          status: string
          summary: Json | null
          updated_at: string
          user_id: string
          wins: string | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          energy?: number | null
          id?: string
          local_date: string
          mood?: number | null
          reflection?: string | null
          reviewed_at?: string | null
          status?: string
          summary?: Json | null
          updated_at?: string
          user_id?: string
          wins?: string | null
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          energy?: number | null
          id?: string
          local_date?: string
          mood?: number | null
          reflection?: string | null
          reviewed_at?: string | null
          status?: string
          summary?: Json | null
          updated_at?: string
          user_id?: string
          wins?: string | null
        }
        Relationships: []
      }
      events: {
        Row: {
          all_day: boolean
          created_at: string
          deleted_at: string | null
          end_date: string | null
          ends_at: string | null
          id: string
          notes: string | null
          start_date: string | null
          starts_at: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          all_day?: boolean
          created_at?: string
          deleted_at?: string | null
          end_date?: string | null
          ends_at?: string | null
          id?: string
          notes?: string | null
          start_date?: string | null
          starts_at?: string | null
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          all_day?: boolean
          created_at?: string
          deleted_at?: string | null
          end_date?: string | null
          ends_at?: string | null
          id?: string
          notes?: string | null
          start_date?: string | null
          starts_at?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      finance_categories: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          kind: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          kind: string
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          kind?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      focus_sessions: {
        Row: {
          created_at: string
          ended_at: string | null
          id: string
          label: string | null
          notified_at: string | null
          planned_minutes: number
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ended_at?: string | null
          id?: string
          label?: string | null
          notified_at?: string | null
          planned_minutes: number
          started_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          id?: string
          label?: string | null
          notified_at?: string | null
          planned_minutes?: number
          started_at?: string
          user_id?: string
        }
        Relationships: []
      }
      goal_milestones: {
        Row: {
          created_at: string
          done: boolean
          done_at: string | null
          goal_id: string
          id: string
          position: number
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done?: boolean
          done_at?: string | null
          goal_id: string
          id?: string
          position?: number
          title: string
          user_id?: string
        }
        Update: {
          created_at?: string
          done?: boolean
          done_at?: string | null
          goal_id?: string
          id?: string
          position?: number
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_milestones_goal_fkey"
            columns: ["goal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      goals: {
        Row: {
          achieved_at: string | null
          created_at: string
          id: string
          status: string
          target_date: string | null
          title: string
          updated_at: string
          user_id: string
          why: string | null
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string | null
          created_at?: string
          id?: string
          status?: string
          target_date?: string | null
          title: string
          updated_at?: string
          user_id?: string
          why?: string | null
        }
        Update: {
          achieved_at?: string | null
          created_at?: string
          id?: string
          status?: string
          target_date?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          why?: string | null
        }
        Relationships: []
      }
      habit_logs: {
        Row: {
          created_at: string
          habit_id: string
          id: string
          local_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          habit_id: string
          id?: string
          local_date: string
          user_id?: string
        }
        Update: {
          created_at?: string
          habit_id?: string
          id?: string
          local_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "habit_logs_habit_fkey"
            columns: ["habit_id", "user_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      habits: {
        Row: {
          archived_at: string | null
          created_at: string
          days_mask: number
          id: string
          name: string
          position: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          days_mask?: number
          id?: string
          name: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          days_mask?: number
          id?: string
          name?: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      journal_entries: {
        Row: {
          body: string
          created_at: string
          id: string
          local_date: string
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          local_date: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          local_date?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      language_practice: {
        Row: {
          activity: string
          created_at: string
          id: string
          language_id: string
          local_date: string
          minutes: number
          notes: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity: string
          created_at?: string
          id?: string
          language_id: string
          local_date: string
          minutes: number
          notes?: string | null
          user_id?: string
        }
        Update: {
          activity?: string
          created_at?: string
          id?: string
          language_id?: string
          local_date?: string
          minutes?: number
          notes?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "language_practice_language_fkey"
            columns: ["language_id", "user_id"]
            isOneToOne: false
            referencedRelation: "languages"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      language_words: {
        Row: {
          box: number
          created_at: string
          due_on: string | null
          example: string | null
          id: string
          language_id: string
          learned: boolean
          learned_at: string | null
          meaning: string
          reviewed_at: string | null
          term: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          box?: number
          created_at?: string
          due_on?: string | null
          example?: string | null
          id?: string
          language_id: string
          learned?: boolean
          learned_at?: string | null
          meaning: string
          reviewed_at?: string | null
          term: string
          user_id?: string
        }
        Update: {
          box?: number
          created_at?: string
          due_on?: string | null
          example?: string | null
          id?: string
          language_id?: string
          learned?: boolean
          learned_at?: string | null
          meaning?: string
          reviewed_at?: string | null
          term?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "language_words_language_fkey"
            columns: ["language_id", "user_id"]
            isOneToOne: false
            referencedRelation: "languages"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      languages: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          level: string | null
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          level?: string | null
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          level?: string | null
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      month_reflections: {
        Row: {
          id: string
          month: string
          reflection: string
          suggestion: string | null
          user_id: string
          written_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          month: string
          reflection: string
          suggestion?: string | null
          user_id?: string
          written_at?: string
        }
        Update: {
          id?: string
          month?: string
          reflection?: string
          suggestion?: string | null
          user_id?: string
          written_at?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          kind: string
          read_at: string | null
          title: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          kind: string
          read_at?: string | null
          title: string
          url?: string
          user_id?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          kind?: string
          read_at?: string | null
          title?: string
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          ai_enabled: boolean
          created_at: string
          currency: string | null
          display_name: string | null
          hidden_modules: string[]
          onboarded_at: string | null
          timezone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_enabled?: boolean
          created_at?: string
          currency?: string | null
          display_name?: string | null
          hidden_modules?: string[]
          onboarded_at?: string | null
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          ai_enabled?: boolean
          created_at?: string
          currency?: string | null
          display_name?: string | null
          hidden_modules?: string[]
          onboarded_at?: string | null
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          endpoint: string
          id: string
          p256dh: string
          subscribed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          endpoint: string
          id?: string
          p256dh: string
          subscribed_at?: string
          user_id?: string
        }
        Update: {
          auth?: string
          endpoint?: string
          id?: string
          p256dh?: string
          subscribed_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reminder_settings: {
        Row: {
          daily_limit: number
          evening_enabled: boolean
          evening_time: string
          habits_enabled: boolean
          habits_time: string
          last_evening_on: string | null
          last_habits_on: string | null
          last_morning_on: string | null
          last_review_on: string | null
          last_weekly_on: string | null
          morning_enabled: boolean
          morning_time: string
          paused: boolean
          quiet_end: string | null
          quiet_start: string | null
          review_enabled: boolean
          review_time: string
          sent_count: number
          sent_on: string | null
          updated_at: string
          user_id: string
          weekly_enabled: boolean
          weekly_time: string
        }
        ComputedFields: never
        Insert: {
          daily_limit?: number
          evening_enabled?: boolean
          evening_time?: string
          habits_enabled?: boolean
          habits_time?: string
          last_evening_on?: string | null
          last_habits_on?: string | null
          last_morning_on?: string | null
          last_review_on?: string | null
          last_weekly_on?: string | null
          morning_enabled?: boolean
          morning_time?: string
          paused?: boolean
          quiet_end?: string | null
          quiet_start?: string | null
          review_enabled?: boolean
          review_time?: string
          sent_count?: number
          sent_on?: string | null
          updated_at?: string
          user_id?: string
          weekly_enabled?: boolean
          weekly_time?: string
        }
        Update: {
          daily_limit?: number
          evening_enabled?: boolean
          evening_time?: string
          habits_enabled?: boolean
          habits_time?: string
          last_evening_on?: string | null
          last_habits_on?: string | null
          last_morning_on?: string | null
          last_review_on?: string | null
          last_weekly_on?: string | null
          morning_enabled?: boolean
          morning_time?: string
          paused?: boolean
          quiet_end?: string | null
          quiet_start?: string | null
          review_enabled?: boolean
          review_time?: string
          sent_count?: number
          sent_on?: string | null
          updated_at?: string
          user_id?: string
          weekly_enabled?: boolean
          weekly_time?: string
        }
        Relationships: []
      }
      task_series: {
        Row: {
          archived_at: string | null
          created_at: string
          days_mask: number | null
          ends_on: string | null
          id: string
          month_day: number | null
          notes: string | null
          priority: string
          starts_on: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          days_mask?: number | null
          ends_on?: string | null
          id?: string
          month_day?: number | null
          notes?: string | null
          priority?: string
          starts_on: string
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          days_mask?: number | null
          ends_on?: string | null
          id?: string
          month_day?: number | null
          notes?: string | null
          priority?: string
          starts_on?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          completed_at: string | null
          created_at: string
          deleted_at: string | null
          due_date: string | null
          id: string
          notes: string | null
          occurs_on: string | null
          position: number
          priority: string
          series_id: string | null
          status: string
          times_moved: number
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          due_date?: string | null
          id?: string
          notes?: string | null
          occurs_on?: string | null
          position?: number
          priority?: string
          series_id?: string | null
          status?: string
          times_moved?: number
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          due_date?: string | null
          id?: string
          notes?: string | null
          occurs_on?: string | null
          position?: number
          priority?: string
          series_id?: string | null
          status?: string
          times_moved?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_series_fkey"
            columns: ["series_id", "user_id"]
            isOneToOne: false
            referencedRelation: "task_series"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      transactions: {
        Row: {
          amount_minor: number
          category_id: string | null
          created_at: string
          currency: string
          deleted_at: string | null
          id: string
          kind: string
          note: string | null
          occurred_on: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          category_id?: string | null
          created_at?: string
          currency?: string
          deleted_at?: string | null
          id?: string
          kind: string
          note?: string | null
          occurred_on: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount_minor?: number
          category_id?: string | null
          created_at?: string
          currency?: string
          deleted_at?: string | null
          id?: string
          kind?: string
          note?: string | null
          occurred_on?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_category_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "finance_categories"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      workouts: {
        Row: {
          created_at: string
          duration_minutes: number
          effort: number | null
          id: string
          kind: string
          local_date: string
          notes: string | null
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_minutes: number
          effort?: number | null
          id?: string
          kind: string
          local_date: string
          notes?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          duration_minutes?: number
          effort?: number | null
          id?: string
          kind?: string
          local_date?: string
          notes?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      ai_daily_limit: { Args: Record<PropertyKey, never>; Returns: number }
      claim_due_reminders: {
        Args: Record<PropertyKey, never>
        Returns: {
          auth: string
          body: string
          endpoint: string
          kind: string
          p256dh: string
          title: string
          url: string
          user_id: string
        }[]
      }
      close_past_days: { Args: Record<PropertyKey, never>; Returns: number }
      current_local_date: { Args: Record<PropertyKey, never>; Returns: string }
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      ensure_default_finance_categories: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      ensure_repeating_tasks: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      in_quiet_hours: {
        Args: { at: string; quiet_end: string; quiet_start: string }
        Returns: boolean
      }
      my_achievements: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          progress: number
          target: number
        }[]
      }
      my_active_days: {
        Args: { from_day: string; to_day: string }
        Returns: string[]
      }
      my_month_report: { Args: { month_start: string }; Returns: Json }
      reorder_tasks: { Args: { task_ids: string[] }; Returns: undefined }
      review_word: {
        Args: { remembered: boolean; word_id: string }
        Returns: {
          box: number
          due_on: string
          learned: boolean
        }[]
      }
      save_day_review: {
        Args: {
          p_date: string
          p_energy: number
          p_mood: number
          p_reflection: string
          p_wins: string
        }
        Returns: undefined
      }
      set_budget: {
        Args: {
          p_amount_minor: number
          p_category_id: string
          p_starts_on: string
        }
        Returns: undefined
      }
      task_series_occurs_on: {
        Args: { day: string; days_mask: number; month_day: number }
        Returns: boolean
      }
      word_review_interval: { Args: { box: number }; Returns: number }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
