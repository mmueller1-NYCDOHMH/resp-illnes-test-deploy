// postcss.config.js
// Next.js requires PostCSS plugins to be specified by package name (string).
// Tailwind v4 handles vendor prefixes itself, so no autoprefixer.
export default {
  plugins: {
    '@tailwindcss/postcss': {},
  },
};
