// isAgencyDeploy: true only on the NYC agency server.
// Netlify sets IS_AGENCY_DEPLOY="false" in netlify.toml, so basePath and
// analytics scripts are skipped there. Local dev (NODE_ENV !== 'production')
// is also excluded automatically.
const isAgencyDeploy =
  process.env.NODE_ENV === 'production' &&
  process.env.IS_AGENCY_DEPLOY !== 'false';

const isProd = isAgencyDeploy;

// STATIC_EXPORT=true → emit plain HTML/JS/CSS to ./out (no Node server needed).
// Use this if the agency host can only serve static files.
const isStaticExport = process.env.STATIC_EXPORT === 'true';

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(isStaticExport && { output: 'export', trailingSlash: true }),

  // Sub-path deployment — only applied in production so dev works at localhost:3000/
  basePath: isProd ? '/assets/doh/respiratory-illness-data' : '',

  // Expose basePath to client code (see src/utils/pathUtils.js).
  env: {
    NEXT_PUBLIC_BASE_PATH: isProd ? '/assets/doh/respiratory-illness-data' : '',
  },

  // Redirect legacy hash-less paths just in case direct URLs are shared.
  // Redirects need a server, so they're skipped in a static export.
  ...(!isStaticExport && { async redirects() {
    return [
      { source: '/data', destination: '/data/covid-19', permanent: false },
      { source: '/data/covid', destination: '/data/covid-19', permanent: false },
    ];
  } }),

  webpack(config) {
    // vega-canvas optionally requires the Node.js `canvas` package for
    // server-side chart rendering. This app renders all charts client-only,
    // so stub it to an empty module so webpack doesn't fail trying to bundle it.
    config.resolve.fallback = {
      ...config.resolve.fallback,
      canvas: false,
    };

    return config;
  },
};

export default nextConfig;
