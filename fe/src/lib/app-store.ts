import { create } from 'zustand'

interface AppState {
  authVersion: number
  sessionChanged: () => void
}

/** Zustand holds only the cross-route session revision; server data stays in keyed feature hooks. */
export const useAppStore = create<AppState>((set) => ({
  authVersion: 0,
  sessionChanged: () => set((state) => ({ authVersion: state.authVersion + 1 })),
}))
