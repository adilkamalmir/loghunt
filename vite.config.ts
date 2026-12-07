import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function getApiOrigin(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Ignore invalid URL; fallback to 'self' only
  }
  return null;
}

const apiOrigin = getApiOrigin(process.env.VITE_API_BASE_URL);
const connectSrc = apiOrigin ? `connect-src 'self' ${apiOrigin}` : "connect-src 'self'";

const PRODUCTION_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  connectSrc,
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function productionCspPlugin(): Plugin {
  return {
    name: 'loghunt-production-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<!-- PRODUCTION_CSP_META -->',
        `<meta http-equiv="Content-Security-Policy" content="${PRODUCTION_CSP}" />`,
      );
    },
  };
}

function spa404FallbackPlugin(): Plugin {
  return {
    name: 'loghunt-spa-404-fallback',
    apply: 'build',
    closeBundle() {
      const distDir = resolve(process.cwd(), 'dist');
      const indexHtml = resolve(distDir, 'index.html');
      const fallbackHtml = resolve(distDir, '404.html');
      if (existsSync(indexHtml)) {
        copyFileSync(indexHtml, fallbackHtml);
      }
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [
    react(),
    tailwindcss(),
    productionCspPlugin(),
    spa404FallbackPlugin(),
  ],
  preview: {
    headers: {
      'Content-Security-Policy': `${PRODUCTION_CSP}; frame-ancestors 'none'`,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  },
});
