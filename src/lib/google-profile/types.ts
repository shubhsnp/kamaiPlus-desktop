export type DayOfWeek = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface BusinessDayHours {
  open: string;   // e.g. "09:00"
  close: string;  // e.g. "21:00"
  closed: boolean;
}

export type WeeklyHours = Record<DayOfWeek, BusinessDayHours>;

export interface GoogleBusinessProfile {
  id: string;
  business_id: string;
  business_name: string;
  category: string;
  phone: string;
  whatsapp_phone: string;
  address: string;
  city: string;
  pincode: string;
  description: string;
  google_maps_url: string;
  google_review_url: string;
  place_id?: string;
  review_invites_sent?: number;
  monthly_review_goal?: number;
  highlights: string[];
  hours: WeeklyHours;
  review_message_template: string;
  created_at: string;
  updated_at: string;
}

export type GooglePostType = 'offer' | 'update' | 'festival' | 'event';

export interface GoogleProfilePost {
  id: string;
  business_id: string;
  post_type: GooglePostType;
  title: string;
  content: string;
  offer_code?: string;
  created_at: string;
}

export interface ProfileChecklistItem {
  id: string;
  label: string;
  labelMr: string;
  done: boolean;
  targetTab: 'reviews' | 'posts' | 'replies' | 'info';
}
