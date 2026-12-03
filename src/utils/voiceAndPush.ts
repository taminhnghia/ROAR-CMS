import type { Language } from '../types';

let activeAudioEl: HTMLAudioElement | null = null;
let activeSpeakToken = 0;

/**
 * Detect language from text if caller didn't force it, or verify Vietnamese diacritics.
 */
function hasVietnameseDiacritics(text: string): boolean {
  return /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(text);
}

export function stopSpeaking(): void {
  activeSpeakToken += 1;
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function pickStrictBrowserVoice(
  voices: SpeechSynthesisVoice[],
  targetLang: Language
): SpeechSynthesisVoice | undefined {
  const prefix = targetLang === 'vi' ? 'vi' : 'en';
  const exactTag = targetLang === 'vi' ? 'vi-vn' : 'en-us';
  // 1. Exact locale match + prefer Google / Microsoft / Apple neural voices
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  if (matching.length === 0) return undefined;

  const preferred =
    matching.find((v) => v.lang.toLowerCase() === exactTag && /google|natural|hoaimy|namminh|linh|samantha/i.test(v.name)) ||
    matching.find((v) => v.lang.toLowerCase() === exactTag) ||
    matching[0];
  return preferred;
}

function speakWithBrowserFallback(text: string, targetLang: Language, token: number): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (token !== activeSpeakToken) return;

  const runSpeak = () => {
    if (token !== activeSpeakToken) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = targetLang === 'vi' ? 'vi-VN' : 'en-US';
    utterance.rate = targetLang === 'vi' ? 1.0 : 1.0;

    const voices = window.speechSynthesis.getVoices();
    const strictVoice = pickStrictBrowserVoice(voices, targetLang);
    if (strictVoice) {
      utterance.voice = strictVoice;
    }
    window.speechSynthesis.speak(utterance);
  };

  const existingVoices = window.speechSynthesis.getVoices();
  if (existingVoices.length > 0) {
    runSpeak();
  } else {
    let spoken = false;
    const handler = () => {
      if (spoken) return;
      spoken = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', handler);
      runSpeak();
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', handler);
    setTimeout(handler, 350);
  }
}

/**
 * Speaks text natively in Vietnamese when lang === 'vi' (or text contains Vietnamese)
 * and natively in English when lang === 'en' using Gemini 3.8 Neural TTS (/api/ai/tts),
 * with strict language-locked browser SpeechSynthesis fallback if offline.
 */
export function speakReminder(text: string, lang: Language = 'vi'): boolean {
  const cleanText = String(text || '').trim();
  if (!cleanText || typeof window === 'undefined') return false;

  // Enforce strict language lock: if text clearly has Vietnamese diacritics, speak Vietnamese;
  // otherwise obey the active UI language ('vi' -> Vietnamese, 'en' -> English).
  const effectiveLang: Language =
    lang === 'vi' ? 'vi' : hasVietnameseDiacritics(cleanText) ? 'vi' : 'en';

  stopSpeaking();
  const token = activeSpeakToken;

  // Request high-quality native Vietnamese / English WAV from server-side Gemini TTS
  fetch('/api/ai/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: cleanText.slice(0, 700),
      language: effectiveLang,
    }),
  })
    .then(async (res) => {
      if (!res.ok) throw new Error('TTS unavailable');
      const data = await res.json();
      if (!data?.audioBase64 || token !== activeSpeakToken) {
        if (token === activeSpeakToken) {
          speakWithBrowserFallback(cleanText, effectiveLang, token);
        }
        return;
      }
      const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
      activeAudioEl = audio;
      audio.onended = () => {
        if (activeAudioEl === audio) activeAudioEl = null;
      };
      audio.onerror = () => {
        if (activeAudioEl === audio) activeAudioEl = null;
        speakWithBrowserFallback(cleanText, effectiveLang, token);
      };
      await audio.play().catch(() => {
        // Browser autoplay policy blocked audio element -> fallback to SpeechSynthesis
        speakWithBrowserFallback(cleanText, effectiveLang, token);
      });
    })
    .catch(() => {
      speakWithBrowserFallback(cleanText, effectiveLang, token);
    });

  return true;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  if (Notification.permission === 'granted') return 'granted';
  return Notification.requestPermission();
}

export function sendBrowserPushNotification(title: string, body: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: '/pwa-192x192.png',
      });
    } catch {
      // Some sandboxed iframes restrict Notification constructor
    }
  }
}
