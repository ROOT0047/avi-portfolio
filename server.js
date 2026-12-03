import express from 'express';
import compression from 'compression';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const CANONICAL_ORIGIN = 'https://anupbk.com.np';

app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(compression());

function resolveOrigin(req) {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const forwardedProto = (req.headers['x-forwarded-proto'] || '').toString().split(',')[0].trim().toLowerCase();
  const proto = forwardedProto === 'http' || forwardedProto === 'https'
    ? forwardedProto
    : (req.protocol === 'http' ? 'http' : 'https');
  const host = (req.get('host') || '').trim();
  if (!host || !/^[a-zA-Z0-9.-]+(:\d+)?$/.test(host)) return CANONICAL_ORIGIN;
  return `${proto}://${host}`;
}

function sendHtmlWithDynamicOrigin(fileName) {
  const filePath = path.join(__dirname, fileName);
  return (req, res, next) => {
    fs.readFile(filePath, 'utf8', (err, html) => {
      if (err) return next(err);
      const origin = resolveOrigin(req);
      const updated = html.replace(
        /(<meta\s+(?:property="og:(?:url|image(?::secure_url)?)"|name="twitter:image")\s+content=")https:\/\/anupbk\.com\.np([^"]*")|(<link\s+rel="canonical"\s+href=")https:\/\/anupbk\.com\.np([^"]*")/g,
        (_match, metaPrefix, metaSuffix, linkPrefix, linkSuffix) => {
          if (metaPrefix) return `${metaPrefix}${origin}${metaSuffix}`;
          return `${linkPrefix}${origin}${linkSuffix}`;
        }
      );
      res.set('X-Robots-Tag', 'index, follow, max-image-preview:large, max-snippet:-1');
      res.type('html').send(updated);
    });
  };
}

function sendDynamicTextFile(fileName, contentType) {
  const filePath = path.join(__dirname, fileName);
  return (req, res, next) => {
    fs.readFile(filePath, 'utf8', (err, body) => {
      if (err) return next(err);
      const origin = resolveOrigin(req);
      const updated = body.replaceAll(CANONICAL_ORIGIN, origin);
      res.set('Content-Type', contentType);
      res.send(updated);
    });
  };
}

// Security & technical hygiene headers (iframe-safe for preview)
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Prevent direct access to server/config/repo files
app.use((req, res, next) => {
  const blocked = ['/server.js', '/package.json', '/package-lock.json', '/bun.lock', '/README.md', '/CNAME'];
  if (blocked.includes(req.path)) {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    return res.status(404).send('Not found');
  }
  next();
});

// 301 canonical redirects to eliminate duplicate or legacy URLs
app.get('/index.html', (_req, res) => res.redirect(301, '/'));
app.get('/projects.html', (_req, res) => res.redirect(301, '/projects/'));
app.get(['/about', '/skills', '/projects', '/services', '/contact'], (req, res, next) => {
  if (!req.path.endsWith('/')) {
    return res.redirect(301, `${req.path}/`);
  }
  next();
});
app.get(['/cv-maker', '/cv-maker.html', '/cv-creator', '/cv-creator/'], (_req, res) => {
  res.redirect(301, 'https://cv.anupbk.com.np/');
});

// Canonical indexable pages
app.get('/', sendHtmlWithDynamicOrigin('index.html'));
app.get('/about/', sendHtmlWithDynamicOrigin('about/index.html'));
app.get('/skills/', sendHtmlWithDynamicOrigin('skills/index.html'));
app.get('/projects/', sendHtmlWithDynamicOrigin('projects/index.html'));
app.get('/services/', sendHtmlWithDynamicOrigin('services/index.html'));
app.get('/contact/', sendHtmlWithDynamicOrigin('contact/index.html'));

// Crawler discovery files with active origin
app.get('/sitemap.xml', sendDynamicTextFile('sitemap.xml', 'application/xml; charset=utf-8'));
app.get('/robots.txt', sendDynamicTextFile('robots.txt', 'text/plain; charset=utf-8'));

// Search Console verification file: keep exact content, prevent search indexing
app.get('/google8d6e241e9c47b083.html', (_req, res) => {
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.sendFile(path.join(__dirname, 'google8d6e241e9c47b083.html'));
});

app.use(
  '/assets',
  express.static(path.join(__dirname, 'assets'), {
    dotfiles: 'ignore',
    etag: true,
    setHeaders(res, filePath, _stat) {
      if (/\.(webp|png|jpe?g|svg|woff2?|otf)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=604800');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      }
    },
  })
);

app.use(
  express.static(__dirname, {
    dotfiles: 'ignore',
    maxAge: '1h',
    etag: true,
  })
);

// Explicit HTTP 404 handler (avoids soft-404 indexing)
app.use((_req, res) => {
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.status(404).type('html').send(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found – Anup Kumar BK</title><link rel="stylesheet" href="/assets/portfolio.css"></head><body><div class="wrap"><main><section class="head"><p class="eyebrow">404</p><h1>Page not found</h1><p>The page you requested does not exist.</p><div class="cta"><a class="key primary" href="/">Back to home</a><a class="key" href="/projects.html">Projects</a></div></section></main></div></body></html>'
  );
});

app.listen(PORT, HOST, () => {
  console.log(`Static portfolio server listening on http://${HOST}:${PORT}`);
});

