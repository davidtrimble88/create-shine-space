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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      assignment_notifications_sent: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          milestone: string
          roles_hash: string | null
          schedule_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          milestone: string
          roles_hash?: string | null
          schedule_id: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          milestone?: string
          roles_hash?: string | null
          schedule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignment_notifications_sent_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_notifications_sent_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      auto_email_templates: {
        Row: {
          attachments: NonNullable<Json>
          available_variables: string[]
          body: string
          created_at: string
          description: string | null
          enabled: boolean
          id: string
          match_course: string | null
          match_group: string | null
          match_location: string | null
          name: string
          subject: string
          trigger_event: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          available_variables?: string[]
          body: string
          created_at?: string
          description?: string | null
          enabled?: boolean
          id?: string
          match_course?: string | null
          match_group?: string | null
          match_location?: string | null
          name: string
          subject: string
          trigger_event: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          attachments?: NonNullable<Json>
          available_variables?: string[]
          body?: string
          created_at?: string
          description?: string | null
          enabled?: boolean
          id?: string
          match_course?: string | null
          match_group?: string | null
          match_location?: string | null
          name?: string
          subject?: string
          trigger_event?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      booking_class_moves: {
        Row: {
          booking_id: string
          from_schedule_id: string | null
          id: string
          moved_at: string
          moved_by: string | null
          reason: string | null
          to_schedule_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          from_schedule_id?: string | null
          id?: string
          moved_at?: string
          moved_by?: string | null
          reason?: string | null
          to_schedule_id?: string | null
        }
        Update: {
          booking_id?: string
          from_schedule_id?: string | null
          id?: string
          moved_at?: string
          moved_by?: string | null
          reason?: string | null
          to_schedule_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_class_moves_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_deposits: {
        Row: {
          balance_cents: number
          balance_method: string | null
          balance_paid_at: string | null
          balance_payment_id: string | null
          booking_id: string
          created_at: string
          created_by: string | null
          deposit_amount_cents: number
          deposit_paid_at: string | null
          deposit_payment_id: string | null
          due_date: string
          forfeited_at: string | null
          id: string
          notes: string | null
          status: string
          total_amount_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balance_cents: number
          balance_method?: string | null
          balance_paid_at?: string | null
          balance_payment_id?: string | null
          booking_id: string
          created_at?: string
          created_by?: string | null
          deposit_amount_cents: number
          deposit_paid_at?: string | null
          deposit_payment_id?: string | null
          due_date: string
          forfeited_at?: string | null
          id?: string
          notes?: string | null
          status?: string
          total_amount_cents: number
          updated_at?: string
        }
        Update: {
          balance_cents?: number
          balance_method?: string | null
          balance_paid_at?: string | null
          balance_payment_id?: string | null
          booking_id?: string
          created_at?: string
          created_by?: string | null
          deposit_amount_cents?: number
          deposit_paid_at?: string | null
          deposit_payment_id?: string | null
          due_date?: string
          forfeited_at?: string | null
          id?: string
          notes?: string | null
          status?: string
          total_amount_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_deposits_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_form_tokens: {
        Row: {
          booking_id: string
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          last_opened_at: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          last_opened_at?: string | null
          token: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          last_opened_at?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_form_tokens_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_notes: {
        Row: {
          author_id: string
          author_name: string | null
          body: string
          booking_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          author_name?: string | null
          body: string
          booking_id: string
          created_at?: string
          id?: string
        }
        Update: {
          author_id?: string
          author_name?: string | null
          body?: string
          booking_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_notes_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          address: string | null
          archive_reason: string | null
          archived: boolean
          archived_at: string | null
          archived_by: string | null
          bike_info: string | null
          booking_status: string
          checkpoint_c1: boolean
          checkpoint_c2: boolean
          checkpoint_r1: boolean
          checkpoint_r2: boolean
          city: string | null
          course: string
          created_at: string
          date_of_birth: string | null
          discount_amount_cents: number
          discount_code: string | null
          discount_reason: string | null
          dl389_completed: boolean
          dl389_completed_at: string | null
          dl389_completed_by: string | null
          dropped: boolean
          dropped_at: string | null
          dropped_by: string | null
          dropped_reason: string | null
          email: string
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          emergency_contact_relationship: string | null
          fee: string | null
          first_name: string
          gender: string | null
          guardian_email: string | null
          guardian_id_photo_path: string | null
          guardian_name: string | null
          guardian_phone: string | null
          guardian_relationship: string | null
          id: string
          id_photo_path: string | null
          is_retest: boolean
          issuing_country: string | null
          issuing_state: string | null
          ks_score: string | null
          last_name: string
          license_expiration: string | null
          license_number: string | null
          location: string
          location_label: string
          manually_added: boolean
          marked_paid_at: string | null
          marked_paid_by: string | null
          middle_name: string | null
          move_reason: string | null
          needs_reschedule: boolean
          not_rescheduled_at: string | null
          not_rescheduled_by: string | null
          not_rescheduled_category: string | null
          not_rescheduled_reason: string | null
          original_course: string | null
          original_location_label: string | null
          original_schedule_date: string | null
          original_schedule_id: string | null
          overbook_override: boolean
          overbook_reason: string | null
          payment_provider: string | null
          payment_status: string
          pending_payment: boolean
          pending_payment_note: string | null
          phone: string
          preferred_name: string | null
          referral_source: string | null
          reschedule_part: string | null
          reschedule_reason: string | null
          rescheduled_at: string | null
          rescheduled_by: string | null
          result: string | null
          retest_type: string | null
          rider_track: string | null
          roster_comment: string | null
          schedule_date: string | null
          schedule_id: string | null
          ss_score: string | null
          state: string | null
          updated_at: string
          waiver_id: string | null
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          archive_reason?: string | null
          archived?: boolean
          archived_at?: string | null
          archived_by?: string | null
          bike_info?: string | null
          booking_status?: string
          checkpoint_c1?: boolean
          checkpoint_c2?: boolean
          checkpoint_r1?: boolean
          checkpoint_r2?: boolean
          city?: string | null
          course: string
          created_at?: string
          date_of_birth?: string | null
          discount_amount_cents?: number
          discount_code?: string | null
          discount_reason?: string | null
          dl389_completed?: boolean
          dl389_completed_at?: string | null
          dl389_completed_by?: string | null
          dropped?: boolean
          dropped_at?: string | null
          dropped_by?: string | null
          dropped_reason?: string | null
          email: string
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          emergency_contact_relationship?: string | null
          fee?: string | null
          first_name: string
          gender?: string | null
          guardian_email?: string | null
          guardian_id_photo_path?: string | null
          guardian_name?: string | null
          guardian_phone?: string | null
          guardian_relationship?: string | null
          id?: string
          id_photo_path?: string | null
          is_retest?: boolean
          issuing_country?: string | null
          issuing_state?: string | null
          ks_score?: string | null
          last_name: string
          license_expiration?: string | null
          license_number?: string | null
          location: string
          location_label: string
          manually_added?: boolean
          marked_paid_at?: string | null
          marked_paid_by?: string | null
          middle_name?: string | null
          move_reason?: string | null
          needs_reschedule?: boolean
          not_rescheduled_at?: string | null
          not_rescheduled_by?: string | null
          not_rescheduled_category?: string | null
          not_rescheduled_reason?: string | null
          original_course?: string | null
          original_location_label?: string | null
          original_schedule_date?: string | null
          original_schedule_id?: string | null
          overbook_override?: boolean
          overbook_reason?: string | null
          payment_provider?: string | null
          payment_status?: string
          pending_payment?: boolean
          pending_payment_note?: string | null
          phone: string
          preferred_name?: string | null
          referral_source?: string | null
          reschedule_part?: string | null
          reschedule_reason?: string | null
          rescheduled_at?: string | null
          rescheduled_by?: string | null
          result?: string | null
          retest_type?: string | null
          rider_track?: string | null
          roster_comment?: string | null
          schedule_date?: string | null
          schedule_id?: string | null
          ss_score?: string | null
          state?: string | null
          updated_at?: string
          waiver_id?: string | null
          zip?: string | null
        }
        Update: {
          address?: string | null
          archive_reason?: string | null
          archived?: boolean
          archived_at?: string | null
          archived_by?: string | null
          bike_info?: string | null
          booking_status?: string
          checkpoint_c1?: boolean
          checkpoint_c2?: boolean
          checkpoint_r1?: boolean
          checkpoint_r2?: boolean
          city?: string | null
          course?: string
          created_at?: string
          date_of_birth?: string | null
          discount_amount_cents?: number
          discount_code?: string | null
          discount_reason?: string | null
          dl389_completed?: boolean
          dl389_completed_at?: string | null
          dl389_completed_by?: string | null
          dropped?: boolean
          dropped_at?: string | null
          dropped_by?: string | null
          dropped_reason?: string | null
          email?: string
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          emergency_contact_relationship?: string | null
          fee?: string | null
          first_name?: string
          gender?: string | null
          guardian_email?: string | null
          guardian_id_photo_path?: string | null
          guardian_name?: string | null
          guardian_phone?: string | null
          guardian_relationship?: string | null
          id?: string
          id_photo_path?: string | null
          is_retest?: boolean
          issuing_country?: string | null
          issuing_state?: string | null
          ks_score?: string | null
          last_name?: string
          license_expiration?: string | null
          license_number?: string | null
          location?: string
          location_label?: string
          manually_added?: boolean
          marked_paid_at?: string | null
          marked_paid_by?: string | null
          middle_name?: string | null
          move_reason?: string | null
          needs_reschedule?: boolean
          not_rescheduled_at?: string | null
          not_rescheduled_by?: string | null
          not_rescheduled_category?: string | null
          not_rescheduled_reason?: string | null
          original_course?: string | null
          original_location_label?: string | null
          original_schedule_date?: string | null
          original_schedule_id?: string | null
          overbook_override?: boolean
          overbook_reason?: string | null
          payment_provider?: string | null
          payment_status?: string
          pending_payment?: boolean
          pending_payment_note?: string | null
          phone?: string
          preferred_name?: string | null
          referral_source?: string | null
          reschedule_part?: string | null
          reschedule_reason?: string | null
          rescheduled_at?: string | null
          rescheduled_by?: string | null
          result?: string | null
          retest_type?: string | null
          rider_track?: string | null
          roster_comment?: string | null
          schedule_date?: string | null
          schedule_id?: string | null
          ss_score?: string | null
          state?: string | null
          updated_at?: string
          waiver_id?: string | null
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      certification_notifications_sent: {
        Row: {
          cert_type: string
          expires_on: string
          id: string
          milestone: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cert_type: string
          expires_on: string
          id?: string
          milestone: string
          sent_at?: string
          user_id: string
        }
        Update: {
          cert_type?: string
          expires_on?: string
          id?: string
          milestone?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      discount_codes: {
        Row: {
          amount_cents: number | null
          applies_to_courses: string[]
          code: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          max_uses: number | null
          notes: string | null
          starts_at: string | null
          usage_type: string
          use_count: number
          used_at: string | null
          used_by_booking_id: string | null
          used_by_email: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          applies_to_courses?: string[]
          code: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          notes?: string | null
          starts_at?: string | null
          usage_type?: string
          use_count?: number
          used_at?: string | null
          used_by_booking_id?: string | null
          used_by_email?: string | null
        }
        Update: {
          amount_cents?: number | null
          applies_to_courses?: string[]
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          notes?: string | null
          starts_at?: string | null
          usage_type?: string
          use_count?: number
          used_at?: string | null
          used_by_booking_id?: string | null
          used_by_email?: string | null
        }
        Relationships: []
      }
      discount_settings: {
        Row: {
          advanced_returning_amount_cents: number
          id: number
          intermediate_returning_amount_cents: number
          promo_default_amount_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advanced_returning_amount_cents?: number
          id?: number
          intermediate_returning_amount_cents?: number
          promo_default_amount_cents?: number
          updated_at?: string
        }
        Update: {
          advanced_returning_amount_cents?: number
          id?: number
          intermediate_returning_amount_cents?: number
          promo_default_amount_cents?: number
          updated_at?: string
        }
        Relationships: []
      }
      dismissed_weekends: {
        Row: {
          created_at: string
          date: string
          dismissed_by: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          dismissed_by: string
          id?: string
        }
        Update: {
          created_at?: string
          date?: string
          dismissed_by?: string
          id?: string
        }
        Relationships: []
      }
      email_bcc_settings: {
        Row: {
          bcc_email: string
          enabled: boolean
          excluded_triggers: string[]
          id: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          bcc_email?: string
          enabled?: boolean
          excluded_triggers?: string[]
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          bcc_email?: string
          enabled?: boolean
          excluded_triggers?: string[]
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      employee_logins: {
        Row: {
          created_at: string
          email: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      employees: {
        Row: {
          bio: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          instructor_number: string | null
          is_active: boolean
          must_change_password: boolean
          phone: string | null
          photo_position_x: number
          photo_position_y: number
          photo_url: string | null
          photo_zoom: number
          position: string | null
          show_on_website: boolean
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string
          email: string
          full_name: string
          id?: string
          instructor_number?: string | null
          is_active?: boolean
          must_change_password?: boolean
          phone?: string | null
          photo_position_x?: number
          photo_position_y?: number
          photo_url?: string | null
          photo_zoom?: number
          position?: string | null
          show_on_website?: boolean
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          bio?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          instructor_number?: string | null
          is_active?: boolean
          must_change_password?: boolean
          phone?: string | null
          photo_position_x?: number
          photo_position_y?: number
          photo_url?: string | null
          photo_zoom?: number
          position?: string | null
          show_on_website?: boolean
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      extra_hours_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_notes: string | null
          employee_id: string
          hours: number
          id: string
          justification: string
          requested_by: string
          status: string
          updated_at: string
          work_date: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_notes?: string | null
          employee_id: string
          hours: number
          id?: string
          justification: string
          requested_by: string
          status?: string
          updated_at?: string
          work_date?: string | null
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_notes?: string | null
          employee_id?: string
          hours?: number
          id?: string
          justification?: string
          requested_by?: string
          status?: string
          updated_at?: string
          work_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "extra_hours_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      fee_payment_requests: {
        Row: {
          amount_cents: number
          booking_id: string
          created_at: string
          created_by: string | null
          expires_at: string
          fee_type: string
          id: string
          note: string | null
          paid_at: string | null
          provider_payment_id: string | null
          status: string
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          booking_id: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          fee_type?: string
          id?: string
          note?: string | null
          paid_at?: string | null
          provider_payment_id?: string | null
          status?: string
          token: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          booking_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          fee_type?: string
          id?: string
          note?: string | null
          paid_at?: string | null
          provider_payment_id?: string | null
          status?: string
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fee_payment_requests_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      instructor_assignments: {
        Row: {
          assigned_by: string | null
          assignment_role: string
          created_at: string
          employee_id: string
          id: string
          part: string | null
          schedule_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          assignment_role?: string
          created_at?: string
          employee_id: string
          id?: string
          part?: string | null
          schedule_id: string
        }
        Update: {
          assigned_by?: string | null
          assignment_role?: string
          created_at?: string
          employee_id?: string
          id?: string
          part?: string | null
          schedule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "instructor_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instructor_assignments_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      instructor_availability: {
        Row: {
          created_at: string
          id: string
          parts: string[] | null
          schedule_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          parts?: string[] | null
          schedule_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          parts?: string[] | null
          schedule_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "instructor_availability_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      instructor_certifications: {
        Row: {
          arc_expires: string | null
          arc_not_required: boolean
          cmsp_expires: string | null
          cmsp_not_required: boolean
          cpr_expires: string | null
          cpr_not_required: boolean
          created_at: string
          id: string
          irc_expires: string | null
          irc_not_required: boolean
          notes: string | null
          teach_alone_expires: string | null
          teach_alone_not_required: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          arc_expires?: string | null
          arc_not_required?: boolean
          cmsp_expires?: string | null
          cmsp_not_required?: boolean
          cpr_expires?: string | null
          cpr_not_required?: boolean
          created_at?: string
          id?: string
          irc_expires?: string | null
          irc_not_required?: boolean
          notes?: string | null
          teach_alone_expires?: string | null
          teach_alone_not_required?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          arc_expires?: string | null
          arc_not_required?: boolean
          cmsp_expires?: string | null
          cmsp_not_required?: boolean
          cpr_expires?: string | null
          cpr_not_required?: boolean
          created_at?: string
          id?: string
          irc_expires?: string | null
          irc_not_required?: boolean
          notes?: string | null
          teach_alone_expires?: string | null
          teach_alone_not_required?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      instructor_date_availability: {
        Row: {
          created_at: string
          date: string
          id: string
          location: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          location: string
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          location?: string
          user_id?: string
        }
        Relationships: []
      }
      instructor_public_profiles: {
        Row: {
          bio: string | null
          full_name: string
          id: string
          is_active: boolean
          photo_position_x: number | null
          photo_position_y: number | null
          photo_url: string | null
          photo_zoom: number | null
          position: string | null
          show_on_website: boolean
          source_created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          full_name: string
          id: string
          is_active?: boolean
          photo_position_x?: number | null
          photo_position_y?: number | null
          photo_url?: string | null
          photo_zoom?: number | null
          position?: string | null
          show_on_website?: boolean
          source_created_at?: string
          updated_at?: string
        }
        Update: {
          bio?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          photo_position_x?: number | null
          photo_position_y?: number | null
          photo_url?: string | null
          photo_zoom?: number | null
          position?: string | null
          show_on_website?: boolean
          source_created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      it_tickets: {
        Row: {
          admin_notes: string | null
          created_at: string
          description: string
          id: string
          priority: string
          resolved_at: string | null
          status: string
          submitter_email: string
          submitter_name: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          created_at?: string
          description: string
          id?: string
          priority?: string
          resolved_at?: string | null
          status?: string
          submitter_email: string
          submitter_name?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          created_at?: string
          description?: string
          id?: string
          priority?: string
          resolved_at?: string | null
          status?: string
          submitter_email?: string
          submitter_name?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      message_thread_participants: {
        Row: {
          added_at: string
          last_read_at: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          last_read_at?: string
          thread_id: string
          user_id: string
        }
        Update: {
          added_at?: string
          last_read_at?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_thread_participants_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "message_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      message_threads: {
        Row: {
          created_at: string
          created_by: string
          id: string
          is_broadcast: boolean
          last_message_at: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          is_broadcast?: boolean
          last_message_at?: string
          subject: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          is_broadcast?: boolean
          last_message_at?: string
          subject?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          body: string
          created_at: string
          id: string
          sender_id: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          sender_id: string
          thread_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          sender_id?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "message_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read: boolean
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      other_payments: {
        Row: {
          amount_cents: number
          card_brand: string | null
          card_last4: string | null
          category: string
          check_number: string | null
          created_at: string
          id: string
          method: string
          payer_email: string | null
          payer_name: string
          payer_phone: string | null
          provider_payment_id: string | null
          purpose: string
          region: string
          status: string
          taken_by: string
          taken_by_name: string | null
          transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          card_brand?: string | null
          card_last4?: string | null
          category: string
          check_number?: string | null
          created_at?: string
          id?: string
          method: string
          payer_email?: string | null
          payer_name: string
          payer_phone?: string | null
          provider_payment_id?: string | null
          purpose: string
          region?: string
          status?: string
          taken_by: string
          taken_by_name?: string | null
          transaction_id?: string | null
        }
        Update: {
          amount_cents?: number
          card_brand?: string | null
          card_last4?: string | null
          category?: string
          check_number?: string | null
          created_at?: string
          id?: string
          method?: string
          payer_email?: string | null
          payer_name?: string
          payer_phone?: string | null
          provider_payment_id?: string | null
          purpose?: string
          region?: string
          status?: string
          taken_by?: string
          taken_by_name?: string | null
          transaction_id?: string | null
        }
        Relationships: []
      }
      page_views: {
        Row: {
          created_at: string
          id: string
          page_name: string | null
          page_path: string
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          page_name?: string | null
          page_path: string
          visitor_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          page_name?: string | null
          page_path?: string
          visitor_id?: string | null
        }
        Relationships: []
      }
      payment_refunds: {
        Row: {
          amount_cents: number
          comment: string
          created_at: string
          created_by: string | null
          id: string
          provider_refund_id: string | null
          transaction_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          comment: string
          created_at?: string
          created_by?: string | null
          id?: string
          provider_refund_id?: string | null
          transaction_id: string
        }
        Update: {
          amount_cents?: number
          comment?: string
          created_at?: string
          created_by?: string | null
          id?: string
          provider_refund_id?: string | null
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_refunds_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "payment_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_settings: {
        Row: {
          active_provider: string
          created_at: string
          id: string
          notes: string | null
          paypal_enabled: boolean
          paypal_mode: string
          singleton: boolean
          square_enabled: boolean
          square_mode: string
          stripe_enabled: boolean
          stripe_mode: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active_provider?: string
          created_at?: string
          id?: string
          notes?: string | null
          paypal_enabled?: boolean
          paypal_mode?: string
          singleton?: boolean
          square_enabled?: boolean
          square_mode?: string
          stripe_enabled?: boolean
          stripe_mode?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active_provider?: string
          created_at?: string
          id?: string
          notes?: string | null
          paypal_enabled?: boolean
          paypal_mode?: string
          singleton?: boolean
          square_enabled?: boolean
          square_mode?: string
          stripe_enabled?: boolean
          stripe_mode?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      payment_transactions: {
        Row: {
          amount_cents: number
          booking_id: string | null
          card_brand: string | null
          card_last4: string | null
          created_at: string
          description: string | null
          id: string
          provider: string
          provider_payment_id: string | null
          refunded_cents: number
          region: string | null
          status: string
          student_email: string | null
          student_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          booking_id?: string | null
          card_brand?: string | null
          card_last4?: string | null
          created_at?: string
          description?: string | null
          id?: string
          provider?: string
          provider_payment_id?: string | null
          refunded_cents?: number
          region?: string | null
          status?: string
          student_email?: string | null
          student_name?: string | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          booking_id?: string | null
          card_brand?: string | null
          card_last4?: string | null
          created_at?: string
          description?: string | null
          id?: string
          provider?: string
          provider_payment_id?: string | null
          refunded_cents?: number
          region?: string | null
          status?: string
          student_email?: string | null
          student_name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      portal_error_log: {
        Row: {
          context: string
          created_at: string
          error_details: string | null
          error_message: string
          id: string
          route: string | null
          user_agent: string | null
          user_email: string | null
          user_id: string | null
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          context: string
          created_at?: string
          error_details?: string | null
          error_message: string
          id?: string
          route?: string | null
          user_agent?: string | null
          user_email?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          context?: string
          created_at?: string
          error_details?: string | null
          error_message?: string
          id?: string
          route?: string | null
          user_agent?: string | null
          user_email?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      referral_sources: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      registration_attempts: {
        Row: {
          amount_cents: number | null
          booking_id: string | null
          course: string | null
          created_at: string
          email: string | null
          error_message: string | null
          first_name: string | null
          id: string
          last_name: string | null
          location_label: string | null
          phone: string | null
          resolved: boolean
          schedule_date: string | null
          schedule_id: string | null
          staff_notes: string | null
          stage: string | null
          status: string
          updated_at: string
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          booking_id?: string | null
          course?: string | null
          created_at?: string
          email?: string | null
          error_message?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          location_label?: string | null
          phone?: string | null
          resolved?: boolean
          schedule_date?: string | null
          schedule_id?: string | null
          staff_notes?: string | null
          stage?: string | null
          status?: string
          updated_at?: string
          visitor_id?: string | null
        }
        Update: {
          amount_cents?: number | null
          booking_id?: string | null
          course?: string | null
          created_at?: string
          email?: string | null
          error_message?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          location_label?: string | null
          phone?: string | null
          resolved?: boolean
          schedule_date?: string | null
          schedule_id?: string | null
          staff_notes?: string | null
          stage?: string | null
          status?: string
          updated_at?: string
          visitor_id?: string | null
        }
        Relationships: []
      }
      schedule_cancellations: {
        Row: {
          cancelled_at: string
          cancelled_by: string | null
          cancelled_part: string
          id: string
          reason: string | null
          schedule_id: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string
          cancelled_by?: string | null
          cancelled_part: string
          id?: string
          reason?: string | null
          schedule_id: string
        }
        Update: {
          cancelled_at?: string
          cancelled_by?: string | null
          cancelled_part?: string
          id?: string
          reason?: string | null
          schedule_id?: string
        }
        Relationships: []
      }
      schedules: {
        Row: {
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          course: string
          created_at: string
          created_by: string | null
          date: string
          group_name: string | null
          id: string
          location: string
          location_label: string
          price: string
          schedule: string
          spots_available: number
          total_seats: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          course: string
          created_at?: string
          created_by?: string | null
          date: string
          group_name?: string | null
          id?: string
          location: string
          location_label: string
          price: string
          schedule: string
          spots_available?: number
          total_seats?: number | null
          updated_at?: string
        }
        Update: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          course?: string
          created_at?: string
          created_by?: string | null
          date?: string
          group_name?: string | null
          id?: string
          location?: string
          location_label?: string
          price?: string
          schedule?: string
          spots_available?: number
          total_seats?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      seat_holds: {
        Row: {
          booking_id: string | null
          converted: boolean
          created_at: string
          expires_at: string
          id: string
          released_at: string | null
          schedule_id: string
          updated_at: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          converted?: boolean
          created_at?: string
          expires_at: string
          id?: string
          released_at?: string | null
          schedule_id: string
          updated_at?: string
          visitor_id: string
        }
        Update: {
          booking_id?: string | null
          converted?: boolean
          created_at?: string
          expires_at?: string
          id?: string
          released_at?: string | null
          schedule_id?: string
          updated_at?: string
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seat_holds_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      security_questions: {
        Row: {
          answer_hash: string
          created_at: string
          id: string
          question: string
          question_number: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer_hash: string
          created_at?: string
          id?: string
          question: string
          question_number: number
          updated_at?: string
          user_id: string
        }
        Update: {
          answer_hash?: string
          created_at?: string
          id?: string
          question?: string
          question_number?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      shared_files: {
        Row: {
          created_at: string
          description: string | null
          display_name: string
          file_path: string
          file_size: number
          id: string
          mime_type: string | null
          min_role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          uploaded_by: string | null
          uploaded_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          display_name: string
          file_path: string
          file_size?: number
          id?: string
          mime_type?: string | null
          min_role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          display_name?: string
          file_path?: string
          file_size?: number
          id?: string
          mime_type?: string | null
          min_role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Relationships: []
      }
      signed_waivers: {
        Row: {
          consent_acknowledgments: NonNullable<Json>
          course: string | null
          created_at: string
          date_of_birth: string | null
          document_hash: string
          document_text: string
          document_type: string
          document_version: string
          guardian_name: string | null
          guardian_relationship: string | null
          guardian_signature_drawn: string | null
          guardian_signature_typed: string | null
          id: string
          ip_address: string | null
          is_minor: boolean
          license_number: string | null
          license_state: string | null
          location: string | null
          location_label: string | null
          pdf_path: string | null
          schedule_date: string | null
          schedule_id: string | null
          signature_drawn: string | null
          signature_typed: string | null
          signed_at: string
          signer_email: string
          signer_first_name: string
          signer_last_name: string
          signer_middle_name: string | null
          signer_phone: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          consent_acknowledgments?: NonNullable<Json>
          course?: string | null
          created_at?: string
          date_of_birth?: string | null
          document_hash: string
          document_text: string
          document_type?: string
          document_version: string
          guardian_name?: string | null
          guardian_relationship?: string | null
          guardian_signature_drawn?: string | null
          guardian_signature_typed?: string | null
          id?: string
          ip_address?: string | null
          is_minor?: boolean
          license_number?: string | null
          license_state?: string | null
          location?: string | null
          location_label?: string | null
          pdf_path?: string | null
          schedule_date?: string | null
          schedule_id?: string | null
          signature_drawn?: string | null
          signature_typed?: string | null
          signed_at?: string
          signer_email: string
          signer_first_name: string
          signer_last_name: string
          signer_middle_name?: string | null
          signer_phone?: string | null
          user_agent?: string | null
        }
        Update: {
          consent_acknowledgments?: NonNullable<Json>
          course?: string | null
          created_at?: string
          date_of_birth?: string | null
          document_hash?: string
          document_text?: string
          document_type?: string
          document_version?: string
          guardian_name?: string | null
          guardian_relationship?: string | null
          guardian_signature_drawn?: string | null
          guardian_signature_typed?: string | null
          id?: string
          ip_address?: string | null
          is_minor?: boolean
          license_number?: string | null
          license_state?: string | null
          location?: string | null
          location_label?: string | null
          pdf_path?: string | null
          schedule_date?: string | null
          schedule_id?: string | null
          signature_drawn?: string | null
          signature_typed?: string | null
          signed_at?: string
          signer_email?: string
          signer_first_name?: string
          signer_last_name?: string
          signer_middle_name?: string | null
          signer_phone?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      site_content: {
        Row: {
          content_key: string
          content_value: string
          id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          content_key: string
          content_value?: string
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          content_key?: string
          content_value?: string
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      sub_requests: {
        Row: {
          covering_employee_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_manual: boolean
          reason: string
          requester_employee_id: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          roles: string[]
          schedule_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          covering_employee_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_manual?: boolean
          reason: string
          requester_employee_id: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          roles?: string[]
          schedule_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          covering_employee_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_manual?: boolean
          reason?: string
          requester_employee_id?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          roles?: string[]
          schedule_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sub_requests_covering_employee_id_fkey"
            columns: ["covering_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sub_requests_requester_employee_id_fkey"
            columns: ["requester_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sub_requests_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      ticket_comments: {
        Row: {
          author_name: string | null
          author_role: string
          body: string
          created_at: string
          id: string
          ticket_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string | null
          author_role?: string
          body: string
          created_at?: string
          id?: string
          ticket_id: string
          user_id: string
        }
        Update: {
          author_name?: string | null
          author_role?: string
          body?: string
          created_at?: string
          id?: string
          ticket_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_comments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "it_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      public_instructors: {
        Row: {
          bio: string | null
          created_at: string | null
          full_name: string | null
          id: string | null
          is_active: boolean | null
          photo_position_x: number | null
          photo_position_y: number | null
          photo_url: string | null
          photo_zoom: number | null
          position: string | null
          show_on_website: boolean | null
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string | null
          full_name?: string | null
          id?: string | null
          is_active?: boolean | null
          photo_position_x?: number | null
          photo_position_y?: number | null
          photo_url?: string | null
          photo_zoom?: number | null
          position?: string | null
          show_on_website?: boolean | null
        }
        Update: {
          bio?: string | null
          created_at?: string | null
          full_name?: string | null
          id?: string | null
          is_active?: boolean | null
          photo_position_x?: number | null
          photo_position_y?: number | null
          photo_url?: string | null
          photo_zoom?: number | null
          position?: string | null
          show_on_website?: boolean | null
        }
        Relationships: []
      }
    }
    Functions: {
      booking_occupies_seat:
        | {
            Args: {
              _archived: boolean
              _dropped: boolean
              _schedule_id: string
            }
            Returns: boolean
          }
        | {
            Args: {
              _archived: boolean
              _dropped: boolean
              _is_retest: boolean
              _schedule_id: string
            }
            Returns: boolean
          }
        | {
            Args: {
              _archived: boolean
              _dropped: boolean
              _is_retest: boolean
              _pending_payment: boolean
              _schedule_id: string
            }
            Returns: boolean
          }
      can_start_thread: { Args: { _user: string }; Returns: boolean }
      can_view_min_role: {
        Args: {
          _min: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      can_view_waiver: {
        Args: { _schedule_id: string; _signer_email: string; _user_id: string }
        Returns: boolean
      }
      clear_must_change_password: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      create_seat_hold: {
        Args: { _minutes?: number; _schedule_id: string; _visitor_id: string }
        Returns: {
          expires_at: string
          id: string
        }[]
      }
      employee_login_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          last_login_at: string
          login_count: number
          user_id: string
        }[]
      }
      expire_seat_holds: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      get_active_payment_provider: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_returning_discount_defaults: {
        Args: Record<PropertyKey, never>
        Returns: {
          advanced_returning_amount_cents: number
          intermediate_returning_amount_cents: number
        }[]
      }
      get_seat_hold: {
        Args: { _id: string; _visitor_id: string }
        Returns: {
          active: boolean
          expires_at: string
          id: string
          schedule_id: string
        }[]
      }
      has_any_role: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin_strict: { Args: { _user_id: string }; Returns: boolean }
      is_assigned_instructor: {
        Args: { _schedule_id: string; _user_id: string }
        Returns: boolean
      }
      is_my_employee: { Args: { _employee_id: string }; Returns: boolean }
      is_owner: { Args: { _user_id: string }; Returns: boolean }
      is_thread_participant: {
        Args: { _thread: string; _user: string }
        Returns: boolean
      }
      notify_user: {
        Args: {
          _body: string
          _link: string
          _title: string
          _type: string
          _user_id: string
        }
        Returns: undefined
      }
      paid_unconfirmed_bookings: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_cents: number
          booking_id: string
          booking_status: string
          course: string
          location_label: string
          paid_at: string
          payment_status: string
          pending_payment: boolean
          provider_payment_id: string
          schedule_date: string
          student_email: string
          student_name: string
          transaction_id: string
        }[]
      }
      reconcile_schedule_spots: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      record_registration_payment_failure: {
        Args: { p_fields: Json; p_id: string; p_visitor_id: string }
        Returns: string
      }
      recount_schedule_spots: {
        Args: { _schedule_id: string }
        Returns: undefined
      }
      release_seat_hold: {
        Args: { _converted?: boolean; _id: string; _visitor_id: string }
        Returns: undefined
      }
      set_security_questions: { Args: { _questions: Json }; Returns: undefined }
      update_registration_attempt: {
        Args: { p_fields: Json; p_id: string; p_visitor_id: string }
        Returns: undefined
      }
      verify_security_answers: {
        Args: { _answers: string[]; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "employee" | "manager" | "owner"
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
    Enums: {
      app_role: ["admin", "moderator", "employee", "manager", "owner"],
    },
  },
} as const
