import { ref } from "vue";
import { getCurrentWindow } from "@tauri-apps/api/window";

const win = getCurrentWindow();
export const isMaximized = ref(false);

export async function updateMaximized() {
  isMaximized.value = await win.isMaximized();
}

export function minimizeWin() { win.minimize(); }
export function toggleMaximizeWin() { win.toggleMaximize(); updateMaximized(); }
export function closeWin() { win.close(); }
