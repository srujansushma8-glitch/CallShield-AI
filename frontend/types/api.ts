export interface User {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

export interface AuthResponse {
  user: User;
  csrf_token: string;
  message: string;
}

export interface DetectedSignal {
  id?: string;
  signal_id: string;
  name: string;
  description: string;
  evidence: string;
  severity: "low" | "medium" | "high" | "critical" | string;
  raw_points: number;
  assigned_points: number;
  explanation: string;
}

export interface AiSecondOpinion {
  status: string;
  provider: string;
  summary: string;
  signal_explanations: string[];
  alternative_explanations: string[];
  safety_recommendations: string[];
}

export interface ScanResult {
  id: string;
  user_id: string;
  family_id: string | null;
  communication_type: string;
  input_text: string;
  input_hash: string;
  risk_score: number;
  risk_category:
    "low_indicators" | "moderate_indicators" | "high_indicators" | "critical_indicators" | string;
  identity_verification_status: string;
  detected_signals: DetectedSignal[];
  ai_second_opinion: AiSecondOpinion | null;
  suggested_next_steps: string[];
  limitations: string[];
  saved: boolean;
  created_at: string;
}

export interface ScanListResponse {
  items: ScanResult[];
  total: number;
  page: number;
  page_size: number;
}

export interface FamilyGroup {
  id: string;
  name: string;
  description: string | null;
  created_by_id: string;
  require_callback_verification: boolean;
  safe_word_cooldown_seconds: number;
  created_at: string;
  updated_at: string;
  current_user_role: "admin" | "member" | string | null;
  has_active_safe_word: boolean;
  member_count: number;
  trusted_contact_count: number;
}

export interface FamilyMember {
  id: string;
  family_id: string;
  user_id: string | null;
  invited_email: string;
  display_name: string | null;
  role: "admin" | "member" | string;
  status: "active" | "invited" | "revoked" | string;
  created_at: string;
}

export interface TrustedContact {
  id: string;
  family_id: string;
  name: string;
  relationship_label: string;
  phone_number: string;
  email: string | null;
  verification_channel: string;
  notes: string | null;
  created_at: string;
}

export interface FamilyDetailResponse {
  family: FamilyGroup;
  members: FamilyMember[];
  trusted_contacts: TrustedContact[];
}

export interface SafeWordStatus {
  family_id: string;
  configured: boolean;
  version: number;
  hint: string | null;
  rotated_at: string | null;
  safety_notice: string;
}

export interface ChallengeQuestion {
  id: string;
  family_id: string;
  question_text: string;
  is_active: boolean;
  created_at: string;
}

export interface VerificationAttempt {
  id: string;
  family_id: string;
  method: string;
  success: boolean;
  failure_reason: string | null;
  cooldown_until: string | null;
  created_at: string;
}

export interface SafeWordOverview {
  status: SafeWordStatus;
  challenge_questions: ChallengeQuestion[];
  recent_attempts: VerificationAttempt[];
}

export interface VerifyResponse {
  verified: boolean;
  method: string;
  message: string;
  identity_guarantee: string;
  independent_callback_procedure: string;
  remaining_attempts_before_cooldown: number;
  cooldown_until: string | null;
}

export interface Incident {
  id: string;
  user_id: string;
  family_id: string | null;
  scan_id: string | null;
  title: string;
  description: string;
  channel: string;
  claimed_identity: string | null;
  severity: string;
  status: string;
  callback_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface IncidentListResponse {
  items: Incident[];
  total: number;
  page: number;
  page_size: number;
}

export interface DrillScenario {
  id: string;
  slug: string;
  title: string;
  difficulty: "beginner" | "intermediate" | "advanced" | string;
  category: string;
  introduction: string;
  simulated_conversation: { speaker: string; line: string }[];
  options: { id: string; label: string }[];
  max_points: number;
  completed: boolean;
  best_points: number;
}

export interface DrillAttemptResult {
  id: string;
  scenario_id: string;
  selected_option_id: string;
  is_correct: boolean;
  points_earned: number;
  max_points: number;
  feedback: string;
  correct_option_id: string;
  correct_procedure: string;
  explanation: string;
  created_at: string;
}

export interface DrillProgress {
  total_scenarios: number;
  completed_scenarios: number;
  correct_scenarios: number;
  total_attempts: number;
  total_points_earned: number;
  max_possible_points: number;
  completion_percent: number;
  by_difficulty: Record<string, { total: number; completed: number }>;
}

export interface VoiceAnalyzeResponse {
  id: string;
  original_filename: string;
  content_type: string;
  file_size_bytes: number;
  sha256_hash: string;
  audio_metadata: Record<string, unknown>;
  transcript_text: string | null;
  transcription_source: string;
  forensics_status: string;
  forensics_notes: string;
  scam_analysis:
    | (Omit<ScanResult, "id" | "user_id" | "family_id" | "input_text" | "saved" | "created_at"> & {
        scan_id?: string;
      })
    | null;
  playback_url: string;
  verification_warning: string;
  created_at: string;
}

export interface AnalyticsOverview {
  total_scans: number;
  high_risk_scans: number;
  reported_incidents: number;
  verification_attempts: number;
  successful_verifications: number;
  family_training_completion_percent: number;
  risk_distribution: { category: string; label: string; count: number }[];
  signal_frequency: { signal_id: string; name: string; count: number }[];
  recent_activity: {
    id: string;
    activity_type: string;
    title: string;
    detail: string;
    severity_or_status: string;
    created_at: string;
  }[];
}

export interface ProofCodeMe {
  code: string;
  seconds_remaining: number;
  step_seconds: number;
  rotation_counter: number;
}

export interface ProofRotateResponse {
  rotation_counter: number;
  message: string;
}

export interface ProofVerifyResponse {
  verified: boolean;
  member_display_name: string | null;
  message: string;
}

export interface ProofVerificationEvent {
  id: string;
  family_id: string;
  verifier_member_id: string | null;
  target_member_id: string | null;
  verifier_display_name: string;
  target_display_name: string | null;
  verified: boolean;
  created_at: string;
}

export interface ProofHistoryListResponse {
  items: ProofVerificationEvent[];
  total: number;
  page: number;
  page_size: number;
}

export type ApprovalActionType = "money_transfer" | "share_otp" | "change_bank_details" | "other";

export type ApprovalStatus = "pending" | "approved" | "rejected" | "expired" | "cancelled";

export interface ActionApproval {
  id: string;
  family_id: string;
  requester_id: string;
  requester_display_name: string;
  approver_id: string | null;
  approver_display_name: string | null;
  action_type: ApprovalActionType;
  amount: string | number | null;
  note: string;
  status: ApprovalStatus;
  cooling_off_until: string;
  expires_at: string;
  decided_at: string | null;
  created_at: string;
  can_proceed: boolean;
  cooling_off_remaining_seconds: number;
}

export interface ActionApprovalListResponse {
  items: ActionApproval[];
  total: number;
  page: number;
  page_size: number;
  server_now: string;
}
