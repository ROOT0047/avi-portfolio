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

// Prevent direct access to server/config files
app.use((req, res, next) => {
  const blocked = ['/server.js', '/package.json', '/package-lock.json'];
  if (blocked.includes(req.path)) {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    return res.status(404).send('Not found');
  }
  next();
});

// Subdomain routing: if request is sent to cv.anupbk.com.np, serve CV Maker page at root
app.use((req, res, next) => {
  const host = (req.get('host') || '').toLowerCase();
  if (host.startsWith('cv.')) {
    if (req.path === '/' || req.path === '/index.html') {
      return sendHtmlWithDynamicOrigin('cv-maker.html')(req, res, next);
    }
  }
  next();
});

// 301 canonical redirects to eliminate duplicate URLs
app.get('/index.html', (_req, res) => res.redirect(301, '/'));
app.get('/projects', (_req, res) => res.redirect(301, '/projects.html'));
app.get('/cv-maker', (_req, res) => res.redirect(301, '/cv-maker.html'));

// Canonical indexable pages
app.get('/', sendHtmlWithDynamicOrigin('index.html'));
app.get('/projects.html', sendHtmlWithDynamicOrigin('projects.html'));
app.get('/cv-maker.html', sendHtmlWithDynamicOrigin('cv-maker.html'));

// Crawler discovery files with active origin
app.get('/sitemap.xml', sendDynamicTextFile('sitemap.xml', 'application/xml; charset=utf-8'));
app.get('/robots.txt', sendDynamicTextFile('robots.txt', 'text/plain; charset=utf-8'));

// Search Console verification file: keep exact content, prevent search indexing
app.get('/google8d6e241e9c47b083.html', (_req, res) => {
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.sendFile(path.join(__dirname, 'google8d6e241e9c47b083.html'));
});

app.use(
  express.static(__dirname, {
    dotfiles: 'ignore',
    maxAge: '1h',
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

