import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
        // Free-tier HF inference can take a while on cold starts/slow replies
        timeout: 600_000,
        proxyTimeout: 600_000,
      },
    },
  },
});
