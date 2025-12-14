#!/usr/bin/env node
/**
 * Vetradocs Build Index Script (Generic)
 * 
 * This script scans markdown files and creates an Orama search index.
 */

import { create, insert } from '@orama/orama';
import { persist } from '@orama/plugin-data-persistence';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
let docsDir = './docs';
let outputPath = './search-index.json';

for (let i = 0; i < args.length; i++) {
    if (args[i] === '--docs' && args[i + 1]) {
        docsDir = args[++i];
    } else if (args[i] === '--output' && args[i + 1]) {
        outputPath = args[++i];
    }
}

const CONTENT_DIR = path.resolve(process.cwd(), docsDir);
const OUTPUT_FILE = path.resolve(process.cwd(), outputPath);
const OUTPUT_DIR = path.dirname(OUTPUT_FILE);

function getFiles(dir) {
    if (!fs.existsSync(dir)) {
        console.error(`❌ Directory not found: ${dir}`);
        process.exit(1);
    }
    const dirents = fs.readdirSync(dir, { withFileTypes: true });
    const files = dirents.map((dirent) => {
        const res = path.resolve(dir, dirent.name);
        return dirent.isDirectory() ? getFiles(res) : res;
    });
    return Array.prototype.concat(...files);
}

function extractTitle(content, filePath) {
    const titleMatch = content.match(/^#\s+(.*)$/m) || content.match(/^title:\s*["']?(.*)["']?$/m);
    if (titleMatch) return titleMatch[1].trim();
    return path.basename(filePath, path.extname(filePath));
}

function cleanContent(content) {
    content = content.replace(/^---[\s\S]*?---\n?/, '');
    return content.trim();
}

async function build() {
    console.log('🏗️  Vetradocs: Building Orama Search Index...');
    console.log(`   📂 Scanning: ${CONTENT_DIR}`);

    const db = await create({
        schema: {
            title: 'string',
            url: 'string',
            content: 'string',
        },
    });

    const files = getFiles(CONTENT_DIR).filter(f => f.endsWith('.md') || f.endsWith('.mdx'));

    if (files.length === 0) {
        console.warn('⚠️  No markdown files found.');
    }

    let indexed = 0;
    for (const file of files) {
        const content = fs.readFileSync(file, 'utf-8');
        const title = extractTitle(content, file);
        const cleanedContent = cleanContent(content);

        const relativePath = path.relative(CONTENT_DIR, file)
            .replace(/\\/g, '/')
            .replace(/\.mdx?$/, '')
            .replace(/\/index$/, '')
            .replace(/^index$/, '');

        const url = relativePath === '' ? '/' : '/' + relativePath;

        await insert(db, {
            title: title,
            url: url,
            content: cleanedContent,
        });
        indexed++;
    }

    if (!fs.existsSync(OUTPUT_DIR)) {
        fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    }

    const index = await persist(db, 'json');
    fs.writeFileSync(OUTPUT_FILE, index);

    console.log(`✅ Indexed ${indexed} documents.`);
    console.log(`✅ Index saved to: ${OUTPUT_FILE}`);
}

build().catch(err => {
    console.error('❌ Build failed:', err);
    process.exit(1);
});
