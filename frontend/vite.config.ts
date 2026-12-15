import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // In development the deal screens call /api on this server, which passes the call on to the
    // benchmarking service. The browser then only ever talks to one address.
    proxy: { "/api": "http://localhost:5000" },
  },
});
