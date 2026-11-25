import { api } from '../api/client';

export interface UserAiKeyStatus {
  is_set: boolean;
  provider: string;
  masked_key?: string | null;
  is_valid: boolean;
  last_verified_at?: string | null;
  fallback_mode?: string;
}

export const getUserAiKey = async (): Promise<UserAiKeyStatus> => {
  const res = await api.get('/user/ai-key');
  return res.data?.data || {
    is_set: false,
    provider: 'gemini',
    is_valid: false,
    fallback_mode: 'campus_local',
  };
};

export const saveUserAiKey = async (apiKey: string): Promise<UserAiKeyStatus> => {
  const res = await api.post('/user/ai-key', {
    api_key: apiKey.trim(),
    provider: 'gemini',
  });
  return res.data?.data;
};

export const deleteUserAiKey = async (): Promise<void> => {
  await api.delete('/user/ai-key');
};
