const mangayomiSources = [
  {
    name: "Comix",
    id: 1147632059,
    lang: "en",
    baseUrl: "https://comix.to",
    apiUrl: "https://comix.to/api/v1",
    iconUrl:
      "https://raw.githubusercontent.com/gehrman-grace/Mangayomi-Extentions/main/image/Manga/en.comix.png",
    typeSource: "single",
    itemType: 0,
    version: "0.2.1",
    dateFormat: "",
    dateFormatLocale: "",
    isManga: true,
    isNsfw: false,
    hasCloudflare: false,
    isFullData: false,
    appMinVerReq: "0.5.0",
    additionalParams: "",
    sourceCodeLanguage: 1,
    notes: "",
    pkgPath: "manga/src/en/comix.js",
  },
];

class DefaultExtension extends MProvider {
  constructor() {
    super();
    this.cachedKey = null;
    this.keyTried = false;
  }

  get siteBase() {
    return String(this.source.baseUrl).replace(/\/+$/, "");
  }

  // The listing the source opens on:
  // https://comix.to/browse?types=manga&genres_in=6%2C7%2C29%2C87267&genres_ex=40%2C87265%2C87266%2C23
  // Action, Adventure, Tragedy and Mature manga, without Harem, Ecchi,
  // Hentai or Romance. The site also sends genres_mode=and and the safe +
  // suggestive content ratings with that browse, so the source does too.
  get defaultQuery() {
    return (
      "order%5Bchapter_updated_at%5D=desc" +
      "&types=manga" +
      "&genres_in=6%2C7%2C29%2C87267" +
      "&genres_ex=40%2C87265%2C87266%2C23" +
      "&genres_mode=and" +
      "&content_rating=safe%2Csuggestive"
    );
  }

  get headers() {
    return {
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
      Referer: this.siteBase + "/",
      "User-Agent":
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    };
  }

  async getText(url, headers) {
    const res = await new Client().get(url, headers || { Referer: this.siteBase + "/" });
    if (res.statusCode !== 200) throw new Error(`Comix ${res.statusCode} for ${url}`);
    return res.body || "";
  }

  resolve(url, base) {
    if (url.indexOf("http") === 0) return url;
    if (url.charAt(0) === "/") return this.siteBase + url;
    const dir = String(base || this.siteBase + "/").replace(/[^/]*$/, "");
    return dir + url;
  }

  // ---- Site key -------------------------------------------------------------
  //
  // /api/v1 answers only to requests signed with the key the web app loads from
  // its own bundle (prefix + 32-byte inner/outer vectors + a 1024-byte mask).
  // The key is read from the live bundle, and the values pinned below are the
  // fallback for a build where that read fails.

  async siteKey() {
    if (this.cachedKey) return this.cachedKey;
    if (!this.keyTried) {
      this.keyTried = true;
      try {
        this.cachedKey = await this.readSiteKey();
      } catch (error) {
        this.cachedKey = null;
      }
    }
    return this.cachedKey || this.pinnedKey();
  }

