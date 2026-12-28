import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync, copyFileSync, constants, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';
import { parse, serialize, serializeOuter } from 'parse5';
import sharp from 'sharp';

process.chdir(dirname(fileURLToPath(import.meta.url)));
const root = resolve('..');
const mode = process.env.MEDIA || 'hybrid';
const release = process.argv.includes('--release');
if (release && mode !== 'hybrid') throw Error('Production uses hybrid media');
if (!['local', 'hybrid', 'cloud'].includes(mode)) throw Error('Unknown MEDIA setting');
const bucket = 'https://storage.yandexcloud.net/kristinstvo-photos/';
const local = new Set(),
  remote = new Set();
function read(path) {
  return readFileSync(resolve(root, path), 'utf8').replace(
    /(?:https:\/\/kristinstvo\.com)?\/(media\/[\w./-]+)/g,
    (url, file) => {
      const zoom = file.endsWith('-zoom.webp') && !file.endsWith('/5744-zoom.webp');
      if (mode === 'cloud' || (mode === 'hybrid' && zoom)) {
        remote.add(file);
        return bucket + file;
      }
      local.add(file);
      return url;
    },
  );
}
function output(path, text) {
  const file = resolve('dist', path);
  mkdirSync(dirname(file), { recursive: true });
  if (text === undefined) copyFileSync(resolve(root, path), file, constants.COPYFILE_FICLONE);
  else writeFileSync(file, text);
}

// Keep editable templates separate from the prerendered GitHub Pages output.
const children = (node) => node.childNodes.filter((child) => child.tagName);
const attrs = (node) => Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
const find = (node, name) =>
  children(node).find((child) => child.tagName === name || attrs(child).id === name);
const content = (node) =>
  node.childNodes
    .map((c) => c.value ?? content(c))
    .join('')
    .trim();
function page(path) {
  const html = find(parse(read('react/pages/' + path.slice(1) + 'index.html.in')), 'html');
  const head = find(html, 'head');
  const metadata = children(head).filter(
    (n) =>
      n.tagName === 'title' ||
      (n.tagName === 'meta' && !('charset' in attrs(n)) && attrs(n).name !== 'viewport') ||
      attrs(n).rel === 'canonical' ||
      attrs(n).type === 'application/ld+json',
  );
  const preload = children(head).filter((n) => attrs(n).rel === 'preload' && attrs(n).as === 'image');
  const body = find(html, 'body');
  return {
    body,
    main: find(body, 'main'),
    meta: metadata.map(serializeOuter).join('\n'),
    preload: preload.map(serializeOuter).join(''),
  };
}
function layout(node) {
  const { id, class: className, style } = attrs(node);
  const rules = style
    ?.split(';')
    .filter((s) => s.trim())
    .map((s) => s.trim().split(/:\s*/));
  return {
    id,
    className,
    style:
      rules &&
      Object.fromEntries(
        rules.map(([k, v]) => [
          k.startsWith('--') ? k : k.replace(/-([a-z])/g, (_, c) => c.toUpperCase()),
          v,
        ]),
      ),
  };
}
async function photo(node) {
  const { href, 'data-view': view } = attrs(node);
  const {
    width,
    height,
    loading,
    src,
    sizes,
    srcset: srcSet,
    fetchpriority: fetchPriority,
  } = attrs(find(node, 'img'));
  const span = find(node, 'span');
  if (!width || !height || !href || !src) throw Error('Incomplete frame ' + attrs(node).id);
  const file = (srcSet || src).split(' ')[0].replace(bucket, '/');
  // Four samples preserve each print's palette and light direction at negligible runtime cost.
  const pixels = await sharp(resolve(root, file.slice(1)))
    .resize(2, 2, { fit: 'fill' })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer();
  const tint = (offset) => {
    const rgb = pixels.subarray(offset, offset + 3);
    const average = (rgb[0] + rgb[1] + rgb[2]) / 3;
    return (
      '#' +
      rgb
        .map((c) => Math.min(255, Math.round(163 + average * 0.36 + (c - average) * 0.52)))
        .toString('hex')
    );
  };
  return {
    ...layout(node),
    href,
    view,
    img: { width, height, loading, sizes, srcSet, src, fetchPriority },
    palette: [0, 3, 6, 9].map(tint),
    caption: span.childNodes[0].value.trim(),
    year: content(find(span, 'small')),
  };
}
const home = page('/'),
  list = page('/photos/');
