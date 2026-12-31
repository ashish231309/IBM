#!/usr/bin/env node
// Local stand-in for an OpenAI-compatible AI provider, for testing only.
// It returns fixed answers, so it tests the app's handling of AI replies, not AI quality.
// Usage: node scripts/mock-provider.mjs        (listens on http://localhost:8787)
// In Shortgrain, Settings > Optional AI tips: base URL http://localhost:8787/v1, any text as the key.
import http from 'node:http';

const PORT = Number(process.env.PORT || 8787);
const reply = (obj) => JSON.stringify({ choices: [{ message: { content: JSON.stringify(obj) } }] });

http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    let user = '';
    try { user = JSON.parse(body || '{}').messages?.find((m) => m.role === 'user')?.content || ''; } catch { /* not JSON */ }
    res.setHeader('Content-Type', 'application/json');
    if (user.includes('Resume:')) {
      // Fixed answer: includes "Python", which is only correct if the test resume contains it.
      return res.end(reply({ skills: ['Excel', 'Python', 'Sourcing'], years: 3, degree: 'MBA' }));
    }
    if (user.includes('Bullet:')) {
      const bullet = user.split('Bullet: ')[1].split('\n')[0];
      if (bullet.includes('Excel')) return res.end(reply({ rewrite: 'Used MS Excel and Python to track hiring.' }));
      return res.end(reply({ rewrite: 'Screened about 200 candidates a month for high-volume hiring.' }));
    }
    res.end(reply({}));
  });
}).listen(PORT, '0.0.0.0', () => console.log(`Mock AI provider on http://localhost:${PORT}/v1 (test only)`));
