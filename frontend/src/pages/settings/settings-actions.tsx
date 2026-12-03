import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { TitleSlots } from './settings-head';

/**
 * What a section adds to its own title row, as drawn (Plan BF): its buttons at the right (Thành
 * viên's Nhập từ CSV and Thêm thành viên) and, when it has one, a line of its own under the title
 * ("48 người, Gen 7 là gen hiện tại") in place of the fixed one. A service of Kết nối also puts its mark
 * and state beside the title (`title`, from lg only).
 */
export const SectionHead = createContext<{
  slot: HTMLElement | null;
  /** Beside the title from lg; null on a phone, whose head holds only the section's name. */
  title: TitleSlots | null;
  setAbout: (text: string | null) => void;
  setDirty: (dirty: boolean) => void;
}>({
  slot: null,
  title: null,
  setAbout: () => undefined,
  setDirty: () => undefined,
});

export function SettingsActions({ children }: { children: ReactNode }) {
  const { slot } = useContext(SectionHead);
  return slot ? createPortal(children, slot) : null;
}

/** Tells the dialog this section holds unsaved changes, so it asks before they are left behind (Plan BY). */
export function useSettingsDirty(dirty: boolean) {
  const { setDirty } = useContext(SectionHead);
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);
}

/** The line under the section's title; null keeps the fixed one. */
export function useSettingsAbout(text: string | null) {
  const { setAbout } = useContext(SectionHead);
  useEffect(() => {
    setAbout(text);
    return () => setAbout(null);
  }, [text, setAbout]);
}