  pinnedKey() {
    return this.buildKey("w54", this.decodeBase64("TSnnxixlcqRB44ITn/wVsxbX5KoyHlkCTLd+o9J1aek5p4nYAasySKFC0S696PwFXG15EoVJHTOrH/r019u8OAqRoGFgKuQ56iXl68FkhE7QeLSxO4JO2SjlE3tWu1vzKrDNMNfUqu3Ip1h++AEeNfODAxUGaia58oM9HRlVlVtHY+Z58+fg3j3kNEYnd1RIBaI/K+d6T/TkORDmU2AK5NFo0zSbYTulaezV0OxPbIplPPzT6tJUVmN14WgVrXAIcKvJdiw/HyfJUaZTVQn4PuaRjGj7l5H3UOaAuzjL72tsNy1pPzvm+1EF6ZPWdtiiEnEPa2LoXR8CB+0XBDh7wJTZ+u1HASAFNBd9XmKAFfsx+Y7HGAGrwx77ajcrJUGlu/Uvc3yqjbtXgVovW9gg7z3P0BO3Hw83GKx2v3feReASA6/8Lgetfcw+kIGv7tWDAUIii+sHioczFi8rmnIidqBv5lypFnOgfgdY7fJmfX7X59O1sIraxWjLYAQu8TzME60+Z8RxbiBCkLVmJq8I9wxFEVPClgGb7By2lKej49YSsYCBKCOixmWXFFe8EpglH7cdRhfeq9G6zSB4ipZx/tHTyiDACfUg1AyzQUiyU5F+fl3IXa6m2cgP3KoeCvwLXJ7Ch4MEC2QqkDhlGSi2AhKSCvHdYo/Gl78suEf5X1QhdzQmVK7RuPjQba1v+S71ukG0EoKXCXVOabNN41T4M5LjWypiLguNUcMihVEb9SqV765GqtrRE6DSVDY99mzytIBbg4YfT9cOBm++htxUN2/6Wt/S71OrTcsn+cxE4aZmRaEkt7MmW9tpkOWbZO0Lgjf0XIHDNlkGFkdX4m/RpRiO5K6x0SnEKrsVSHQb8mbXhj2nMiQiOsGnYVa7opluypNZ5oC5dPlRyP5bYjNkFc+8iBMFJ9u1dgc/3kAubGvbyK34AB0RQLASiFIGO2P4EM2rqUdcaOPZ5Q7v0p3lRcmCQkBplMcUEvCNT4oWKcGgSsvvThBI0cJg3xp8COYrk3i8Zb7+Ue+i089ZZdFpude66GY4qgrd1kaBvrSppkycr1O+NsM5muxN3nsQYJuT1qgPLksob6HRO1mzCohY0z/w8dXvB17lYLX2LWKFiafrHLAtMXLmWD1fU9qIChA1rMDrR7bQPKATNv6KA44AN0Ual9zJytqNY941k0aC1qTzqGwa68kwDdRWUhzGQOSDdUyhSvR+Kba7NuOigrn6eNbLMuILa37yX77g35Ex8zrKrT1EFPQ2gvUuBIOuuoBdW4A6KC/nRTnwP8jNHtkW6+5ilHXMXbZXyqALeQYXG+w4qDUYIBEVWojvp1oQ0Y2zd0f601DbkXj7HG1lq4r/f77F8B6oL3ZTFMAPpDekMABQ+8HNUzQ0reRXSw3uTT03rQvyGpfGxVhFirfKmyQZP/+y9S3NZX3nrJ1nLSMrRtY="));
  }

  async readSiteKey() {
    const home = await this.getText(this.siteBase + "/");
    const main = /src="([^"]*\/dist\/main-[^"]+\.js)"/.exec(home);
    if (!main) throw new Error("Comix: main bundle not found");
    const mainUrl = this.resolve(main[1]);
    const mainSrc = await this.getText(mainUrl);
    // The key has moved between the apicore and secure chunks over time, so
    // every chunk that may hold it is tried in turn.
    const bundles = [];
    for (const pattern of [/\.\/(secure-[\w-]+\.js)/, /\.\/(apicore-[\w-]+\.js)/]) {
      const found = pattern.exec(mainSrc);
      if (found) bundles.push(found[1]);
    }
    let material = null;
    for (const bundle of bundles) {
      try {
        const source = await this.getText(this.resolve(bundle, mainUrl));
        material = this.extractMaterial(source);
      } catch (error) {
        material = null;
      }
      if (material) break;
    }
    if (!material) throw new Error("Comix: site key not found in bundle");
    return this.buildKey(material.kid, material.material);
  }

