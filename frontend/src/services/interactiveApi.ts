import { api } from '../api/client';

export interface Interaction {
  id: number;
  lecture_id: number;
  type: string;
  timestamp_ms: number;
  end_timestamp_ms?: number | null;
  checkpoint_slot?: number;
  pause_on_trigger: boolean;
  is_required: boolean;
  title?: string;
  config_json: {
    question?: string;
    options?: string[];
    correct_option_idx?: number;
    explanation?: string;
    points?: number;
    checkpoint_slot?: number;
    [key: string]: any;
  };
  order_index?: number;
  status: string;
  student_response?: {
    response: any;
    is_correct: boolean | null;
    score: number;
    time_spent_seconds?: number;
  };
}

export interface InteractiveLesson {
  id: number;
  title: string;
  content_type: string;
  video_source_type: string;
  video_url: string;
  youtube_video_id?: string;
  hls_playlist_url?: string;
  duration_seconds: number;
  thumbnail_url?: string;
  course_id?: number;
  course_title?: string;
  course_slug?: string;
  section_title?: string;
  subject_name?: string;
  show_checkpoints_to_students: boolean;
  randomize_pool: boolean;
  questions_per_student: number;
  allow_ai_doubt: boolean;
  allow_comments: boolean;
  enable_attendance: boolean;
  attendance_threshold_seconds: number;
  my_completion_percentage?: number;
  my_last_watched_ms?: number;
  my_max_watched_ms?: number;
  my_watch_time_seconds?: number;
  my_attendance_marked?: boolean;
  my_is_completed?: boolean;
  student_progress?: {
    last_watched_ms: number;
    max_watched_ms: number;
    watch_time_seconds: number;
    completion_percentage: number;
    is_completed: boolean;
    attendance_marked: boolean;
    attendance_marked_at?: string | null;
  } | null;
}

export type Lesson = InteractiveLesson;

export interface AiCreditBalanceData {
  is_unlimited: boolean;
  credits_remaining: number;
  total_allocated: number;
  credits_used: number;
  is_exhausted: boolean;
}

export interface FaqItem {
  id: number;
  question: string;
  answer: string;
  category: string;
}

export interface InteractiveLectureResponse {
  status: string;
  data: {
    lesson: InteractiveLesson;
    interactions: Interaction[];
    all_interactions_count: number;
    faqs: FaqItem[];
  };
}

// 1. Fetch lecture details with interactions
export const getInteractiveLecture = (lectureId: number) => {
  return api.get<InteractiveLectureResponse>(`/interactive/lectures/${lectureId}`);
};

// 2. Update lecture settings
export const updateLectureSettings = (lectureId: number, settings: {
  show_checkpoints_to_students?: boolean;
  randomize_pool?: boolean;
  questions_per_student?: number;
  allow_ai_doubt?: boolean;
  allow_comments?: boolean;
  enable_attendance?: boolean;
  attendance_threshold_seconds?: number;
}) => {
  return api.put(`/interactive/lectures/${lectureId}/settings`, settings);
};

// 3. Interactions CRUD
export const createInteraction = (data: {
  lecture_id: number;
  type: string;
  timestamp_ms: number;
  end_timestamp_ms?: number | null;
  checkpoint_slot?: number;
  pause_on_trigger?: boolean;
  is_required?: boolean;
  title?: string;
  config_json: any;
}) => {
  return api.post('/interactive/interactions', data);
};

export const updateInteraction = (interactionId: number, data: {
  title?: string;
  timestamp_ms?: number;
  end_timestamp_ms?: number | null;
  checkpoint_slot?: number;
  pause_on_trigger?: boolean;
  is_required?: boolean;
  status?: string;
  config_json?: any;
}) => {
  return api.put(`/interactive/interactions/${interactionId}`, data);
};

export const deleteInteraction = (interactionId: number) => {
  return api.delete(`/interactive/interactions/${interactionId}`);
};

// 4. Student interaction submission
export const submitInteractionResponse = (data: {
  interaction_id: number;
  lecture_id?: number;
  lesson_id?: number;
  response_json: any;
  time_spent_seconds?: number;
}) => {
  return api.post('/interactive/interactions/submit', {
    ...data,
    lecture_id: data.lecture_id || data.lesson_id,
  });
};

// 5. AI Auto-Convert
export const convertLectureAi = (data: {
  lecture_id: number;
  video_duration_seconds?: number;
  transcript_text?: string;
  target_quiz_count?: number;
}) => {
  return api.post('/interactive/ai/convert', data);
};

// 6. AI Doubt Clarifier
export const askAiDoubt = (data: {
  lecture_id?: number;
  lesson_id?: number;
  video_timestamp_ms: number;
  question: string;
  voice_mode?: boolean;
  language?: string;
}) => {
  return api.post('/interactive/ai/doubt', {
    lecture_id: data.lecture_id || data.lesson_id,
    video_timestamp_ms: data.video_timestamp_ms,
    question: data.question,
    voice_mode: data.voice_mode || false,
    language: data.language || 'en'
  });
};

export const getAiCreditBalance = async () => {
  return Promise.resolve({
    data: {
      success: true,
      data: {
        is_unlimited: true,
        credits_remaining: 100,
        total_allocated: 100,
        credits_used: 0,
        is_exhausted: false,
      } as AiCreditBalanceData,
    },
  });
};

export const transcribeVoiceAudio = async (audioBlob: Blob) => {
  const formData = new FormData();
  formData.append('audio_file', audioBlob, 'doubt_voice.wav');
  try {
    return await api.post('/interactive/ai/transcribe-voice', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  } catch {
    return { data: { success: false, data: { text: '' } } };
  }
};

// 7. FAQs
export const getLectureFaqs = (lectureId: number) => {
  return api.get(`/interactive/lectures/${lectureId}/faqs`);
};

export const addLectureFaq = (lectureId: number, data: {
  question: string;
  answer: string;
  category?: string;
  sort_order?: number;
}) => {
  return api.post(`/interactive/lectures/${lectureId}/faqs`, data);
};

export const deleteLectureFaq = (lectureId: number, faqId: number) => {
  return api.delete(`/interactive/lectures/${lectureId}/faqs/${faqId}`);
};

export const generateLectureFaqs = (lectureId: number, count: number = 3) => {
  return api.post(`/interactive/lectures/${lectureId}/faqs/generate`, { lecture_id: lectureId, count });
};

// 8. Progress Sync
export const syncLearningProgress = (data: {
  lecture_id?: number;
  lesson_id?: number;
  current_time_ms?: number;
  last_watched_ms?: number;
  duration_ms?: number;
  max_watched_ms?: number;
  watch_time_seconds?: number;
  completion_percentage?: number;
  is_completed?: boolean;
}) => {
  return api.post('/interactive/progress/sync', {
    lecture_id: data.lecture_id || data.lesson_id,
    current_time_ms: data.current_time_ms ?? data.last_watched_ms ?? 0,
    duration_ms: data.duration_ms ?? 0,
    is_completed: data.is_completed ?? false,
    watch_time_seconds: data.watch_time_seconds,
    max_watched_ms: data.max_watched_ms,
    completion_percentage: data.completion_percentage,
  });
};

// 9. Analytics
export const getLectureAnalytics = (lectureId: number) => {
  return api.get(`/interactive/analytics/${lectureId}`);
};
