import { readFile, writeFile } from 'node:fs/promises';
import { news } from './worker.mjs';

const snapshot = new URL('../news.json', import.meta.url);
let previous;
try {
  previous = await readFile(snapshot, 'utf8');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

// Reuse the feed collector and its merge logic with a JSON file as storage.
const db = {
  prepare() {
    return {
      first: async () => previous ? { payload: previous } : null,
      bind: (_checkedAt, payload) => ({
        run: () => writeFile(snapshot, JSON.stringify(JSON.parse(payload)) + '\n'),
      }),
    };
  },
};

const response = await news(db);
if (!response.ok) throw new Error('No news sources or previous snapshot available');
const result = await response.json();
console.log(result.articles.length + ' articles. Last successful check: ' + new Date(result.checkedAt).toISOString());