  // The bundle is an ES module; the import/export lines are replaced with the
  // same shims the page's module loader provides, then it is evaluated once and
  // scanned for the object exposing the key.
  extractMaterial(source) {
    const root = typeof globalThis !== "undefined" ? globalThis : this;
    root.__comixN = (a, b) => {
      const out = {};
      for (const key in a) Object.defineProperty(out, key, { get: a[key], enumerable: true });
      if (!b) Object.defineProperty(out, Symbol.toStringTag, { value: "Module" });
      return out;
    };
    root.__comixR = (a, b, c) => {
      c = a != null ? Object.create(Object.getPrototypeOf(a)) : {};
      const source = b || a;
      if (source && (typeof source === "object" || typeof source === "function")) {
        for (const key of Object.getOwnPropertyNames(source)) {
          if (!Object.prototype.hasOwnProperty.call(c, key) && key !== "default") {
            Object.defineProperty(c, key, { get: () => source[key], enumerable: true });
          }
        }
      }
      Object.defineProperty(c, "default", { value: a, enumerable: true });
      return c;
    };
    root.__comixT = (fn) => {
      let module;
      return () => {
        if (!module) {
          module = { exports: {} };
          fn(module.exports, module);
          fn = null;
        }
        return module.exports;
      };
    };

    const script = String(source)
      .replace(
        /import\{n as ([\w$]+),r as ([\w$]+),t as ([\w$]+)\}from"[^"]*";?/g,
        "const $1=globalThis.__comixN,$2=globalThis.__comixR,$3=globalThis.__comixT;"
      )
      .replace(/export\{[^}]*\};?/g, "");
    try {
      (0, eval)(script);
    } catch (error) {
      // The module may fail after the key has been registered.
    }

    // The key object sits either on the global itself or inside the chunk's
    // own shared namespace (vmn… objects), so both levels are scanned.
    const queues = [root];
    const seen = [];
    while (queues.length) {
      const holder = queues.shift();
      if (!holder || seen.indexOf(holder) >= 0) continue;
      seen.push(holder);
      let names;
      try {
        names = Object.getOwnPropertyNames(holder);
      } catch (error) {
        continue;
      }
      for (const name of names) {
        let value;
        try {
          value = holder[name];
        } catch (error) {
          continue;
        }
        if (!value || typeof value !== "object") continue;
        if (typeof value.kid === "string" && typeof value.material === "function") {
          let material = null;
          try {
            material = value.material();
          } catch (error) {
            material = null;
          }
          if (material && material.length === 1088) {
            return { kid: value.kid, material: Array.from(material) };
          }
          continue;
        }
        if (seen.length < 64) queues.push(value);
      }
    }
    return null;
  }

  buildKey(kid, material) {
    const inner = [];
    const outer = [];
    for (let i = 0; i < 8; i++) {
      inner.push(this.readInt(material, i * 4));
      outer.push(this.readInt(material, 32 + i * 4));
    }
    return { kid: kid, inner: inner, outer: outer, mask: material.slice(64, 64 + 1024) };
  }

  readInt(bytes, offset) {
    return (
      ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) | 0
    );
  }

  // ---- Token ---------------------------------------------------------------

  signToken(key, path, params) {
    const entries = [];
    const counters = {};
    for (const param of params) {
      const name = param[0];
      const value = String(param[1]);
      if (name.slice(-2) === "[]") {
        const base = name.slice(0, -2);
        const index = counters[base] || 0;
        counters[base] = index + 1;
        entries.push({ base: base, nested: "", index: index, text: `${base}[${index}]=${value}` });
      } else {
        const base = name.split("[")[0];
        entries.push({ base: base, nested: name.slice(base.length), index: 0, text: `${name}=${value}` });
      }
    }
    entries.sort((a, b) => {
      if (a.base !== b.base) return a.base < b.base ? -1 : 1;
      if (a.nested !== b.nested) return a.nested < b.nested ? -1 : 1;
      return a.index - b.index;
    });
    const query = entries.map((entry) => entry.text).join("&");
    const canonical = entries.length ? `${path}?${query}` : path;
    const digest = this.compress(key.outer, this.compress(key.inner, this.utf8(canonical)));
    return key.kid + "." + this.base64Url(digest.slice(0, 12));
  }

  compress(iv, message) {
    const blocks = Math.floor((message.length + 8) / 64) + 1;
    const padded = new Array(blocks * 64).fill(0);
    for (let i = 0; i < message.length; i++) padded[i] = message[i];
    padded[message.length] = 0x80;
    const bitLength = (message.length + 64) * 8;
    for (let i = 0; i < 8; i++) {
      padded[padded.length - 1 - i] = Math.floor(bitLength / Math.pow(2, 8 * i)) & 0xff;
    }

    const h = iv.slice();
    const w = new Array(64).fill(0);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));

    for (let block = 0; block < blocks; block++) {
      const offset = block * 64;
      for (let i = 0; i < 16; i++) {
        w[i] = this.readInt(padded, offset + i * 4);
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }

      let a = h[0];
      let b = h[1];
      let c = h[2];
      let d = h[3];
      let e = h[4];
      let f = h[5];
      let g = h[6];
      let hh = h[7];
      for (let i = 0; i < 64; i++) {
        const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const t1 = (hh + s1 + ((e & f) ^ (~e & g)) + SHA256_K[i] + w[i]) | 0;
        const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const t2 = (s0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        hh = g;
        g = f;
        f = e;
        e = (d + t1) | 0;
        d = c;
        c = b;
        b = a;
        a = (t1 + t2) | 0;
      }
      h[0] = (h[0] + a) | 0;
      h[1] = (h[1] + b) | 0;
      h[2] = (h[2] + c) | 0;
      h[3] = (h[3] + d) | 0;
      h[4] = (h[4] + e) | 0;
      h[5] = (h[5] + f) | 0;
      h[6] = (h[6] + g) | 0;
      h[7] = (h[7] + hh) | 0;
    }

    const out = [];
    for (let i = 0; i < 8; i++) {
      out.push((h[i] >>> 24) & 0xff, (h[i] >>> 16) & 0xff, (h[i] >>> 8) & 0xff, h[i] & 0xff);
    }
    return out;
  }

  // Encrypted answers arrive as { e: base64 }, prefixed with a two-byte offset
  // into the key's mask.
  decrypt(key, text) {
    const data = this.decodeBase64(text);
    const start = ((data[0] & 0xff) << 8) | (data[1] & 0xff);
    const rotation = start % 1024;
    const out = [];
    for (let i = 2; i < data.length; i++) {
      out.push((data[i] ^ key.mask[(rotation + i - 2) % 1024]) & 0xff);
    }
    return this.utf8Decode(out);
  }

  // ---- API -----------------------------------------------------------------

  async api(path, params) {
    let key = await this.siteKey();
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = this.signToken(key, path, params);
      const wire = params
        .map((param) => encodeURIComponent(param[0]) + "=" + encodeURIComponent(String(param[1])))
        .join("&");
      const url = `${this.siteBase}/api/v1${path}?${wire ? wire + "&" : ""}_=${token}`;
      const res = await new Client().get(url, this.headers);
      let body;
      try {
        body = JSON.parse(res.body || "");
      } catch (error) {
        throw new Error(`Comix ${res.statusCode} for ${path}`);
      }
      if (body && typeof body.e === "string") {
        body = JSON.parse(this.decrypt(key, body.e));
      }
      if (body && body.status === "ok" && body.result !== undefined) return body.result;
      if (body && body.code === "invalid_token" && attempt === 0) {
        // The site redeployed and rotated its key: read it again.
        this.cachedKey = null;
        this.keyTried = false;
        key = await this.siteKey();
        continue;
      }
      throw new Error(`Comix ${res.statusCode} ${(body && body.message) || "error"} for ${path}`);
    }
    throw new Error(`Comix could not sign a request for ${path}`);
  }

  // ---- Listing -------------------------------------------------------------

  listingParams(page) {
    // The site writes repeatable filters as comma lists in the address bar; the
    // API takes them one value per `name[]`.
    const repeatable = ["types", "genres_in", "genres_ex", "content_rating"];
    const params = [];
    for (const part of this.defaultQuery.split("&")) {
      const split = part.split("=");
      const name = decodeURIComponent(split[0]);
      const value = decodeURIComponent(split.slice(1).join("="));
      if (!name || !value) continue;
      if (repeatable.indexOf(name) < 0) {
        params.push([name, value]);
        continue;
      }
      for (const item of value.split(",")) {
        if (item !== "") params.push([name + "[]", item]);
      }
    }
    params.push(["page", String(page)]);
    params.push(["limit", "28"]);
    return params;
  }

  async listing(params) {
    const result = await this.api("/manga", params);
    // Novels are filed as type "other" with a "(Novel)" title suffix; they are
    // not manga, so they are left out of every list.
    const list = (result.items || [])
      .filter((item) => !/\(novel\)$/i.test(this.decode(item.title)))
      .map((item) => ({
      name: this.decode(item.title),
      imageUrl: this.imageUrl(item.poster),
      link: `${this.siteBase}/title/${item.hid}`,
    }));
    return { list: list, hasNextPage: !!(result.meta && result.meta.hasNext) };
  }

  async getPopular(page) {
    return await this.listing(this.listingParams(page));
  }

  async getLatestUpdates(page) {
    return await this.listing([
      ["order[chapter_updated_at]", "desc"],
      ["page", String(page)],
      ["limit", "28"],
    ]);
  }

  async search(query, page, filters) {
    const text = query ? String(query).trim() : "";
    if (!text && !this.hasSelection(filters)) return await this.getPopular(page);
    return await this.listing(this.queryParams(text, filters, page));
  }

  // ---- Filters -------------------------------------------------------------

  byName(filters, name) {
    return Array.isArray(filters) ? filters.find((filter) => filter && filter.name === name) : null;
  }

  // A SelectFilter's chosen value, or "" for the "Any" row.
  selected(filters, name) {
    const filter = this.byName(filters, name);
    if (!filter || !Array.isArray(filter.values) || filter.state == null) return "";
    const option = filter.values[filter.state];
    return option && option.value != null ? String(option.value) : "";
  }

  typed(filters, name) {
    const filter = this.byName(filters, name);
    if (!filter || filter.values || filter.state == null) return "";
    return String(filter.state).trim();
  }

  // Anything other than the plain listing (the source's own browse default)
  // means the user built a query.
  hasSelection(filters) {
    if (!Array.isArray(filters) || !filters.length) return false;
    const defaults = {
      Type: "manga",
      "Content rating": "safe,suggestive",
      "Sort by": "chapter_updated_at:desc",
    };
    const names = [
      "Type",
      "Content rating",
      "Sort by",
      "Genre",
      "Format",
      "Demographic",
      "Status",
      "Year from",
      "Year to",
      "Chapters from",
      "Chapters to",
    ];
    for (const name of names) {
      const value = this.selected(filters, name) || this.typed(filters, name);
      if (value && value !== defaults[name]) return true;
    }
    return false;
  }

  // The website's browse form: SORT BY, CONTENT RATING, TYPES, GENRES,
  // DEMOGRAPHIC, RELEASE STATUS, CHAPTERS, RELEASE YEAR, plus the FORMATS
  // group from its TAGS panel.
  queryParams(text, filters, page) {
    const params = [];
    if (text) params.push(["keyword", text]);

    const sort = this.selected(filters, "Sort by") || "chapter_updated_at:desc";
    const split = sort.split(":");
    params.push([`order[${split[0]}]`, split[1] || "desc"]);

    const ratings = this.selected(filters, "Content rating");
    if (ratings) {
      for (const rating of ratings.split(",")) params.push(["content_rating[]", rating]);
    }

    const pairs = [
      ["Type", "types[]"],
      ["Genre", "genres_in[]"],
      ["Format", "genres_in[]"],
      ["Demographic", "demographics[]"],
      ["Status", "statuses[]"],
    ];
    for (const pair of pairs) {
      const value = this.selected(filters, pair[0]);
      if (value) params.push([pair[1], value]);
    }

    const numbers = [
      ["Chapters from", "min_chap"],
      ["Chapters to", "max_chap"],
      ["Year from", "year_from"],
      ["Year to", "year_to"],
    ];
    for (const number of numbers) {
      const value = this.typed(filters, number[0]);
      if (value) params.push([number[1], value]);
    }

    params.push(["page", String(page)]);
    params.push(["limit", "28"]);
    return params;
  }

  // ---- Detail --------------------------------------------------------------

  hidFrom(url) {
    const parts = String(url || "")
      .split("?")[0]
      .split("#")[0]
      .split("/")
      .filter((part) => part.length > 0);
    const title = parts.indexOf("title");
    if (title >= 0 && parts[title + 1]) return parts[title + 1];
    return parts.length ? parts[parts.length - 1] : "";
  }

  imageUrl(poster) {
    if (!poster) return "";
    const path = poster.large || poster.medium || poster.small || "";
    return path && path.charAt(0) === "/" ? this.siteBase + path : path;
  }

  names(list) {
    return (list || [])
      .map((entry) => entry && entry.title)
      .filter((name) => !!name)
      .join(", ");
  }

  statusCode(status) {
    switch (String(status || "").toLowerCase()) {
      case "releasing":
        return 0;
      case "finished":
        return 1;
      case "on_hiatus":
        return 2;
      case "discontinued":
        return 3;
      default:
        return 5;
    }
  }

  async getDetail(url) {
    const hid = this.hidFrom(url);
    const detail = await this.api(`/manga/${encodeURIComponent(hid)}`, [
      ["includes[]", "demographic"],
      ["includes[]", "genre"],
      ["includes[]", "theme"],
      ["includes[]", "author"],
      ["includes[]", "artist"],
      ["includes[]", "publisher"],
    ]);

    const genre = [];
    if (detail.type) genre.push(String(detail.type).replace(/^./, (c) => c.toUpperCase()));
    const terms = (detail.genres || []).concat(
      detail.formats || [],
      detail.demographics || []
    );
    for (const entry of terms) {
      const name = this.decode(entry && entry.title);
      if (name && genre.indexOf(name) < 0) genre.push(name);
    }

    return {
      name: this.decode(detail.title),
      link: `${this.siteBase}/title/${hid}`,
      imageUrl: this.imageUrl(detail.poster),
      description: this.decode(detail.synopsis || detail.synopsisHtml || ""),
      author: this.decode(this.names(detail.authors)),
      artist: this.decode(this.names(detail.artists)),
      genre: genre,
      status: this.statusCode(detail.status),
      chapters: await this.getChapterList(hid),
    };
  }

  // ---- Chapters ------------------------------------------------------------

  async getChapterList(hid) {
    const chapters = [];
    const seen = {};
    let page = 1;
    let hasNext = true;
    while (hasNext) {
      const result = await this.api(`/manga/${encodeURIComponent(hid)}/chapters`, [
        ["order[number]", "desc"],
        ["limit", "100"],
        ["page", String(page)],
      ]);
      for (const item of result.items || []) {
        const id = item && item.id;
        if (!id || seen[id]) continue;
        seen[id] = true;
        const number = item.number != null ? String(item.number) : "";
        const extra = item.name ? `: ${this.decode(item.name)}` : "";
        chapters.push({
          name: (number ? `Chapter ${number}` : "Chapter") + extra,
          url: `title/${hid}/${id}`,
          scanlator: item.group && item.group.name ? this.decode(item.group.name) : "",
          dateUpload: "",
        });
      }
      hasNext = !!(result.meta && result.meta.hasNext);
      page += 1;
    }
    return chapters;
  }

  async getPageList(url) {
    const parts = String(url || "")
      .split("?")[0]
      .split("/")
      .filter((part) => part.length > 0);
    const chapterId = parts[parts.length - 1];
    const result = await this.api(`/chapters/${encodeURIComponent(chapterId)}`, []);
    const pages = (result && result.pages && result.pages.items) || [];
    if (!pages.length) throw new Error("Comix returned no pages for this chapter.");
    // The image hosts answer 403 when a Referer is sent, so none is attached.
    return pages.map((page) => ({ url: page.url, headers: {} }));
  }

  getFilterList() {
    const option = (name, value) => ({ type_name: "SelectOption", name: name, value: value });
    const select = (name, rows, state) => ({
      type_name: "SelectFilter",
      name: name,
      state: state || 0,
      values: rows.map((row) => option(row[0], row[1])),
    });
    const text = (name) => ({ type_name: "TextFilter", name: name, state: "" });

    // Genre and format ids are the ones the site's own dropdowns send.
    const genres = [
      ["Action", "6"],
      ["Adult", "87264"],
      ["Adventure", "7"],
      ["Boys Love", "8"],
      ["Comedy", "9"],
      ["Crime", "10"],
      ["Drama", "11"],
      ["Ecchi", "87265"],
      ["Fantasy", "12"],
      ["Girls Love", "13"],
      ["Harem", "40"],
      ["Hentai", "87266"],
      ["Historical", "14"],
      ["Horror", "15"],
      ["Isekai", "16"],
      ["Magical Girls", "17"],
      ["Mature", "87267"],
      ["Mecha", "18"],
      ["Medical", "19"],
      ["Mystery", "20"],
      ["Philosophical", "21"],
      ["Psychological", "22"],
      ["Romance", "23"],
      ["Sci-Fi", "24"],
      ["Slice of Life", "25"],
      ["Smut", "87268"],
      ["Sports", "26"],
      ["Superhero", "27"],
      ["Thriller", "28"],
      ["Tragedy", "29"],
      ["Wuxia", "30"],
    ];

    const formats = [
      ["4-Koma", "93164"],
      ["Adaptation", "93167"],
      ["Anthology", "93165"],
      ["Award Winning", "93166"],
      ["Doujinshi", "93168"],
      ["Full Color", "93172"],
      ["Long Strip", "93170"],
      ["Oneshot", "93169"],
      ["Web Comic", "93171"],
    ];

    return [
      select("Sort by", [
        ["Best match", "relevance:desc"],
        ["Latest update", "chapter_updated_at:desc"],
        ["Recently added", "created_at:desc"],
        ["Title (A-Z)", "title:asc"],
        ["Title (Z-A)", "title:desc"],
        ["Year (newest)", "year:desc"],
        ["Year (oldest)", "year:asc"],
        ["Highest rated", "score:desc"],
        ["Most viewed (7 days)", "views_7d:desc"],
        ["Most viewed (30 days)", "views_30d:desc"],
        ["Most viewed (90 days)", "views_90d:desc"],
        ["Most viewed (all time)", "views_total:desc"],
        ["Most followed", "follows_total:desc"],
      ], 1),
      select("Content rating", [
        ["Any", ""],
        ["Safe", "safe"],
        ["Safe + Suggestive", "safe,suggestive"],
        ["Suggestive", "suggestive"],
        ["Erotica", "erotica"],
        ["Pornographic", "pornographic"],
      ], 2),
      select("Type", [
        ["Any", ""],
        ["Manga", "manga"],
        ["Manhwa", "manhwa"],
        ["Manhua", "manhua"],
        ["Other", "other"],
      ], 1),
      select("Genre", [["Any", ""]].concat(genres)),
      select("Format", [["Any", ""]].concat(formats)),
      select("Demographic", [
        ["Any", ""],
        ["Shoujo", "1"],
        ["Shounen", "2"],
        ["Josei", "3"],
        ["Seinen", "4"],
      ]),
      select("Status", [
        ["Any", ""],
        ["Releasing", "releasing"],
        ["Finished", "finished"],
        ["On hiatus", "on_hiatus"],
        ["Discontinued", "discontinued"],
        ["Not yet released", "not_yet_released"],
      ]),
      text("Chapters from"),
      text("Chapters to"),
      text("Year from"),
      text("Year to"),
    ];
  }

  // ---- Encoding helpers ----------------------------------------------------

  decode(value) {
    return String(value == null ? "" : value)
      .replace(/&amp;/g, "&")
      .replace(/&#0?39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ")
      .trim();
  }

  utf8(text) {
    const out = [];
    const str = String(text);
    for (let i = 0; i < str.length; i++) {
      let code = str.charCodeAt(i);
      if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
        const low = str.charCodeAt(i + 1);
        if (low >= 0xdc00 && low <= 0xdfff) {
          code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
          i++;
        }
      }
      if (code < 0x80) out.push(code);
      else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 63));
      else if (code < 0x10000) out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
      else
        out.push(
          0xf0 | (code >> 18),
          0x80 | ((code >> 12) & 63),
          0x80 | ((code >> 6) & 63),
          0x80 | (code & 63)
        );
    }
    return out;
  }

  utf8Decode(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; ) {
      const first = bytes[i++];
      if (first < 0x80) {
        out += String.fromCharCode(first);
      } else if (first < 0xe0) {
        out += String.fromCharCode(((first & 31) << 6) | (bytes[i++] & 63));
      } else if (first < 0xf0) {
        out += String.fromCharCode(((first & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63));
      } else {
        const code =
          ((first & 7) << 18) |
          ((bytes[i++] & 63) << 12) |
          ((bytes[i++] & 63) << 6) |
          (bytes[i++] & 63);
        const offset = code - 0x10000;
        out += String.fromCharCode(0xd800 + (offset >> 10), 0xdc00 + (offset & 1023));
      }
    }
    return out;
  }

  base64Url(bytes) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const b0 = bytes[i];
      const b1 = i + 1 < bytes.length ? bytes[i + 1] : null;
      const b2 = i + 2 < bytes.length ? bytes[i + 2] : null;
      out += alphabet.charAt(b0 >> 2);
      out += alphabet.charAt(((b0 & 3) << 4) | ((b1 === null ? 0 : b1) >> 4));
      if (b1 === null) break;
      out += alphabet.charAt(((b1 & 15) << 2) | ((b2 === null ? 0 : b2) >> 6));
      if (b2 === null) break;
      out += alphabet.charAt(b2 & 63);
    }
    return out;
  }

  decodeBase64(text) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const clean = String(text || "")
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .replace(/[^A-Za-z0-9+/=]/g, "");
    const out = [];
    for (let i = 0; i < clean.length; i += 4) {
      const c0 = alphabet.indexOf(clean.charAt(i));
      const c1 = alphabet.indexOf(clean.charAt(i + 1));
      const c2 = alphabet.indexOf(clean.charAt(i + 2));
      const c3 = alphabet.indexOf(clean.charAt(i + 3));
      if (c0 < 0 || c1 < 0) break;
      const value = (c0 << 18) | (c1 << 12) | ((c2 < 0 ? 0 : c2) << 6) | (c3 < 0 ? 0 : c3);
      out.push((value >> 16) & 0xff);
      if (c2 >= 0) out.push((value >> 8) & 0xff);
      if (c3 >= 0) out.push(value & 0xff);
    }
    return out;
  }
}

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
