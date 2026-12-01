import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" makes the built site work from any sub-folder,
// e.g. https://<user>.github.io/<repo>/ on GitHub Pages.
export default defineConfig({
  plugins: [react()],
  base: "./",
});
