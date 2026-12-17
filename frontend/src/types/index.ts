export interface User {
  id: number;
  email: string;
  full_name: string;
  role: 'STUDENT' | 'INSTRUCTOR' | 'ADMIN';
  avatar_url?: string;
  headline?: string;
  bio?: string;
  phone?: string;
  is_college_student: boolean;
  college_computer_code?: number;
  college_enrollment_no?: string;
  created_at?: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  icon?: string;
  description?: string;
  sort_order: number;
}

export interface LectureSummary {
  id: number;
  title: string;
  content_type: 'VIDEO' | 'ARTICLE' | 'QUIZ' | 'RESOURCE';
  video_source_type?: 'LOCAL' | 'YOUTUBE' | 'NONE';
  youtube_video_id?: string;
  hls_playlist_url?: string;
  video_thumbnail_url?: string;
  video_status?: 'READY' | 'PROCESSING' | 'FAILED' | 'NONE';
  video_processing_progress?: number;
  video_duration_seconds: number;
  is_previewable: boolean;
  sort_order: number;
}

export interface SectionSummary {
  id: number;
  title: string;
  sort_order: number;
  lectures: LectureSummary[];
}

export interface Review {
  id: number;
  rating: number;
  review_text?: string;
  created_at?: string;
  user?: User;
}

export interface CourseCard {
  id: number;
  title: string;
  slug: string;
  subtitle?: string;
  category_id: number;
  category_name?: string;
  instructor?: User;
  thumbnail_url?: string;
  level: 'ALL' | 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  price: number;
  discounted_price: number;
  is_free: boolean;
  has_certificate: boolean;
  rating_avg: number;
  rating_count: number;
  total_lectures: number;
  total_duration_minutes: number;
}

export interface CourseDetail extends CourseCard {
  description?: string;
  preview_video_url?: string;
  language: string;
  passing_percentage: number;
  what_you_will_learn?: string[];
  requirements?: string[];
  tags?: string[];
  sections: SectionSummary[];
  reviews: Review[];
  is_enrolled: boolean;
  enrollment_id?: number;
  progress_percentage?: number;
}

export interface PlayerLecture {
  id: number;
  section_id: number;
  title: string;
  content_type: 'VIDEO' | 'ARTICLE' | 'QUIZ' | 'RESOURCE';
  video_source_type?: 'LOCAL' | 'YOUTUBE' | 'NONE';
  youtube_video_id?: string;
  hls_playlist_url?: string;
  video_thumbnail_url?: string;
  video_status?: 'READY' | 'PROCESSING' | 'FAILED' | 'NONE';
  video_processing_progress?: number;
  video_duration_seconds: number;
  article_body?: string;
  resource_url?: string;
  is_previewable: boolean;
  sort_order: number;
  is_completed: boolean;
  watch_time_seconds: number;
  quiz_id?: number;
}

export interface PlayerSection {
  id: number;
  title: string;
  sort_order: number;
  lectures: PlayerLecture[];
}

export interface EnrolledCoursePlayer {
  course_id: number;
  title: string;
  slug: string;
  thumbnail_url?: string;
  instructor_name: string;
  progress_percentage: number;
  is_completed: boolean;
  has_certificate: boolean;
  certificate_no?: string;
  certificate_hash?: string;
  sections: PlayerSection[];
  current_lecture_id?: number;
}

export interface EnrolledCourseCard {
  enrollment_id: number;
  course_id: number;
  title: string;
  slug: string;
  thumbnail_url?: string;
  instructor_name: string;
  progress_percentage: number;
  status: string;
  enrolled_at: string;
  has_certificate: boolean;
  certificate_hash?: string;
}

export interface QuizOption {
  id: number;
  option_text: string;
  sort_order: number;
}

export interface QuizQuestion {
  id: number;
  question_text: string;
  question_type: string;
  points: number;
  sort_order: number;
  options: QuizOption[];
}

export interface QuizDetail {
  id: number;
  course_id: number;
  lecture_id?: number;
  title: string;
  description?: string;
  passing_percentage: number;
  time_limit_minutes: number;
  max_attempts: number;
  total_questions: number;
  attempts_used: number;
  highest_score?: number;
  has_passed: boolean;
  questions: QuizQuestion[];
}

export interface QuizQuestionResult {
  question_id: number;
  question_text: string;
  selected_option_id?: number | number[];
  correct_option_id: number | number[];
  is_correct: boolean;
  explanation?: string;
}

export interface QuizSubmissionResponse {
  quiz_id: number;
  attempt_id: number;
  total_questions: number;
  correct_answers: number;
  score_percentage: number;
  passing_percentage: number;
  is_passed: boolean;
  certificate_unlocked: boolean;
  certificate_hash?: string;
  question_results: QuizQuestionResult[];
}

export interface PayUCheckoutForm {
  action_url: string;
  key: string;
  txnid: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
  phone: string;
  surl: string;
  furl: string;
  hash: string;
  udf1: string;
  udf2: string;
  udf3: string;
  udf4: string;
  udf5: string;
}

export interface Certificate {
  id: number;
  certificate_no: string;
  course_id: number;
  course_title: string;
  student_name: string;
  instructor_name: string;
  issue_date: string;
  grade_percentage: number;
  verification_hash: string;
  verification_url: string;
  pdf_download_url: string;
}

export interface PublicCertificateVerify {
  is_valid: boolean;
  certificate_no: string;
  student_name: string;
  course_title: string;
  instructor_name: string;
  institution_name: string;
  issue_date: string;
  grade_percentage: number;
  verification_hash: string;
  status: string;
}

export interface InstructorCourse {
  id: number;
  title: string;
  slug: string;
  subtitle?: string;
  category_id: number;
  category_name?: string;
  level: 'ALL' | 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  price: number;
  discounted_price: number;
  is_free: boolean;
  is_published: boolean;
  thumbnail_url?: string;
  total_students: number;
  total_sections: number;
  total_lectures: number;
  total_revenue: number;
  created_at?: string;
}

export interface InstructorStudentProgress {
  enrollment_id: number;
  user_id: number;
  full_name: string;
  email: string;
  is_college_student: boolean;
  college_enrollment_no?: string;
  progress_percentage: number;
  status: string;
  enrolled_at: string;
  has_certificate: boolean;
  certificate_hash?: string;
}

export interface InstructorStats {
  total_courses: number;
  total_students: number;
  total_lectures: number;
  total_revenue: number;
}

