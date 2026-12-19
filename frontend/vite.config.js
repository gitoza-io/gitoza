import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./", // required for Electron file:// loading
  test: {
    environment: "node",
    exclude: ["**/node_modules/**", "**/e2e/**"],
  },
});
