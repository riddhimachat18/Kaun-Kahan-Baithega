import type { Config } from "tailwindcss";

/**
 * Every colour here mirrors a token in src/theme/tokens.css (design spec section 2).
 * Components use these Tailwind names only; raw hex never appears outside the tokens file.
 */
/** Token colour that still honours Tailwind opacity modifiers (text-gold-300/80, bg-velvet-900/70). */
const v = (name: string) => ({ opacityValue }: { opacityValue?: string }) =>
  opacityValue === undefined
    ? `var(--kkb-${name})`
    : `color-mix(in srgb, var(--kkb-${name}) calc(${opacityValue} * 100%), transparent)`;

const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        velvet: {
          900: v("velvet-900"),
          800: v("velvet-800"),
          700: v("velvet-700"),
          600: v("velvet-600"),
          500: v("velvet-500"),
        },
        gold: {
          300: v("gold-300"),
          500: v("gold-500"),
          700: v("gold-700"),
        },
        cream: {
          50: v("cream-50"),
          100: v("cream-100"),
          200: v("cream-200"),
        },
        ink: {
          600: v("ink-600"),
          900: v("ink-900"),
        },
        marigold: { 500: v("marigold-500") },
        rani: { 500: v("rani-500") },
        mehendi: { 600: v("mehendi-600") },
        peacock: { 600: v("peacock-600") },
        clash: { 500: v("clash-500") },
        frost: { 300: v("frost-300") },
        acc: {
          haldi: v("acc-haldi"),
          mehendi: v("acc-mehendi"),
          dholki: v("acc-dholki"),
          sangeet: v("acc-sangeet"),
          cocktail: v("acc-cocktail"),
          shaadi: v("acc-shaadi"),
          reception: v("acc-reception"),
          custom: v("acc-custom"),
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
