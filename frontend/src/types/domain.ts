export type AppLang = 'uk' | 'en';
export type AppTheme = 'dark' | 'light';
export type SpeechLang = 'uk-UA' | 'en-US';
export type TranslateFn = (key: string, fallback?: string) => string;

export interface UserProfile {
  id: number;
  email: string;
  is_pro: boolean;
  spin_count?: number | undefined;
  spins_remaining?: number | undefined;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type?: string;
}

export interface ValidationErrorDetail {
  loc?: unknown[];
  type?: string;
  msg?: string;
  ctx?: Record<string, unknown>;
}

export interface NormalizedValidationError {
  field: string;
  type: string;
  msg: string;
  ctx: Record<string, unknown>;
}

export interface ApiErrorPayload {
  detail?: string | ValidationErrorDetail[];
  message?: string;
}

export type PacingZone = 'warming_up' | 'too_slow' | 'optimal' | 'too_fast';
export type EstimationMethod = 'speech_api' | 'audio_burst';
export type TimingStatus = 'on_time' | 'overtime';
export type TimerStatus = 'idle' | 'normal' | 'warning' | 'overtime';

export interface PacingPoint {
  sec?: number;
  t?: number;
  wpm: number;
}

export type FillerBreakdown = Record<string, number>;

export interface PresentationCreatePayload {
  title: string;
  target_duration_sec: number;
  actual_duration_sec: number;
  word_count: number;
  wpm: number;
  pause_count: number;
  total_pause_sec: number;
  estimation_method: EstimationMethod;
  score: number;
  filler_count: number;
  top_fillers_json: string;
  pacing_timeline_json: string;
  verdict: string;
}

export interface PresentationItem {
  id: number;
  title: string;
  created_at: string;
  target_duration_sec: number;
  actual_duration_sec: number;
  word_count: number;
  wpm: number | null;
  pause_count: number | null;
  total_pause_sec: number | null;
  estimation_method: EstimationMethod;
  timing_status?: 'on_time' | 'under_time' | 'overtime' | undefined;
  pacing_status?: 'optimal' | 'too_slow' | 'too_fast' | undefined;
  is_analytics_locked?: boolean | undefined;
  score: number | null;
  filler_count: number | null;
  top_fillers_json: string | null;
  pacing_timeline_json: string | null;
  verdict: string | null;
  locked?: boolean | undefined;
}

export interface DashboardStats {
  total_sessions?: number;
  total_practice_sec?: number;
  total_presentations?: number;
  avg_wpm: number | null;
  avg_pauses: number | null;
}

export interface DashboardResponse {
  is_pro: boolean;
  stats: DashboardStats;
  items: PresentationItem[];
  locked_history_count: number;
}

export interface SlotSpinResponse {
  reels: string[];
  is_jackpot?: boolean | undefined;
  is_pro?: boolean | undefined;
  spin_count?: number | undefined;
  spins_remaining?: number | undefined;
}

export interface FillerDictionaryResponse {
  words: string[];
}
