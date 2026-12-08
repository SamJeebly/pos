import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const UiContext = createContext(null);
const THEME_KEY = 'odms_theme_color';
const DEFAULT_COLOR = '#dc1d47';

export const THEME_PRESETS = [
  { name: 'Jeebly Red', hex: '#dc1d47' },
  { name: 'Royal Blue', hex: '#2563eb' },
  { name: 'Emerald', hex: '#059669' },
  { name: 'Indigo', hex: '#4f46e5' },
  { name: 'Amber', hex: '#d97706' },
  { name: 'Teal', hex: '#0d9488' },
];

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
}

function darkenHex(hex, factor = 0.84) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.round(((num >> 16) & 255) * factor));
  const g = Math.max(0, Math.round(((num >> 8) & 255) * factor));
  const b = Math.max(0, Math.round((num & 255) * factor));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function applyCssTheme(hex) {
  const root = document.documentElement;
  root.style.setProperty('--odms-primary', hex);
  root.style.setProperty('--odms-primary-rgb', hexToRgb(hex));
  root.style.setProperty('--odms-primary-dark', darkenHex(hex));
}

export function UiProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const [themeColor, setThemeColor] = useState(
    () => localStorage.getItem(THEME_KEY) || DEFAULT_COLOR
  );

  useEffect(() => {
    applyCssTheme(themeColor);
  }, [themeColor]);

  const setAccentColor = useCallback((hex) => {
    localStorage.setItem(THEME_KEY, hex);
    setThemeColor(hex);
  }, []);

  const resetTheme = useCallback(() => {
    localStorage.removeItem(THEME_KEY);
    setThemeColor(DEFAULT_COLOR);
  }, []);

  const addToast = useCallback((type, message, title) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, message, title }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = {
    success: (msg, title = 'Success') => addToast('success', msg, title),
    error: (msg, title = 'Error') => addToast('danger', msg, title),
    info: (msg, title = 'Info') => addToast('info', msg, title),
  };

  const confirm = useCallback(
    (options) =>
      new Promise((resolve) => {
        setConfirmState({
          title: options.title || 'Are you sure?',
          message: options.message || '',
          confirmText: options.confirmText || 'Confirm',
          cancelText: options.cancelText || 'Cancel',
          variant: options.variant || 'primary',
          icon: options.icon || 'bi-question-circle-fill',
          resolve,
        });
      }),
    []
  );

  const resolveConfirm = useCallback((result) => {
    setConfirmState((prev) => {
      if (prev?.resolve) prev.resolve(result);
      return null;
    });
  }, []);

  return (
    <UiContext.Provider
      value={{
        toasts,
        toast,
        dismissToast,
        confirm,
        confirmState,
        resolveConfirm,
        themeColor,
        setAccentColor,
        resetTheme,
      }}
    >
      {children}
    </UiContext.Provider>
  );
}

export function useUi() {
  return useContext(UiContext);
}
