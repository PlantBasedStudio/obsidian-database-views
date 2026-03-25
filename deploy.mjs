import { copyFileSync, mkdirSync } from 'fs';
import { join } from 'path';

const dest = join(
	process.env.HOME || process.env.USERPROFILE,
	'Documents',
	'Documentation Odoo',
	'.obsidian',
	'plugins',
	'database-views',
);

mkdirSync(dest, { recursive: true });

for (const file of ['main.js', 'manifest.json', 'styles.css']) {
	copyFileSync(file, join(dest, file));
	console.log(`  -> ${file}`);
}

console.log(`\nDeployed to ${dest}`);
