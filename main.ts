import { mkdirSync, cpSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

console.log(`[Lantern Atlas] Building maker output to ${out}...`);

mkdirSync(out, { recursive: true });

cpSync(join(__dirname, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(__dirname, 'screenshots'), join(out, 'screenshots'), { recursive: true, errorOnExist: false, force: true });

const caps = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000
};

const dossier = buildDossier(out, caps);
writeFileSync(join(out, 'dossier.json'), dossier, 'utf8');

console.log('[Lantern Atlas] Done! Dossier written successfully.');
