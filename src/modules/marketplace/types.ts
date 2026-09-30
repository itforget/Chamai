export type Category = string;
export type ServiceType = string;
export type ServiceOption = { id: ServiceType; label: string };
export type ServiceGroup = {
  id: Category;
  label: string;
  description: string;
  services: ServiceOption[];
};
export type BookingStatus =
  "pending" | "confirmed" | "in_progress" | "completed" | "cancelled";
export type CustomerAddress = {
  id: string;
  label: string;
  address: string;
  neighborhood: string;
  latitude?: number;
  longitude?: number;
  notes: string;
  isDefault: boolean;
};
export type ProfessionalSubscription = {
  status: "trial" | "active" | "cancelled";
  trialEndsAt: string;
  currentPeriodEndsAt?: string;
};
export type ProfessionalGalleryImage = {
  id: string;
  url: string;
};
export type Professional = {
  id: string;
  professionalId: string;
  userId?: string;
  name: string;
  category: Category;
  serviceType: ServiceType;
  title: string;
  bio: string;
  neighborhoods: string[];
  price: number;
  duration: number;
  buffer: number;
  status: "active" | "paused";
  rating: number;
  reviewCount: number;
  initials: string;
  avatarUrl?: string;
  gallery?: ProfessionalGalleryImage[];
};
export type Schedule = {
  professionalId: string;
  weekday: number;
  start: number;
  end: number;
};
export type BusyInterval = {
  id: string;
  professionalId: string;
  start: string;
  end: string;
  kind: "booking" | "manual";
};
export type Booking = {
  id: string;
  professionalId: string;
  professionalServiceId?: string;
  customerId: string;
  customerName?: string;
  customerPhone?: string;
  professionalName: string;
  serviceTitle: string;
  start: string;
  end: string;
  price: number;
  neighborhood: string;
  address: string;
  locationLatitude?: number;
  locationLongitude?: number;
  notes: string;
  status: BookingStatus;
  createdAt: string;
  updatedAt: string;
  rescheduledFromId?: string;
  cancellationReason?: string;
  cancelledBy?: string;
  rating?: number;
  review?: string;
};
export type Viewer = {
  id: string;
  name: string;
  email: string;
  professionalId?: string;
  firstName?: string;
  lastName?: string;
  cpf?: string;
  birthDate?: string;
  phone?: string;
  subscription?: ProfessionalSubscription;
  subscriptionCheckedAt?: string;
  billingEnabled?: boolean;
  billingCustomerPresent?: boolean;
};
export type MarketplaceData = {
  categories: Omit<ServiceGroup, "services">[];
  serviceGroups: ServiceGroup[];
  neighborhoods: string[];
  professionals: Professional[];
  schedules: Schedule[];
  busy: BusyInterval[];
  bookings: Booking[];
  savedAddresses: CustomerAddress[];
  favoriteIds: string[];
  viewer: Viewer | null;
  error?: string;
};
