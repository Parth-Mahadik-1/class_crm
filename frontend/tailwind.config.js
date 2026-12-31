/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        cherry: {
          50: "#FFE7EA",
          100: "#FFD0D6",
          200: "#FFA3AF",
          300: "#FF6B7A",
          400: "#E83856",
          500: "#D4193C",
          600: "#B00B2A",
          700: "#8F001A",
          800: "#540012",
          900: "#3D000D",
          950: "#2B010B",
        },
        glacier: {
          50: "#FFE7EA",
          100: "#FFD0D6",
          200: "#E5DBD9",
          300: "#FF6B7A",
          400: "#D4193C",
          500: "#8F001A",
          600: "#540012",
          700: "#540012",
          800: "#540012",
          900: "#3D000D",
          950: "#2B010B",
        },
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
        display: [
          '"Source Serif 4"',
          "Georgia",
          "Cambria",
          '"Times New Roman"',
          "serif",
        ],
        mono: [
          '"JetBrains Mono"',
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
    },
  },
  plugins: [],
};
