/**
 * 配置加载：决定「这个页面用哪份 config.json」。
 *
 * 优先级：
 *   1. ?config=<url>           指定任意配置文件（最灵活）
 *   2. ?order=<slug>           读取 ./orders/<slug>/config.json（一仓多单）
 *   3. ./config.json           默认
 *   4. 内置默认值               连配置文件都没有也能开
 */
import { DEFAULT_CONFIG, normalizeConfig, resolveAssets, slugify } from './config.js';

let previewAssets = null;

/** 编辑器用：把上传的本地图片以 blob URL 注入，避免真的写文件。 */
export function setPreviewAssets(map) {
  previewAssets = map;
}

export function configUrlFromLocation() {
  const params = new URLSearchParams(location.search);
  const explicit = params.get('config');
  if (explicit) return explicit;
  const order = params.get('order');
  if (order) return `orders/${slugify(order)}/config.json`;
  return 'config.json';
}

export async function loadConfig() {
  // 单文件版：配置被直接写进 HTML，不联网、不 fetch，双击就能开
  const embed = typeof window !== 'undefined' ? window.__XMAS_EMBED__ : null;
  if (embed) {
    const config = normalizeConfig(embed);
    return {
      config,
      resolved: resolveAssets(config, location.href, previewAssets),
      base: location.href,
      source: 'embed',
    };
  }

  const url = configUrlFromLocation();
  let abs;
  try {
    abs = new URL(url, location.href).href;
  } catch {
    abs = new URL('config.json', location.href).href;
  }
  const base = new URL('.', abs).href;

  let raw = null;
  try {
    const res = await fetch(abs, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    raw = await res.json();
  } catch (err) {
    // 没有 config.json 是正常状态（比如直接打开模板），只提示不报错
    console.info('[xmas] 未读取到配置，使用内置示例：', err.message);
  }

  const config = normalizeConfig(raw || DEFAULT_CONFIG);
  return {
    config,
    resolved: resolveAssets(config, base, previewAssets),
    base,
    source: raw ? abs : 'default',
  };
}

/** 外部传入配置（编辑器预览）时复用同一条解析链。 */
export function fromRaw(raw, base = new URL('.', location.href).href) {
  const config = normalizeConfig(raw);
  return {
    config,
    resolved: resolveAssets(config, base, previewAssets),
    base,
    source: 'inline',
  };
}
