import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

// The dev server needs the relay too: run `npx tsx server/lan.ts` beside it.
export default defineConfig({
  plugins: [react(), tailwind()],
  server: { proxy: { "/ws": { target: "ws://localhost:8787", ws: true } } },
});
