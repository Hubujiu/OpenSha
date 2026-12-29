import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {browse} from './viewer.mjs';

// Portable, no fetch or dependency. Only the embedded viewer can execute.
// Inert JSON must not close the script block, even for a future raw title.
export function html(report){
  const style=readFileSync(new URL('viewer.css',import.meta.url),'utf8');
  const data=JSON.stringify(report).replaceAll('<','\\u003c');
  const script='('+browse.toString()+')()';
  const hash=createHash('sha256').update(script).digest('base64');
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'">
<title>OpenSha · P0 技能与 Effect 能力映射</title>
<style>${style}</style></head>
<body>
<header><div class="wrap">
<div class="brand"><b>OS</b> OpenSha <span>/</span> ${report.runtime?'P0 + P5':'P0'} <span>·</span> 离线审阅</div>
<h1>技能与 Effect 能力映射</h1>
<nav aria-label="映射目录"></nav></div></header>
<main class="wrap">
<aside aria-label="当前目录">
<div class="controls">
<input type="search" aria-label="搜索当前目录" placeholder="名称、编号或能力" autocomplete="off">
<select aria-label="筛选当前目录"></select></div>
<small id="count" aria-live="polite"></small>
<div id="list"></div></aside>
<article></article>
</main>
<noscript>请在浏览器中打开此离线文件并启用脚本，或使用同目录的 p0-map.json。</noscript>
<script type="application/json" id="data">${data}</script>
<script>${script}</script></body></html>\n`;
}
