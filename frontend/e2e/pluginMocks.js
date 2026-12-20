function isPluginCommand(cmd) {
  return typeof cmd === "string" && cmd.startsWith("plugin:");
}

/**
 * Default replies for Tauri plugin IPC used by the desktop shell.
 * Event plugin commands are handled by mockIPC when shouldMockEvents is true.
 *
 * @param {string} cmd
 * @returns {unknown | undefined} undefined when cmd is not a plugin command
 */
export function handlePluginCommand(cmd) {
  if (!isPluginCommand(cmd)) return undefined;

  switch (cmd) {
    case "plugin:app|version":
      return "0.0.0-dev";
    case "plugin:app|name":
      return "Gitoza";
    case "plugin:app|tauri_version":
      return "2.0.0";
    case "plugin:app|identifier":
      return "com.gitoza";
    case "plugin:window|scale_factor":
      return 1;
    case "plugin:window|inner_size":
    case "plugin:window|outer_size":
      return { width: 1280, height: 800 };
    case "plugin:window|inner_position":
    case "plugin:window|outer_position":
      return { x: 0, y: 0 };
    case "plugin:window|title":
      return "Gitoza";
    case "plugin:window|theme":
      return "light";
    case "plugin:window|is_fullscreen":
    case "plugin:window|is_minimized":
    case "plugin:window|is_maximized":
    case "plugin:window|is_focused":
    case "plugin:window|is_decorated":
    case "plugin:window|is_resizable":
    case "plugin:window|is_maximizable":
    case "plugin:window|is_minimizable":
    case "plugin:window|is_closable":
    case "plugin:window|is_visible":
    case "plugin:window|is_always_on_top":
    case "plugin:window|is_enabled":
      return cmd === "plugin:window|is_focused" ||
        cmd === "plugin:window|is_decorated" ||
        cmd === "plugin:window|is_resizable" ||
        cmd === "plugin:window|is_maximizable" ||
        cmd === "plugin:window|is_minimizable" ||
        cmd === "plugin:window|is_closable" ||
        cmd === "plugin:window|is_visible" ||
        cmd === "plugin:window|is_enabled";
    case "plugin:updater|check":
      return null;
    default:
      return null;
  }
}
