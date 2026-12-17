import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("Missing Supabase environment variables");
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

/** Database types matching the schema */
export type DbWorld = {
  id: string;
  owner_id: string;
  slug: string;
  is_public: boolean;
  data: string; // JSON string for all world data (ownerName, terrain, pitch, center, home, keepsakes)
  created_at: string;
  updated_at: string;
};

export type DbBuilding = {
  id: string;
  world_id: string;
  slug: string;
  type: string;
  name: string;
  one_liner: string;
  status: "active" | "past" | "lab";
  hex_q: number;
  hex_r: number;
  style?: string | null;
  grounds?: string | null;
  accent_color?: string | null;
  category?: string | null;
  parent_id?: string | null;
  spot_x?: number | null;
  spot_z?: number | null;
  client?: string | null;
  showcase_template?: string | null;
  showcase_tagline?: string | null;
  showcase_data?: string | null; // JSON string for template-specific data
  created_at: string;
  updated_at: string;
};

export type DbBuildingCta = {
  id: string;
  building_id: string;
  label: string;
  url: string;
  is_primary: boolean;
  sort_order: number;
};

export type DbBuildingResident = {
  id: string;
  building_id: string;
  name: string;
  profile_id?: string;
  sort_order: number;
};

export type DbProfile = {
  id: string;
  email?: string;
  display_name: string;
  avatar_url?: string;
  created_at: string;
  updated_at: string;
};
