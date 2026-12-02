import express from 'express';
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
      res.type('html').send(updated);
    });
  };
}

// Prevent direct access to server/config files
app.use((req, res, next) => {
  const blocked = ['/server.js', '/package.json', '/package-lock.json'];
  if (blocked.includes(req.path)) {
    return res.status(404).send('Not found');
  }
  next();
});

app.get(['/', '/index.html'], sendHtmlWithDynamicOrigin('index.html'));
app.get(['/projects', '/projects.html'], sendHtmlWithDynamicOrigin('projects.html'));
app.get(['/tools', '/tools.html'], sendHtmlWithDynamicOrigin('tools.html'));

app.use(
  express.static(__dirname, {
    dotfiles: 'ignore',
    extensions: ['html'],
  })
);

app.listen(PORT, HOST, () => {
  console.log(`Static portfolio server listening on http://${HOST}:${PORT}`);
});

