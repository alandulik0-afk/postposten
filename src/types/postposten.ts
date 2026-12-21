export type UserRole = 'customer' | 'driver' | 'owner' | 'agent';

export type PackageStatus =
  | 'Registrerat'
  | 'Godkänt'
  | 'Hämtat'
  | 'På väg'
  | 'Ankommit terminal'
  | 'Ute för leverans'
  | 'Levererat'
  | 'Leveransproblem';

export const PACKAGE_STATUSES: PackageStatus[] = [
  'Registrerat',
  'Godkänt',
  'Hämtat',
  'På väg',
  'Ankommit terminal',
  'Ute för leverans',
  'Levererat',
  'Leveransproblem',
];

export type ApprovalStatus = 'Väntar' | 'Godkänd' | 'Avslagen';

export type PositionSource = 'GPS' | 'Manuell registrering' | 'Senast kända position';

export type ServiceType = 'Standard' | 'Express' | 'Ombudspaket' | 'Hemleverans';

export type ShipmentType = 'Brev' | 'Prioritet brev' | 'Paket';

export const SHIPMENT_TYPES: ShipmentType[] = ['Brev', 'Prioritet brev', 'Paket'];

export interface SavedPackageRef {
  trackingNumber: string;
  addedAt: string;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  address?: string;
  postalCode?: string;
  city?: string;
  role: UserRole;
  photoURL?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DriverRecord {
  id: string;
  userId?: string;
  fullName: string;
  email: string;
  phone: string;
  vehicle: string;
  region: string;
  active: boolean;
  createdAt: string;
}

export interface ParcelRecord {
  id: string;
  trackingNumber: string;
  customerId: string;
  customerEmail?: string;
  assignedDriverId?: string;
  assignedDriverEmail?: string;
  assignedDriverName?: string;
  agentId?: string;
  senderName: string;
  senderEmail?: string;
  senderPhone?: string;
  senderAddress: string;
  senderPostalCode?: string;
  senderCity: string;
  pickupLat?: number;
  pickupLng?: number;
  recipientName: string;
  recipientEmail?: string;
  recipientPhone?: string;
  recipientAddress: string;
  recipientPostalCode?: string;
  recipientCity: string;
  deliveryLat?: number;
  deliveryLng?: number;
  weightKg?: number;
  dimensions?: string;
  serviceType?: ServiceType;
  shipmentType?: ShipmentType;
  description?: string;
  status: PackageStatus;
  approvalStatus: ApprovalStatus;
  estimatedDelivery?: string;
  lastLocationLabel: string;
  lastLat?: number;
  lastLng?: number;
  lastPositionSource: PositionSource;
  driverComment?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TrackingEventRecord {
  id: string;
  packageId: string;
  status: string;
  location: string;
  comment?: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  source?: string;
  createdAt: string;
}

export interface PackagePositionRecord {
  id: string;
  packageId: string;
  lat: number;
  lng: number;
  locationLabel: string;
  source: PositionSource;
  note?: string;
  recordedBy: string;
  createdAt: string;
}

export interface PublicTimelineEntry {
  status: string;
  location: string;
  comment?: string;
  source?: string;
  createdAt: string;
}

export interface PublicTrackingRecord {
  trackingNumber: string;
  packageId: string;
  customerId: string;
  assignedDriverEmail?: string;
  status: PackageStatus;
  approvalStatus?: ApprovalStatus;
  serviceType?: ServiceType;
  shipmentType?: ShipmentType;
  originCity: string;
  destinationCity: string;
  lastLocationLabel: string;
  lastPositionSource: PositionSource;
  estimatedDelivery?: string;
  weightKg?: number;
  timeline?: PublicTimelineEntry[];
  updatedAt: string;
}

export type AgentStatus = 'Aktiv' | 'Pausad' | 'Stängd';

export interface AgentRecord {
  id: string;
  name: string;
  businessType: 'Privatperson' | 'Företag';
  orgNumber?: string;
  contactName?: string;
  phone?: string;
  address: string;
  postalCode: string;
  city: string;
  lat?: number;
  lng?: number;
  openingHours: string;
  capacity?: number;
  status: AgentStatus;
  createdAt: string;
}

export type ApplicationStatus = 'Ny ansökan' | 'Komplettering begärd' | 'Godkänd' | 'Avslagen';

export interface AgentApplicationRecord {
  id: string;
  applicantUid?: string;
  applicantType: 'Privatperson' | 'Företag';
  name: string;
  orgNumber?: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  postalCode?: string;
  city: string;
  openingHours?: string;
  spaceDescription?: string;
  motivation?: string;
  status: ApplicationStatus;
  ownerNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export type PageRoute = 'home' | 'track' | 'send' | 'customer' | 'driver' | 'agents' | 'owner';

export function statusColorClass(status: PackageStatus | string): string {
  switch (status) {
    case 'Levererat':
      return 'text-emerald-700';
    case 'Leveransproblem':
      return 'text-[#DC2626]';
    case 'Ute för leverans':
    case 'På väg':
    case 'Hämtat':
      return 'text-[#0052CC]';
    case 'Ankommit terminal':
    case 'Godkänt':
      return 'text-[#0B1220]';
    default:
      return 'text-slate-600';
  }
}

export function statusDotColor(status: PackageStatus | string): string {
  switch (status) {
    case 'Levererat':
      return '#16A34A';
    case 'Leveransproblem':
      return '#DC2626';
    case 'Ute för leverans':
    case 'På väg':
    case 'Hämtat':
      return '#0052CC';
    default:
      return '#0B1220';
  }
}

export function formatDateSv(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('sv-SE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateOnlySv(iso?: string): string {
  if (!iso) return 'Ej fastställd';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('sv-SE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function generateTrackingNumber(): string {
  const year = new Date().getFullYear();
  const num = Math.floor(10000 + Math.random() * 89999);
  return `PP-SE-${year}-${num}`;
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`;
}
