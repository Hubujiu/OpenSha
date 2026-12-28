import {setTimeout as delay} from 'node:timers/promises';

export class SourceError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'SourceError';
    this.details = details;
  }
}

export class WikiClient {
  constructor({fetcher = fetch, intervalMs = 30000, retryLimit = 2} = {}) {
    this.fetcher = fetcher;
    this.intervalMs = intervalMs;
    this.retryLimit = retryLimit;
    this.lastRequest = 0;
    this.requestCount = 0;
  }

  url(parameters) {
    const url = new URL('https://wiki.biligame.com/msgs/api.php');
    for (const [key, value] of Object.entries({format: 'json', maxlag: '5', ...parameters})) {
      url.searchParams.set(key, String(value));
    }
    return url;
  }

  async request(parameters) {
    const url = this.url(parameters);
    for (let attempt = 0; attempt <= this.retryLimit; attempt++) {
      await delay(Math.max(0, this.lastRequest + this.intervalMs - Date.now()));
      this.lastRequest = Date.now();
      this.requestCount++;
      let response;
      try {
        response = await this.fetcher(url, {
          headers: {'user-agent': 'OpenShaSkillMaterials/1.0 (https://github.com/Hubujiu/OpenSha)'},
          signal: AbortSignal.timeout(45000),
        });
      } catch (error) {
        throw new SourceError(`Source request failed: ${error.message}`, {action: parameters.action, kind: 'network'});
      }
      if (!response.ok) {
        if ([429, 500, 502, 503, 504].includes(response.status) && attempt < this.retryLimit) {
          const header = response.headers.get('retry-after');
          const requested = /^\d+$/.test(header ?? '') ? Number(header) * 1000 : Date.parse(header) - Date.now();
          if (requested > 3_600_000) throw new SourceError('Long server cooldown', {status: response.status, retryAfter: header});
          await delay(Math.max(2000 * (attempt + 1), Number.isFinite(requested) ? requested : 0));
          continue;
        }
        throw new SourceError(`Source HTTP ${response.status}`, {
          action: parameters.action, kind: [401, 403, 567].includes(response.status) ? 'access-blocked' : 'http', status: response.status,
        });
      }
      let data;
      try { data = await response.json(); }
      catch { throw new SourceError('Source returned non-JSON content', {kind: 'unexpected-content'}); }
      if (data.error) throw new SourceError(`MediaWiki: ${data.error.code}`, {kind: 'api', code: data.error.code});
      return data;
    }
    throw new SourceError('Source retries exhausted');
  }

  async category(title) {
    const members = new Map();
    const seen = new Set();
    let continuation = {};
    let expected = null;
    do {
      const result = await this.request({
        action: 'query', titles: title, prop: 'categoryinfo', list: 'categorymembers',
        cmtitle: title, cmnamespace: 0, cmtype: 'page', cmprop: 'ids|title|type', cmlimit: 500,
        ...continuation,
      });
      const info = Object.values(result.query?.pages ?? {}).find(page => page.categoryinfo)?.categoryinfo;
      if (expected === null && Number.isInteger(info?.pages)) expected = info.pages;
      if (!Array.isArray(result.query?.categorymembers)) throw new SourceError(`Missing category list: ${title}`);
      for (const member of result.query.categorymembers) {
        const previous = members.get(member.pageid);
        if (previous && previous.title !== member.title) throw new SourceError(`Page renamed during enumeration: ${member.pageid}`);
        members.set(member.pageid, member);
      }
      continuation = result.continue;
      if (continuation) {
        const key = JSON.stringify(continuation);
        if (seen.has(key)) throw new SourceError(`Repeated category continuation: ${title}`);
        seen.add(key);
      }
    } while (continuation);
    const result = {category: title, expected, enumerated: members.size, members: [...members.values()], complete: true};
    if (expected === null || expected !== members.size) {
      result.complete = false;
      result.issue = 'category-count-mismatch-or-missing';
    }
    return result;
  }

  async pages(ids) {
    const pages = new Map();
    let continuation = {};
    const seen = new Set();
    do {
      const data = await this.request({
        action: 'query', pageids: ids.join('|'), prop: 'revisions|categories',
        rvslots: 'main', rvprop: 'ids|timestamp|content', cllimit: 500,
        ...continuation,
      });
      if (!data.query?.pages) throw new SourceError('Missing revision result');
      for (const page of Object.values(data.query.pages)) {
        const previous = pages.get(page.pageid);
        if (previous?.revisions && page.revisions && previous.revisions[0].revid !== page.revisions[0].revid) {
          throw new SourceError(`Revision changed during fetch: ${page.title}`);
        }
        pages.set(page.pageid, {
          ...previous, ...page,
          categories: [...(previous?.categories ?? []), ...(page.categories ?? [])],
        });
      }
      continuation = data.continue;
      if (continuation) {
        const key = JSON.stringify(continuation);
        if (seen.has(key)) throw new SourceError('Repeated revision continuation');
        seen.add(key);
      }
    } while (continuation);
    for (const id of ids) if (!pages.has(id)) throw new SourceError(`Missing requested page ${id}`);
    return [...pages.values()];
  }
}
