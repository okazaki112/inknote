import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import zh from './locales/zh.json';

const resources = {
  en: { translation: en },
  zh: { translation: zh },
};

// Get saved language from localStorage or use system language
const getSavedLanguage = (): string => {
  const saved = localStorage.getItem('pin-notes-language');
  if (saved && (saved === 'en' || saved === 'zh')) {
    return saved;
  }
  // Detect system language
  const systemLang = navigator.language.toLowerCase();
  return systemLang.startsWith('zh') ? 'zh' : 'en';
};

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: getSavedLanguage(),
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false, // React already escapes values
    },
  });

export default i18n;

export const changeLanguage = (lang: 'en' | 'zh') => {
  localStorage.setItem('pin-notes-language', lang);
  i18n.changeLanguage(lang);
};

export const getCurrentLanguage = (): 'en' | 'zh' => {
  return (i18n.language as 'en' | 'zh') || 'en';
};
