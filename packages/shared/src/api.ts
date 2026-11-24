import {
  BookingStatus,
  EvidenceType,
  InspectionCheckpoint,
  ItemCondition,
  JobStatus,
  StaffStatus
} from './enums.js';
import {
  BookingModel,
  CompletionReceiptModel,
  CustomerModel,
  EvidenceModel,
  ItemInspectionModel,
  ItemModel,
  JobModel,
  StaffModel
} from './models.js';
import {
  CustomerProfileDto,
  CustomerSignupDto,
  CustomerLoginDto,
  StaffLoginDto,
  StaffProfileDto
} from './auth.js';

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface HealthCheckResponse {
  status: 'ok' | 'degraded' | 'error';
  timestamp: string;
  uptime: number;
  application: 'healthy' | 'unhealthy';
  database: 'connected' | 'disconnected';
  storage: 'available' | 'unavailable';
  version: string;
  infrastructure?: {
    storageDriver?: string;
    storagePath?: string;
    storageEndpoint?: string;
  };
}

export interface AuthLoginRequest {
  phone: string;
  role?: 'customer' | 'staff' | 'coordinator';
  password?: string;
}

export interface AuthLoginResponse {
  token: string;
  user: CustomerModel | StaffModel;
  role: 'customer' | 'staff' | 'coordinator';
}

export interface AuthMeResponse {
  role: 'customer' | 'staff' | 'coordinator';
  user: CustomerModel | StaffModel;
}

export interface CustomerSignupRequest extends CustomerSignupDto {}

export interface CustomerSignupResponse {
  token: string;
  customer: CustomerProfileDto;
}

export interface CustomerLoginRequest extends CustomerLoginDto {}

export interface CustomerLoginResponse {
  token: string;
  customer: CustomerProfileDto;
}

export interface StaffLoginRequest extends StaffLoginDto {}

export interface StaffLoginResponse {
  token: string;
  role: 'staff' | 'coordinator';
  user: StaffProfileDto;
}

export interface CreateBookingRequest {
  pickupAddress: string;
  dropoffAddress: string;
  estimatedVolume: number;
  preferredTime: string; // ISO 8601 string
  phone?: string;
  customerId?: string;
  customerNote?: string;
  packageId?: string;
}

export interface CheckinJobRequest {
  pickupCheckinAt: string;
  latitude?: number;
  longitude?: number;
}

export interface CreateItemRequest {
  name: string;
  quantity: number;
}

export interface InspectItemRequest {
  checkpoint: InspectionCheckpoint;
  quantity: number;
  condition: ItemCondition;
  note?: string;
  inspectedAt: string;
}

export interface CompleteJobRequest {
  confirmedByName: string;
  confirmedAt: string;
  note?: string;
  signatureBase64?: string;
}
