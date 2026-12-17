import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Mic, Volume2, X, Sparkles, AlertCircle, ArrowRight, Play, Check
} from 'lucide-react';
import { 
  askAiDoubt, getAiCreditBalance, 
  AiCreditBalanceData 
} from '../../services/interactiveApi';

interface VoiceAiTutorOverlayProps {
  lessonId: number;
  lessonTitle?: string;
  subjectName?: string;
  currentTimestampMs: number;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onResumeVideo: () => void;
  onCreditsUpdated?: (creditsRemaining: number) => void;
}

type VoiceState = 'IDLE' | 'LISTENING' | 'THINKING' | 'SPEAKING' | 'FINISHED' | 'ERROR';

export const VoiceAiTutorOverlay: React.FC<VoiceAiTutorOverlayProps> = ({
  lessonId,
  currentTimestampMs,
  isOpen,
  onOpen,
  onClose,
  onResumeVideo,
  onCreditsUpdated
}) => {
  const [state, setState] = useState<VoiceState>('IDLE');
  const [transcript, setTranscript] = useState<string>('');
  const [spokenAnswer, setSpokenAnswer] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [listenTimer, setListenTimer] = useState<number>(0);
  const [creditBalance, setCreditBalance] = useState<AiCreditBalanceData | null>(null);
  const [speechLang, setSpeechLang] = useState<'en-IN' | 'hi-IN'>('en-IN');

  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<any>(null);
  const silenceTimeoutRef = useRef<any>(null);
  const autoResumeTimeoutRef = useRef<any>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAudioUrlRef = useRef<string | null>(null);
  const isOpenRef = useRef<boolean>(isOpen);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  // Fetch credits
  const fetchCredits = useCallback(async () => {
    try {
      const res = await getAiCreditBalance();
      if (res.data?.data) {
        setCreditBalance(res.data.data);
        if (onCreditsUpdated && !res.data.data.is_unlimited) {
          onCreditsUpdated(res.data.data.credits_remaining);
        }
      }
    } catch (err) {
      console.warn('Could not fetch AI credits:', err);
    }
  }, [onCreditsUpdated]);

  const isOutOfCredits = creditBalance && !creditBalance.is_unlimited && creditBalance.credits_remaining <= 0;

  // Stop all audio & media
  const stopAllAudio = useCallback(() => {
    if (ttsAudioRef.current) {
      try {
        ttsAudioRef.current.onended = null;
        ttsAudioRef.current.onerror = null;
        ttsAudioRef.current.pause();
        ttsAudioRef.current.currentTime = 0;
      } catch (e) {}
      ttsAudioRef.current = null;
    }
    if (ttsAudioUrlRef.current) {
      URL.revokeObjectURL(ttsAudioUrlRef.current);
      ttsAudioUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
    if (autoResumeTimeoutRef.current) clearTimeout(autoResumeTimeoutRef.current);

    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (e) {}
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current.stream.getTracks().forEach(t => t.stop());
      } catch (e) {}
    }
  }, []);

  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);

  // Preload and cache natural voices for Chrome / Edge / Safari
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const loadVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        if (voices && voices.length > 0) {
          setAvailableVoices(voices);
        }
      };

      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopAllAudio();
    };
  }, [stopAllAudio]);

  // When opened, start listening immediately
  useEffect(() => {
    if (isOpen) {
      fetchCredits();
      startListening(speechLang);
    } else {
      stopAllAudio();
      setState('IDLE');
    }
  }, [isOpen]);

  const startListening = (lang: 'en-IN' | 'hi-IN' = speechLang) => {
    if (isOutOfCredits) {
      setState('ERROR');
      setErrorMessage('0 AI credits remaining');
      return;
    }

    stopAllAudio();
    setState('LISTENING');
    setTranscript('');
    setListenTimer(0);
    setErrorMessage(null);

    timerIntervalRef.current = setInterval(() => {
      setListenTimer(prev => prev + 1);
    }, 1000);

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.lang = lang;

        recognition.onresult = (event: any) => {
          const currentText = Array.from(event.results)
            .map((res: any) => res[0].transcript)
            .join('');
          setTranscript(currentText);

          if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
          if (currentText.trim().length > 3) {
            silenceTimeoutRef.current = setTimeout(() => {
              handleDoneSpeaking(currentText);
            }, 1500);
          }
        };

        recognition.onerror = (e: any) => {
          if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
          if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
          setState('ERROR');
          if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
            setErrorMessage('Mic access denied');
          } else if (e.error === 'no-speech') {
            setErrorMessage('No speech detected. Try again.');
          } else if (e.error === 'audio-capture') {
            setErrorMessage('No microphone found');
          } else if (e.error === 'network') {
            setErrorMessage('Speech recognition network error');
          } else {
            setErrorMessage(`Voice error: ${e.error || 'unavailable'}`);
          }
        };

        recognition.start();
        recognitionRef.current = recognition;
        return;
      } catch (err) {
        console.warn('SpeechRecognition failed, falling back to MediaRecorder:', err);
      }
    }

    // Browser does not support Web Speech API
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    setState('ERROR');
    setErrorMessage('Voice mic requires Chrome/Edge Web Speech support. Use Ask AI Doubt drawer to type.');
  };

  const handleDoneSpeaking = (manualText?: string) => {
    const textToProcess = (manualText || transcript).trim();
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);

    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (e) {}
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current.stream.getTracks().forEach(t => t.stop());
      } catch (e) {}
      return;
    }

    if (!textToProcess) {
      setState('ERROR');
      setErrorMessage('No speech heard');
      return;
    }

    handleProcessDoubt(textToProcess);
  };

  const handleProcessDoubt = async (questionText: string) => {
    setState('THINKING');
    setErrorMessage(null);

    try {
      const res = await askAiDoubt({
        lesson_id: lessonId,
        video_timestamp_ms: currentTimestampMs,
        question: questionText,
        voice_mode: true,
        language: speechLang === 'hi-IN' ? 'hi' : 'en'
      });

      if (res.data && res.data.data) {
        const doubtData = res.data.data;
        const answerText = doubtData.answer || "Understood. Continuing lecture.";
        setSpokenAnswer(answerText);

        if (doubtData.credits_remaining !== undefined && doubtData.credits_remaining !== null) {
          setCreditBalance(prev => prev ? {
            ...prev,
            credits_remaining: doubtData.credits_remaining!,
            credits_used: prev.credits_used + 1,
            is_exhausted: doubtData.credits_remaining! <= 0
          } : null);
          if (onCreditsUpdated) onCreditsUpdated(doubtData.credits_remaining!);
        }

        if (!isOpenRef.current) return;
        speakExplanation(
          answerText,
          doubtData.language,
          doubtData.audio_base64,
          doubtData.audio_mime
        );
      }
    } catch (err: any) {
      console.error('Error querying voice AI tutor:', err);
      setState('ERROR');
      setErrorMessage(err.response?.data?.detail || "Could not reach AI Tutor");
    }
  };

  const speakWithBrowserSynthesis = (textToSpeak: string, languageHint?: string) => {
    if (!('speechSynthesis' in window)) {
      handleFinishedAndResume();
      return;
    }

    window.speechSynthesis.cancel();
    setState('SPEAKING');

    const isHindi = Boolean(
      /[\u0900-\u097F]/.test(textToSpeak) || 
      languageHint === 'hi' || 
      speechLang === 'hi-IN'
    );

    const cleanText = textToSpeak.replace(/[*_#`~>\[\]]/g, '').trim();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = isHindi ? 0.95 : 1.0;
    utterance.pitch = 1.0;
    utterance.lang = isHindi ? 'hi-IN' : 'en-IN';

    const voices = availableVoices.length > 0 ? availableVoices : window.speechSynthesis.getVoices();
    let selectedVoice: SpeechSynthesisVoice | undefined;

    if (isHindi) {
      // Find best natural native Hindi voice
      selectedVoice = voices.find(v => 
        v.lang === 'hi-IN' || v.lang.startsWith('hi') ||
        v.name.includes('Swara') || v.name.includes('Madhur') ||
        v.name.includes('Kalpana') || v.name.includes('Hemant') ||
        v.name.toLowerCase().includes('hindi') || v.name.includes('Google हिन्दी')
      );
    } else {
      // Find Indian English voice first, then natural English voices
      selectedVoice = voices.find(v => 
        v.lang === 'en-IN' || 
        v.name.includes('India') || 
        v.name.includes('Neerja') || 
        v.name.includes('Prabhat')
      ) || voices.find(v => 
        (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha') || v.name.includes('Daniel') || v.name.includes('Jenny')) &&
        v.lang.startsWith('en')
      ) || voices.find(v => v.lang.startsWith('en'));
    }

    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }

    utterance.onend = () => {
      handleFinishedAndResume();
    };

    utterance.onerror = () => {
      handleFinishedAndResume();
    };

    window.speechSynthesis.speak(utterance);
  };

  const speakExplanation = (
    textToSpeak: string,
    languageHint?: string,
    audioBase64?: string,
    audioMime?: string
  ) => {
    if (!isOpenRef.current) return;

    if (audioBase64) {
      try {
        const binary = window.atob(audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: audioMime || 'audio/mpeg' });
        const objectUrl = URL.createObjectURL(blob);
        const audio = new Audio(objectUrl);

        ttsAudioRef.current = audio;
        ttsAudioUrlRef.current = objectUrl;
        setState('SPEAKING');

        const cleanupAudio = () => {
          if (ttsAudioRef.current === audio) {
            ttsAudioRef.current = null;
          }
          if (ttsAudioUrlRef.current === objectUrl) {
            URL.revokeObjectURL(objectUrl);
            ttsAudioUrlRef.current = null;
          }
        };

        audio.onended = () => {
          cleanupAudio();
          handleFinishedAndResume();
        };

        audio.onerror = () => {
          cleanupAudio();
          speakWithBrowserSynthesis(textToSpeak, languageHint);
        };

        audio.play().catch(() => {
          cleanupAudio();
          speakWithBrowserSynthesis(textToSpeak, languageHint);
        });
        return;
      } catch (err) {
        console.warn('Failed to play backend TTS audio, falling back to browser TTS:', err);
      }
    }

    speakWithBrowserSynthesis(textToSpeak, languageHint);
  };

  const handleToggleLanguage = () => {
    const nextLang = speechLang === 'en-IN' ? 'hi-IN' : 'en-IN';
    setSpeechLang(nextLang);
    if (state === 'LISTENING') {
      startListening(nextLang);
    }
  };

  const handleFinishedAndResume = () => {
    setState('FINISHED');
    // Smoothly auto-resume video after explanation finishes
    autoResumeTimeoutRef.current = setTimeout(() => {
      handleDismissAndResume();
    }, 1200);
  };

  const handleDismissAndResume = () => {
    stopAllAudio();
    onClose();
    onResumeVideo();
  };

  return (
    <div className="absolute bottom-16 sm:bottom-[4.5rem] right-3 sm:right-5 z-30 pointer-events-auto select-none flex items-end">
      
      {/* 1. IDLE STATE: Floating Mic Pill */}
      {!isOpen && (
        <button
          onClick={onOpen}
          className="px-3.5 py-2 rounded-full bg-zinc-900/90 hover:bg-blue-600 border border-zinc-700/80 hover:border-blue-400 text-white shadow-2xl backdrop-blur-md transition-all flex items-center gap-2 cursor-pointer hover:scale-105 active:scale-95 group"
          title="Ask AI Doubt (Voice) - Hotkey 'V'"
        >
          <div className="relative flex items-center justify-center">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping absolute" />
            <Mic size={15} className="text-white relative" />
          </div>
          <span className="text-xs font-semibold text-zinc-200 group-hover:text-white">AI Tutor</span>
          <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-white/15 text-zinc-300 font-normal">V</span>
        </button>
      )}

      {/* 2. ACTIVE STATES: Minimalist Glass Pill (No Screen Dimming / No Huge Cards) */}
      {isOpen && (
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-zinc-950/95 border border-zinc-700/90 shadow-2xl backdrop-blur-xl text-white animate-in slide-in-from-bottom-2 fade-in duration-200">
          
          {/* LISTENING */}
          {state === 'LISTENING' && (
            <div className="flex items-center gap-2.5">
              <div className="relative flex items-center justify-center">
                <span className="w-3.5 h-3.5 rounded-full bg-red-500/40 animate-ping absolute" />
                <div className="w-6 h-6 rounded-full bg-red-600 flex items-center justify-center text-white">
                  <Mic size={12} className="animate-bounce" />
                </div>
              </div>

              {/* Mini Audio Equalizer Bars */}
              <div className="flex items-center gap-0.5 h-4">
                {[40, 90, 60, 100, 70, 85].map((h, i) => (
                  <div
                    key={i}
                    style={{ height: `${h}%` }}
                    className="w-0.5 bg-cyan-400 rounded-full animate-pulse"
                  />
                ))}
              </div>

              <span className="text-xs font-medium text-zinc-200">
                {transcript ? `"${transcript.slice(0, 24)}..."` : 'Speak your doubt...'}
              </span>

              {/* Language Switcher Button */}
              <button
                onClick={handleToggleLanguage}
                className="px-2 py-0.5 rounded-full bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[10px] font-bold text-cyan-300 transition cursor-pointer flex items-center gap-1 shrink-0"
                title="Toggle Language: Hindi / English"
              >
                <span>{speechLang === 'hi-IN' ? '🇮🇳 हिन्दी' : '🌐 EN'}</span>
              </button>

              <button
                onClick={() => handleDoneSpeaking()}
                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold transition flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>Done</span>
                <ArrowRight size={11} />
              </button>

              <button
                onClick={handleDismissAndResume}
                className="p-1 rounded-md text-zinc-400 hover:text-white transition cursor-pointer shrink-0"
                title="Cancel & Resume Video"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* THINKING */}
          {state === 'THINKING' && (
            <div className="flex items-center gap-2 py-0.5">
              <Sparkles size={14} className="text-blue-400 animate-spin" />
              <span className="text-xs font-medium text-zinc-300">AI is thinking...</span>
              <button
                onClick={handleDismissAndResume}
                className="p-1 ml-1 rounded-md text-zinc-400 hover:text-white transition cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* SPEAKING */}
          {state === 'SPEAKING' && (
            <div className="flex items-center gap-2.5">
              <div className="w-6 h-6 rounded-full bg-emerald-600 flex items-center justify-center text-white shadow-sm">
                <Volume2 size={13} className="animate-pulse" />
              </div>

              {/* Sound Equalizer Waves */}
              <div className="flex items-center gap-0.5 h-4">
                {[50, 100, 70, 90, 60, 80].map((h, i) => (
                  <div
                    key={i}
                    style={{ height: `${h}%` }}
                    className="w-0.5 bg-emerald-400 rounded-full animate-pulse"
                  />
                ))}
              </div>

              <span className="text-xs font-medium text-zinc-200">AI Tutor explaining...</span>

              <button
                onClick={handleDismissAndResume}
                className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-[11px] font-medium transition cursor-pointer flex items-center gap-1"
                title="Resume Video"
              >
                <Play size={10} className="fill-current" />
                <span>Resume</span>
              </button>
            </div>
          )}

          {/* FINISHED / AUTO-RESUMING */}
          {state === 'FINISHED' && (
            <div className="flex items-center gap-2 py-0.5">
              <Check size={14} className="text-emerald-400" />
              <span className="text-xs font-medium text-zinc-300">Resuming video...</span>
            </div>
          )}

          {/* ERROR / NOTICE */}
          {state === 'ERROR' && (
            <div className="flex items-center gap-2 text-xs text-red-300 py-0.5">
              <AlertCircle size={14} className="text-red-400 shrink-0" />
              <span className="text-[11px] font-medium">{errorMessage || 'Mic error'}</span>
              <button
                onClick={handleDismissAndResume}
                className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-white text-[10px] font-semibold transition ml-1"
              >
                Resume
              </button>
            </div>
          )}

        </div>
      )}

    </div>
  );
};
