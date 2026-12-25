import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: "#0b6b57", dark: "#084c3e", light: "#dff0ea" },
        ink: { DEFAULT: "#17231f", soft: "#51625c" },
        page: "#eef3f0",
        rule: "#c9d9d2",
        mark: "#ffe27a",
        warn: { DEFAULT: "#d98200", light: "#fdf0d2" },
        danger: { DEFAULT: "#c1121f", light: "#fde4e3" },
      },
      fontFamily: { sans: ['"Anek Devanagari Variable"', "system-ui", "sans-serif"] },
      minHeight: { tap: "52px" },
      minWidth: { tap: "52px" },
    },
  },
  plugins: [],
};
export default config;
