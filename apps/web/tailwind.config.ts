import type { Config } from "tailwindcss";

/**
 * Every colour here mirrors a token in src/theme/tokens.css (design spec section 2).
 * Components use these Tailwind names only; raw hex never appears outside the tokens file.
 */
const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        velvet: {
          900: "var(--kkb-velvet-900)",
          800: "var(--kkb-velvet-800)",
          700: "var(--kkb-velvet-700)",
          600: "var(--kkb-velvet-600)",
          500: "var(--kkb-velvet-500)",
        },
        gold: {
          300: "var(--kkb-gold-300)",
          500: "var(--kkb-gold-500)",
          700: "var(--kkb-gold-700)",
        },
        cream: {
          50: "var(--kkb-cream-50)",
          100: "var(--kkb-cream-100)",
          200: "var(--kkb-cream-200)",
        },
        ink: {
          600: "var(--kkb-ink-600)",
          900: "var(--kkb-ink-900)",
        },
        marigold: { 500: "var(--kkb-marigold-500)" },
        rani: { 500: "var(--kkb-rani-500)" },
        mehendi: { 600: "var(--kkb-mehendi-600)" },
        peacock: { 600: "var(--kkb-peacock-600)" },
        clash: { 500: "var(--kkb-clash-500)" },
        frost: { 300: "var(--kkb-frost-300)" },
        acc: {
          haldi: "var(--kkb-acc-haldi)",
          mehendi: "var(--kkb-acc-mehendi)",
          dholki: "var(--kkb-acc-dholki)",
          sangeet: "var(--kkb-acc-sangeet)",
          cocktail: "var(--kkb-acc-cocktail)",
          shaadi: "var(--kkb-acc-shaadi)",
          reception: "var(--kkb-acc-reception)",
          custom: "var(--kkb-acc-custom)",
        },
      },
      fontFamily: {
        display: ["'Rozha One'", "serif"],
        quirky: ["'Yatra One'", "serif"],
        body: ["Mukta", "sans-serif"],
        hand: ["Kalam", "cursive"],
      },
      fontSize: {
        hero: ["56px", { lineHeight: "60px" }],
        h1: ["40px", { lineHeight: "46px" }],
        h2: ["32px", { lineHeight: "38px" }],
        q1: ["28px", { lineHeight: "34px" }],
        q2: ["22px", { lineHeight: "28px" }],
        q3: ["18px", { lineHeight: "24px" }],
        body: ["18px", { lineHeight: "28px" }],
        md: ["16px", { lineHeight: "24px" }],
        sm: ["14px", { lineHeight: "20px" }],
        xs: ["12px", { lineHeight: "16px" }],
      },
      borderRadius: {
        card: "20px",
        input: "12px",
      },
      boxShadow: {
        card: "0 8px 24px rgba(62, 6, 16, 0.45)",
        red: "0 12px 32px rgba(30, 2, 8, 0.5)",
        pill: "0 4px 12px rgba(30, 2, 8, 0.45)",
      },
      keyframes: {
        sway: { "0%": { transform: "rotate(-2deg)" }, "50%": { transform: "rotate(2deg)" }, "100%": { transform: "rotate(0deg)" } },
        flicker: {
          "0%, 100%": { transform: "scaleY(1)", opacity: "1" },
          "50%": { transform: "scaleY(0.82) translateY(1px)", opacity: "0.85" },
        },
        spinSlow: { to: { transform: "rotate(360deg)" } },
        shimmer: { "0%": { transform: "translateX(-120%)" }, "100%": { transform: "translateX(220%)" } },
        pulseDot: { "0%, 100%": { transform: "scale(1)" }, "50%": { transform: "scale(1.35)" } },
        drip: { "0%, 70%": { transform: "translateY(0)" }, "100%": { transform: "translateY(4px)" } },
      },
      animation: {
        sway: "sway 800ms ease-in-out",
        flicker: "flicker 900ms ease-in-out infinite",
        spinSlow: "spinSlow 20s linear infinite",
        spinRecord: "spinSlow 1.8s linear infinite",
        shimmer: "shimmer 600ms ease-out",
        pulseDot: "pulseDot 2s ease-in-out infinite",
        drip: "drip 3s ease-in infinite",
      },
    },
  },
  plugins: [],
};

export default config;
