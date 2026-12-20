import { mockConvertFileSrc, mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import { handleCommand } from "./commands.js";
import { createScenarioState } from "./scenarios.js";

export function installE2eBackend() {
  const state = createScenarioState();
  mockWindows("main");
  mockConvertFileSrc("linux");
  mockIPC((cmd, payload) => handleCommand(state, cmd, payload ?? {}), {
    shouldMockEvents: true,
  });
}