const albums = {};
const meta = { '/': home.meta, '/photos/': list.meta };
const categories = ['places', 'people'].map((id) => ({
  id,
  rows: children(find(list.main, id)).map((row) => ({
    props: attrs(row),
    name: content(find(row, 'span')),
    count: find(row, 'small') && content(find(row, 'small')),
  })),
}));
let total = 0;
for (const {
  props: { href },
  count,
} of categories.flatMap((c) => c.rows)) {
  if (!href) continue;
  const { body, main, meta: head } = page(href);
  const section = find(main, 'section');
  const groups = [];
  for (const group of children(section)) {
    const frames = await Promise.all(children(group).map(photo));
    groups.push({ ...layout(group), frames });
    total += frames.length;
  }
  const ids = groups.flatMap((g) => g.frames.map((f) => f.id));
  if (new Set(ids).size !== ids.length || ids.length !== Number(count.match(/\d+/)[0]))
    throw Error('Check ' + href);
  albums[href] = {
    header: serialize(find(body, 'header')),
    intro: serialize(find(main, 'div')),
    footer: serialize(find(body, 'footer')),
    label: attrs(section)['aria-label'],
    groups,
  };
  meta[href] = head;
}
const data = {
  albums,
  meta,
  categories,
  home: {
    header: serializeOuter(find(home.body, 'svg')) + serializeOuter(find(home.body, 'header')),
    sections: children(home.main)
      .filter((n) => attrs(n).id !== 'photos')
      .map(serializeOuter)
      .join(''),
    footer: serialize(find(home.body, 'footer')),
  },
};
const options = {
  bundle: true,
  jsx: 'automatic',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [
    {
      name: 'albums',
      setup(b) {
        b.onResolve({ filter: /^site-data$/ }, () => ({ path: 'site-data', namespace: 'content' }));
        b.onLoad({ filter: /.*/, namespace: 'content' }, () => ({
          contents: JSON.stringify(data),
          loader: 'json',
        }));
      },
    },
  ],
};
rmSync('dist', { force: true, recursive: true });
const client = await build({
  ...options,
  entryPoints: ['src/client.jsx'],
  format: 'esm',
  outdir: 'dist/assets',
  entryNames: 'portfolio-[hash]',
  metafile: true,
});
const script = Object.keys(client.metafile.outputs)[0].slice(4);
const server = await build({
  ...options,
  entryPoints: ['src/server.jsx'],
  platform: 'node',
  format: 'esm',
  packages: 'external',
  write: false,
});
const serverFile = resolve('dist/render.mjs');
writeFileSync(serverFile, server.outputFiles[0].contents);
const { render } = await import(serverFile);
rmSync(serverFile);
const styles = [];
for (const [name, paths] of Object.entries({
  home: ['home', 'photos'],
  album: ['album'],
  shared: ['nav'],
})) {
  let css = paths
    .map((p) =>
      read('assets/' + p + '.css')
        .replaceAll('url("', 'url("/assets/')
        .replaceAll('/assets/data:', 'data:'),
    )
    .join('\n');
  if (name === 'shared') css += readFileSync('src/app.css', 'utf8');
  styles.push([name, (await transform(css, { loader: 'css', minify: true })).code]);
}
const pages = new Set();
for (const [path, metadata] of Object.entries(meta)) {
  const kind = albums[path] ? 'album' : 'home';
  const file = path.slice(1) + 'index.html';
  pages.add(file);
  output(
    file,
    `<!doctype html>
<html lang="en" class="${path === '/photos/' ? 'photos-only' : ''}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${metadata}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/assets/overused-grotesk.woff2" as="font" type="font/woff2" crossorigin>
${path === '/' ? home.preload : ''}
${styles.map(([key, css]) => `<style data-sheet="${key}" media="${key === 'shared' || key === kind ? 'all' : 'not all'}">${css}</style>`).join('\n')}
<noscript><style>.gallery picture img{opacity:1}.gallery picture::after{display:none}</style></noscript>
<script src="${script}" type="module"></script>
</head>
<body${kind === 'home' ? ' id="top"' : ''}><div id="root">${render(path)}</div></body>
</html>`,
  );
}
const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);
pages.add('sitemap.xml');
output('sitemap.xml', read('react/pages/sitemap.xml.in'));
for (const file of files) {
  if (
    pages.has(file) ||
    /^(react\/|media\/|README|\.github\/|assets\/portfolio-[A-Z0-9]+\.js$)/.test(file)
  )
    continue;
  if (/\.(html|xml|css|js)$/.test(file)) output(file, read(file));
  else output(file);
}
for (const file of local) output(file);
if (release) {
  // Pages publishes the repository root. Only update the generated routes and bundle.
  for (const file of [...pages, script.slice(1)]) {
    mkdirSync(dirname(resolve(root, file)), { recursive: true });
    copyFileSync(resolve('dist', file), resolve(root, file));
  }
}
console.log(
  `${Object.keys(meta).length} routes, ${total} photos, ${local.size} local files, ${remote.size} in Yandex (${mode})`,
);
