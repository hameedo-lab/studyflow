import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./",
  define: { __BUILD__: JSON.stringify(process.env.BUILD_NUMBER ?? "dev") },
});
