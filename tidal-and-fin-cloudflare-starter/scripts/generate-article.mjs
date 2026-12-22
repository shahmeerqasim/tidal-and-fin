import fs from 'node:fs/promises';

const API_KEY = process.env.GEMINI_API_KEY;
if (!API_KEY) throw new Error('Missing GEMINI_API_KEY');

const ARTICLES_PATH = 'articles.json';
const TOPICS_PATH = 'scripts/topics.json';
const overrideTopic = process.env.TOPIC_OVERRIDE?.trim();

const existing = JSON.parse(await fs.readFile(ARTICLES_PATH, 'utf8').catch(() => '[]'));
const topics = JSON.parse(await fs.readFile(TOPICS_PATH, 'utf8'));

const usedTitles = new Set(existing.map(a => (a.title || '').toLowerCase()));
const topic = overrideTopic || topics.find(t => !usedTitles.has(t.toLowerCase()));
if (!topic) {
  console.log('No new topics in backlog.');
  process.exit(0);
}

const prompt = `
Write a practical, accurate aquarium blog article for "Tidal & Fin" about: "${topic}".
Include realistic water parameters, stocking/care caveats, and a brief disclaimer to verify species-specific needs.
Return ONLY valid JSON matching this shape:
{
  "id": "kebab-case-slug",
  "title": "string",
  "category": "freshwater | reef | planted | care",
  "excerpt": "1-2 sentences",
  "readTime": "5 min read",
  "publishedAt": "${new Date().toISOString().slice(0, 10)}",
  "featured": false,
  "body": "HTML paragraphs (<p>, <h3>, <ul>) without <h1>",
  "alt": "Descriptive image alt text"
}
`;

const res = await fetch(
  `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${API_KEY}`,
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' }
    })
  }
);

if (!res.ok) throw new Error(`Gemini API error: ${res.status} ${await res.text()}`);
const data = await res.json();
const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
const article = JSON.parse(rawText);

const updated = [article, ...existing.filter(a => a.id !== article.id)];
await fs.writeFile(ARTICLES_PATH, JSON.stringify(updated, null, 2) + '\n');
console.log(`Published draft article: ${article.title}`);
