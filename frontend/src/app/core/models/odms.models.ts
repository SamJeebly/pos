export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  error?: {
    code: string;
    message: string;
    details?: Record<string, string>;
  };
}

export interface PaginationMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
  has_next: boolean;
  has_prev: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface OutletRef {
  id: number;
  name: string;
  code: string | null;
  is_active: boolean;
}

export interface UserRef {
  id: number;
  name: string;
  email: string;
  is_active?: boolean;
  role_name?: string | null;
}

export interface AuthUser {
  id: number;
  company_id: number | null;
  company_name: string | null;
  role_id: number;
  role_name: string | null;
  role_code: string | null;
  is_super_admin: boolean;
  is_company_admin: boolean;
  manager_id: number | null;
  manager_name: string | null;
  name: string;
  email: string;
  phone: string | null;
  avatar_url?: string | null;
  is_active: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  permissions: string[];
  assigned_outlets: OutletRef[];
  outlet_ids: number[];
  created_at: string;
  updated_at: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: AuthUser;
}

export interface Company {
  id: number;
  name: string;
  code: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  is_active: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  user_count?: number;
  outlet_count?: number;
  rider_count?: number;
  company_admins?: AuthUser[];
  created_at: string;
  updated_at: string;
}

export interface PermissionItem {
  code: string;
  label: string;
  description: string;
}

export interface PermissionModule {
  module: string;
  label: string;
  super_admin_only: boolean;
  permissions: PermissionItem[];
}

export interface Role {
  id: number;
  company_id: number | null;
  name: string;
  code: string | null;
  description: string | null;
  is_system: boolean;
  is_active: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  permissions: string[];
  user_count: number;
  created_at: string;
  updated_at: string;
}

export interface Outlet {
  id: number;
  company_id: number;
  name: string;
  code: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  is_active: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  rider_count: number;
  managers: UserRef[];
  manager_ids: number[];
  created_at: string;
  updated_at: string;
}

export type RiderCategory = 'OPEN' | 'OUTLET_LINKED';

export interface Rider {
  id: number;
  company_id: number;
  name: string;
  phone: string;
  email: string | null;
  vehicle_type: string | null;
  vehicle_number: string | null;
  category: RiderCategory;
  is_active: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  outlets: OutletRef[];
  outlet_ids: number[];
  created_at: string;
  updated_at: string;
}

export interface DashboardSummary {
  scope: 'GLOBAL' | 'COMPANY' | 'OUTLET_SCOPED';
  company?: Company | null;
  stats: Record<string, number>;
  recent_companies?: Company[];
}
