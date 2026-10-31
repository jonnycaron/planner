export type Json = string | number | boolean | null | { [key: string]: Json } | Json[]

export interface Database {
  public: {
    Tables: {
      clients: {
        Row: {
          id: string
          user_id: string
          name: string
          email: string | null
          phone: string | null
          company: string | null
          notes: string | null
          poc_status: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          email?: string | null
          phone?: string | null
          company?: string | null
          notes?: string | null
          poc_status?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          email?: string | null
          phone?: string | null
          company?: string | null
          notes?: string | null
          poc_status?: string
          updated_at?: string
        }
        Relationships: []
      }
      client_events: {
        Row: {
          id: string
          client_id: string
          user_id: string
          event_type: string
          title: string
          notes: string | null
          stakeholders: string | null
          event_date: string
          created_at: string
        }
        Insert: {
          id?: string
          client_id: string
          user_id: string
          event_type: string
          title: string
          notes?: string | null
          stakeholders?: string | null
          event_date?: string
          created_at?: string
        }
        Update: {
          event_type?: string
          title?: string
          notes?: string | null
          stakeholders?: string | null
          event_date?: string
        }
        Relationships: [
          {
            foreignKeyName: 'client_events_client_id_fkey'
            columns: ['client_id']
            isOneToOne: false
            referencedRelation: 'clients'
            referencedColumns: ['id']
          }
        ]
      }
      client_contacts: {
        Row: {
          id: string
          client_id: string
          user_id: string
          name: string
          role: string | null
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          client_id: string
          user_id: string
          name: string
          role?: string | null
          notes?: string | null
          created_at?: string
        }
        Update: {
          name?: string
          role?: string | null
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'client_contacts_client_id_fkey'
            columns: ['client_id']
            isOneToOne: false
            referencedRelation: 'clients'
            referencedColumns: ['id']
          }
        ]
      }
      tasks: {
        Row: {
          id: string
          user_id: string
          client_id: string | null
          title: string
          description: string | null
          due_date: string | null
          priority: 'low' | 'medium' | 'high'
          status: 'todo' | 'in_progress' | 'done'
          category: 'work' | 'personal' | 'relationship'
          completed_at: string | null
          rollover_count: number
          original_due_date: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          client_id?: string | null
          title: string
          description?: string | null
          due_date?: string | null
          priority?: 'low' | 'medium' | 'high'
          status?: 'todo' | 'in_progress' | 'done'
          category?: 'work' | 'personal' | 'relationship'
          completed_at?: string | null
          rollover_count?: number
          original_due_date?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          client_id?: string | null
          title?: string
          description?: string | null
          due_date?: string | null
          priority?: 'low' | 'medium' | 'high'
          status?: 'todo' | 'in_progress' | 'done'
          category?: 'work' | 'personal' | 'relationship'
          completed_at?: string | null
          rollover_count?: number
          original_due_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'tasks_client_id_fkey'
            columns: ['client_id']
            isOneToOne: false
            referencedRelation: 'clients'
            referencedColumns: ['id']
          }
        ]
      }
      habits: {
        Row: {
          id: string
          user_id: string
          name: string
          description: string | null
          frequency: 'daily' | 'weekly' | 'monthly'
          target_count: number
          color: string | null
          icon: string | null
          is_active: boolean
          category: 'work' | 'personal'
          days_of_week: number[]
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          description?: string | null
          frequency?: 'daily' | 'weekly' | 'monthly'
          target_count?: number
          color?: string | null
          icon?: string | null
          is_active?: boolean
          category?: 'work' | 'personal'
          days_of_week?: number[]
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          description?: string | null
          frequency?: 'daily' | 'weekly' | 'monthly'
          target_count?: number
          color?: string | null
          icon?: string | null
          is_active?: boolean
          category?: 'work' | 'personal'
          days_of_week?: number[]
        }
        Relationships: []
      }
      habit_logs: {
        Row: {
          id: string
          habit_id: string
          user_id: string
          completed_at: string
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          habit_id: string
          user_id: string
          completed_at?: string
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          habit_id?: string
          user_id?: string
          completed_at?: string
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'habit_logs_habit_id_fkey'
            columns: ['habit_id']
            isOneToOne: false
            referencedRelation: 'habits'
            referencedColumns: ['id']
          }
        ]
      }
      goals: {
        Row: {
          id: string
          user_id: string
          title: string
          description: string | null
          category: string | null
          target_date: string | null
          status: 'active' | 'completed' | 'paused' | 'abandoned'
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          description?: string | null
          category?: string | null
          target_date?: string | null
          status?: 'active' | 'completed' | 'paused' | 'abandoned'
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          description?: string | null
          category?: string | null
          target_date?: string | null
          status?: 'active' | 'completed' | 'paused' | 'abandoned'
          updated_at?: string
        }
        Relationships: []
      }
      goal_items: {
        Row: {
          id: string
          goal_id: string
          user_id: string
          title: string
          is_completed: boolean
          completed_at: string | null
          order_index: number
          created_at: string
        }
        Insert: {
          id?: string
          goal_id: string
          user_id: string
          title: string
          is_completed?: boolean
          completed_at?: string | null
          order_index?: number
          created_at?: string
        }
        Update: {
          id?: string
          goal_id?: string
          user_id?: string
          title?: string
          is_completed?: boolean
          completed_at?: string | null
          order_index?: number
        }
        Relationships: [
          {
            foreignKeyName: 'goal_items_goal_id_fkey'
            columns: ['goal_id']
            isOneToOne: false
            referencedRelation: 'goals'
            referencedColumns: ['id']
          }
        ]
      }
      journal_entries: {
        Row: {
          id: string
          user_id: string
          title: string | null
          content: string
          mood: 'great' | 'good' | 'neutral' | 'bad' | 'awful' | null
          tags: string[]
          entry_date: string
          wins: string | null
          challenges: string | null
          skills_learned: string | null
          growth_reflections: string | null
          goals_hit: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          title?: string | null
          content?: string
          mood?: 'great' | 'good' | 'neutral' | 'bad' | 'awful' | null
          tags?: string[]
          entry_date?: string
          wins?: string | null
          challenges?: string | null
          skills_learned?: string | null
          growth_reflections?: string | null
          goals_hit?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string | null
          content?: string
          mood?: 'great' | 'good' | 'neutral' | 'bad' | 'awful' | null
          tags?: string[]
          entry_date?: string
          wins?: string | null
          challenges?: string | null
          skills_learned?: string | null
          growth_reflections?: string | null
          goals_hit?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      task_subtasks: {
        Row: {
          id: string
          task_id: string
          user_id: string
          title: string
          is_completed: boolean
          completed_at: string | null
          order_index: number
          created_at: string
        }
        Insert: {
          id?: string
          task_id: string
          user_id: string
          title: string
          is_completed?: boolean
          completed_at?: string | null
          order_index?: number
          created_at?: string
        }
        Update: {
          title?: string
          is_completed?: boolean
          completed_at?: string | null
          order_index?: number
        }
        Relationships: [
          {
            foreignKeyName: 'task_subtasks_task_id_fkey'
            columns: ['task_id']
            isOneToOne: false
            referencedRelation: 'tasks'
            referencedColumns: ['id']
          }
        ]
      }
      reminders: {
        Row: {
          id: string
          user_id: string
          task_id: string | null
          title: string
          description: string | null
          remind_at: string
          is_sent: boolean
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          task_id?: string | null
          title: string
          description?: string | null
          remind_at: string
          is_sent?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          task_id?: string | null
          title?: string
          description?: string | null
          remind_at?: string
          is_sent?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'reminders_task_id_fkey'
            columns: ['task_id']
            isOneToOne: false
            referencedRelation: 'tasks'
            referencedColumns: ['id']
          }
        ]
      }
      philosophy_doc: {
        Row: {
          id: string
          user_id: string
          content: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          content?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          content?: string
          updated_at?: string
        }
        Relationships: []
      }
      philosophy_reflections: {
        Row: {
          id: string
          user_id: string
          content: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          content: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          content?: string
        }
        Relationships: []
      }
      philosophy_versions: {
        Row: {
          id: string
          user_id: string
          version_number: number
          content: string
          note: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          version_number: number
          content: string
          note?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          version_number?: number
          content?: string
          note?: string | null
        }
        Relationships: []
      }
      philosophy_version_sources: {
        Row: {
          version_id: string
          reflection_id: string
        }
        Insert: {
          version_id: string
          reflection_id: string
        }
        Update: {
          version_id?: string
          reflection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'philosophy_version_sources_version_id_fkey'
            columns: ['version_id']
            isOneToOne: false
            referencedRelation: 'philosophy_versions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'philosophy_version_sources_reflection_id_fkey'
            columns: ['reflection_id']
            isOneToOne: false
            referencedRelation: 'philosophy_reflections'
            referencedColumns: ['id']
          }
        ]
      }
      financial_accounts: {
        Row: {
          id: string
          user_id: string
          name: string
          type: string
          balance: number
          target: number | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          type?: string
          balance?: number
          target?: number | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          type?: string
          balance?: number
          target?: number | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      financial_net_worth_target: {
        Row: {
          id: string
          user_id: string
          target: number
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          target: number
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          target?: number
          updated_at?: string
        }
        Relationships: []
      }
      financial_spending: {
        Row: {
          id: string
          user_id: string
          category: string
          month: string
          amount: number
        }
        Insert: {
          id?: string
          user_id: string
          category: string
          month: string
          amount?: number
        }
        Update: {
          id?: string
          user_id?: string
          category?: string
          month?: string
          amount?: number
        }
        Relationships: []
      }
      financial_net_worth_history: {
        Row: {
          id: string
          user_id: string
          recorded_at: string
          total: number
        }
        Insert: {
          id?: string
          user_id: string
          recorded_at?: string
          total: number
        }
        Update: {
          id?: string
          user_id?: string
          recorded_at?: string
          total?: number
        }
        Relationships: []
      }
      financial_journal_entries: {
        Row: {
          id: string
          user_id: string
          content: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          content: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          content?: string
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}

export type Client = Database['public']['Tables']['clients']['Row']
export type Task = Database['public']['Tables']['tasks']['Row']
export type Habit = Database['public']['Tables']['habits']['Row']
export type HabitLog = Database['public']['Tables']['habit_logs']['Row']
export type Goal = Database['public']['Tables']['goals']['Row']
export type GoalItem = Database['public']['Tables']['goal_items']['Row']
export type JournalEntry = Database['public']['Tables']['journal_entries']['Row']
export type Reminder = Database['public']['Tables']['reminders']['Row']
export type ClientEvent          = Database['public']['Tables']['client_events']['Row']
export type ClientContact        = Database['public']['Tables']['client_contacts']['Row']
export type Subtask              = Database['public']['Tables']['task_subtasks']['Row']
export type PhilosophyDoc            = Database['public']['Tables']['philosophy_doc']['Row']
export type PhilosophyReflection     = Database['public']['Tables']['philosophy_reflections']['Row']
export type PhilosophyVersion        = Database['public']['Tables']['philosophy_versions']['Row']
export type PhilosophyVersionSource  = Database['public']['Tables']['philosophy_version_sources']['Row']
export type FinancialAccount          = Database['public']['Tables']['financial_accounts']['Row']
export type FinancialSpending         = Database['public']['Tables']['financial_spending']['Row']
export type FinancialNetWorthHistory  = Database['public']['Tables']['financial_net_worth_history']['Row']
export type FinancialNetWorthTarget   = Database['public']['Tables']['financial_net_worth_target']['Row']
export type FinancialJournalEntry     = Database['public']['Tables']['financial_journal_entries']['Row']
