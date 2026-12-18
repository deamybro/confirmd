export type DealStatus =
  | "DEAL_CREATED"
  | "TERMS_CONFIRMED"
  | "PAYMENT_REPORTED"
  | "PAYMENT_VERIFIED"
  | "PAYMENT_NOT_FOUND"
  | "PAYMENT_SUSPICIOUS"
  | "DISPATCHED"
  | "DELIVERED";

export type EventActor = "seller" | "buyer" | "system";

export type DealItem = {
  name: string;
  qty: number;
  unit_price_kobo: number;
};

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          business_name: string;
          whatsapp_number: string | null;
          created_at: string;
        };
        Insert: {
          id: string;
          business_name?: string;
          whatsapp_number?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          business_name?: string;
          whatsapp_number?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      catalog_items: {
        Row: {
          id: string;
          seller_id: string;
          name: string;
          price_kobo: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          seller_id: string;
          name: string;
          price_kobo: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          seller_id?: string;
          name?: string;
          price_kobo?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      deals: {
        Row: {
          id: string;
          seller_id: string;
          public_token: string;
          buyer_name: string;
          status: DealStatus;
          items: DealItem[];
          delivery_fee_kobo: number;
          total_kobo: number;
          delivery_location: string | null;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          seller_id: string;
          public_token: string;
          buyer_name?: string;
          status?: DealStatus;
          items?: DealItem[];
          delivery_fee_kobo?: number;
          total_kobo: number;
          delivery_location?: string | null;
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          seller_id?: string;
          public_token?: string;
          buyer_name?: string;
          status?: DealStatus;
          items?: DealItem[];
          delivery_fee_kobo?: number;
          total_kobo?: number;
          delivery_location?: string | null;
          notes?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      deal_events: {
        Row: {
          id: string;
          deal_id: string;
          seq: number;
          type: string;
          actor: EventActor;
          payload: Record<string, Json | undefined>;
          evidence_path: string | null;
          evidence_hash: string | null;
          prev_hash: string;
          hash: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          deal_id: string;
          seq: number;
          type: string;
          actor: EventActor;
          payload?: Record<string, Json | undefined>;
          evidence_path?: string | null;
          evidence_hash?: string | null;
          prev_hash: string;
          hash: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      alerts: {
        Row: {
          id: string;
          seller_id: string;
          raw_text: string;
          parsed: Record<string, Json | undefined>;
          used_by_deal_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          seller_id: string;
          raw_text: string;
          parsed?: Record<string, Json | undefined>;
          used_by_deal_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          seller_id?: string;
          raw_text?: string;
          parsed?: Record<string, Json | undefined>;
          used_by_deal_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      screenshots: {
        Row: {
          id: string;
          deal_id: string;
          storage_path: string;
          file_sha256: string | null;
          extracted: Record<string, Json | undefined>;
          created_at: string;
        };
        Insert: {
          id?: string;
          deal_id: string;
          storage_path: string;
          file_sha256?: string | null;
          extracted?: Record<string, Json | undefined>;
          created_at?: string;
        };
        Update: {
          id?: string;
          deal_id?: string;
          storage_path?: string;
          file_sha256?: string | null;
          extracted?: Record<string, Json | undefined>;
          created_at?: string;
        };
        Relationships: [];
      };
      receipts: {
        Row: {
          id: string;
          deal_id: string;
          public_token: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          deal_id: string;
          public_token: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          deal_id?: string;
          public_token?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      append_deal_event: {
        Args: {
          p_deal_id: string;
          p_seq: number;
          p_prev_hash: string;
          p_type: string;
          p_actor: EventActor;
          p_payload: Record<string, Json | undefined>;
          p_evidence_path: string | null;
          p_evidence_hash: string | null;
          p_hash: string;
          p_created_at: string;
          p_new_status?: DealStatus | null;
        };
        Returns: {
          id: string;
          deal_id: string;
          seq: number;
          type: string;
          actor: EventActor;
          payload: Record<string, Json | undefined>;
          evidence_path: string | null;
          evidence_hash: string | null;
          prev_hash: string;
          hash: string;
          created_at: string;
        };
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
