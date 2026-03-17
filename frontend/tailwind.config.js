/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "var(--color-primary)",
          hover: "var(--color-primary-hover)",
        },
        secondary: "var(--color-secondary)",
        accent: "var(--color-accent)",
        bgDark: "var(--color-bg-dark)",
        bgCardDark: "var(--color-bg-card-dark)",
        surface: "var(--color-bg-gray)",
        borderSoft: "var(--color-border)",
        ink: "var(--color-text-dark)",
        textMuted: "var(--color-text-muted)",
        textLight: "var(--color-text-light)",
      },
      fontFamily: {
        heading: ["Montserrat", "sans-serif"],
        body: ["Inter", "sans-serif"],
      },
      boxShadow: {
        ticket: "0 18px 40px rgba(17, 24, 39, 0.12)",
        soft: "0 14px 40px rgba(13, 13, 13, 0.10)",
      },
      backgroundImage: {
        "hero-fade": "linear-gradient(180deg, rgba(13,13,13,0.1) 0%, rgba(13,13,13,0.78) 100%)",
      },
    },
  },
  plugins: [],
};
