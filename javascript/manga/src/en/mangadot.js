const mangayomiSources = [
  {
    name: "Mangadot",
    id: 1420175362,
    lang: "en",
    baseUrl: "https://mangadot.net",
    apiUrl: "https://mangadot.net/api",
    iconUrl:
      "https://raw.githubusercontent.com/gehrman-grace/Mangayomi-Extentions/main/image/Manga/en.mangadot.png",
    typeSource: "single",
    itemType: 0,
    version: "1.0.1",
    dateFormat: "",
    dateFormatLocale: "",
    isManga: true,
    isNsfw: false,
    hasCloudflare: true,
    isFullData: false,
    appMinVerReq: "0.5.0",
    additionalParams: "",
    sourceCodeLanguage: 1,
    notes: "",
    pkgPath: "manga/src/en/mangadot.js",
  },
];

const MANGADOT_CF_ERROR =
  "Cloudflare blocked Mangadot. Open the source in the app WebView once and pass its check, then try again. On Linux, you can also set a Cloudflare bypass URL in Settings > General.";

function headerValue(headers, name) {
  const target = String(name).toLowerCase();
  for (const key of Object.keys(headers || {})) {
    if (String(key).toLowerCase() === target) return String(headers[key] || "");
  }
  return "";
}

function isCloudflareBlock(res) {
  if (!res) return false;
  const headers = res.headers || {};
  if (headerValue(headers, "cf-mitigated").toLowerCase() === "challenge") {
    return true;
  }
  if (res.statusCode !== 403) return false;
  const body = String(res.body || "");
  return /<title>\s*Just a moment/i.test(body) || body.indexOf("challenge-platform") >= 0;
}

function isCloudflareError(error) {
  const message = String(error && error.message ? error.message : error || "");
  return /cloudflare|just a moment|cf-mitigated|challenge/i.test(message);
}

const MANGADOT_GENRES = [
  "Action",
  "Adventure",
  "Comedy",
  "Drama",
  "Fantasy",
  "Horror",
  "Mystery",
  "Romance",
  "Sci-Fi",
  "Slice of Life",
  "Sports",
  "Supernatural",
  "Thriller",
  "Isekai",
  "Martial Arts",
  "Psychological",
  "Shounen",
  "Shoujo",
  "Seinen",
  "Josei",
  "Mecha",
  "Historical",
  "School Life",
  "Harem",
  "Ecchi",
  "Music",
  "Cooking",
  "Medical",
  "Crime",
  "Tragedy",
  "Academy",
  "Acting",
  "Adult",
  "Aliens",
  "Animals",
  "Anthology",
  "Avant Garde",
  "Award Winning",
  "BDSM",
  "Boys Love",
  "Bully",
  "Business",
  "Child Abuse",
  "Child Neglect",
  "Comic",
  "Crossdressing",
  "Cultivation",
  "Delinquents",
  "Demons",
  "Difficult Childhood",
  "Doujinshi",
  "Erotica",
  "Female Protagonist",
  "Femdom",
  "Futanari",
  "Gender Bender",
  "Genderswap",
  "Ghosts",
  "Girls Love",
  "Gore",
  "Gyaru",
  "Hentai",
  "Hunters",
  "Idol",
  "Incest",
  "Loli",
  "Lolicon",
  "Mafia",
  "Magic",
  "Mahou Shoujo",
  "Manga",
  "Manhua",
  "Manhwa",
  "Mature",
  "Medieval Era",
  "MILF",
  "Military",
  "Monster Girls",
  "Monsters",
  "Murim",
  "Myth",
  "Necromancer",
  "Ninja",
  "Nobility",
  "Office Romance",
  "Office Worker",
  "One Shot",
  "Otome",
  "Overpowered",
  "Philosophical",
  "Playboy",
  "Police",
  "Politics",
  "Post-Apocalyptic",
  "Regression",
  "Reincarnation",
  "Revenge",
  "Reverse Harem",
  "Royalty",
  "Samurai",
  "Shota",
  "Shotacon",
  "Shoujo Ai",
  "Shounen Ai",
  "Smut",
  "Superhero",
  "Survival",
  "System",
  "Time Travel",
  "Traditional Games",
  "Uncensored",
  "Vampires",
  "Video Games",
  "Villainess",
  "Virtual Reality",
  "War",
  "Webtoon",
  "Wuxia",
  "Yaoi",
  "Yuri",
  "Zombies",
];

function fixMojibake(str) {
  if (!str) return "";
  try {
    let out = "";
    for (let i = 0; i < str.length; i++) {
      out += String.fromCharCode(str.charCodeAt(i) & 0xff);
    }
    const decoded = decodeURIComponent(escape(out));
    if (decoded.indexOf("\uFFFD") < 0) return decoded;
  } catch (e) {}
  return str;
}

function hydrate(rootIndex, table) {
  const seen = new Map();
  function resolve(value) {
    if (value === -5) return null;
    if (typeof value === "number" && typeof table[value] === "string") {
      const s = table[value].trim();
      if (s[0] === "[" && s[s.length - 1] === "]") {
        try {
          return JSON.parse(s);
        } catch (e) {}
      }
    }
    if (typeof value === "number" && table[value] !== undefined) {
      return walk(table[value]);
    }
    return walk(value);
  }
  function walk(node) {
    if (node == null) return node;
    if (seen.has(node)) return seen.get(node);
    if (Array.isArray(node)) return node.map(resolve);
    if (typeof node === "object") {
      const out = {};
      seen.set(node, out);
      for (const [k, v] of Object.entries(node)) {
        if (k.startsWith("_")) {
          out[table[Number(k.slice(1))]] = resolve(v);
        } else {
          out[k] = resolve(v);
        }
      }
      return out;
    }
    return node;
  }
  return resolve(rootIndex);
}

function encodeParam(value) {
  return encodeURIComponent(String(value)).replace(/%20/g, "+");
}

function buildQuery(params) {
  return params.map((p) => encodeURIComponent(p[0]) + "=" + encodeParam(p[1])).join("&");
}

class DefaultExtension extends MProvider {
  get siteBase() {
    return String(this.source.baseUrl).replace(/\/+$/, "");
  }

  get apiBase() {
    return String(this.source.apiUrl || this.siteBase + "/api").replace(/\/+$/, "");
  }

  get dataHeaders() {
    return {
      Accept: "*/*",
      Referer: this.siteBase + "/",
    };
  }

  get apiHeaders() {
    return {
      Accept: "application/json",
      Referer: this.siteBase + "/",
    };
  }

  async getData(path, headers) {
    let res;
    try {
      res = await new Client().get(this.siteBase + path, headers || this.dataHeaders);
    } catch (error) {
      if (isCloudflareError(error)) throw new Error(MANGADOT_CF_ERROR);
      throw error;
    }
    if (res.statusCode !== 200) {
      if (isCloudflareBlock(res)) throw new Error(MANGADOT_CF_ERROR);
      throw new Error(
        "Mangadot request failed (" + res.statusCode + "): " + String(res.body || "").slice(0, 120),
      );
    }
    return JSON.parse(res.body);
  }

  async getApi(path, headers) {
    let res;
    try {
      res = await new Client().get(this.apiBase + path, headers || this.apiHeaders);
    } catch (error) {
      if (isCloudflareError(error)) throw new Error(MANGADOT_CF_ERROR);
      throw error;
    }
    if (res.statusCode !== 200) {
      if (isCloudflareBlock(res)) throw new Error(MANGADOT_CF_ERROR);
      throw new Error(
        "Mangadot API failed (" + res.statusCode + "): " + String(res.body || "").slice(0, 120),
      );
    }
    return JSON.parse(res.body);
  }

  async checkPageAccess(page) {
    let res;
    try {
      res = await new Client().head(page.url, page.headers);
    } catch (error) {
      if (isCloudflareError(error)) throw new Error(MANGADOT_CF_ERROR);
      throw error;
    }
    if (res.statusCode === 200 || res.statusCode === 206) return;
    if (isCloudflareBlock(res) || res.statusCode === 403) {
      throw new Error(MANGADOT_CF_ERROR);
    }
    throw new Error("Mangadot image check failed (" + res.statusCode + "): " + page.url);
  }

  statusCode(status) {
    const s = String(status || "").toLowerCase();
    if (s === "ongoing" || s === "releasing") return 0;
    if (s === "completed" || s === "finished") return 1;
    if (s === "hiatus" || s === "on_hiatus") return 2;
    if (s === "cancelled" || s === "canceled") return 3;
    return 5;
  }

  joinNames(list) {
    if (!Array.isArray(list)) return "Unknown";
    const names = list
      .map((a) => (typeof a === "string" ? a : a && a.name ? a.name : ""))
      .filter((s) => s.length > 0);
    return names.length ? names.join(" & ") : "Unknown";
  }

  mangaData(manga) {
    return {
      name: fixMojibake(manga.title || ""),
      imageUrl: this.siteBase + (manga.photo || ""),
      link: this.siteBase + "/manga/" + manga.id,
      description: fixMojibake(manga.description || ""),
      status: this.statusCode(manga.status),
      genre: Array.isArray(manga.genres) ? manga.genres : [],
      author: this.joinNames(manga.authors),
      artist: this.joinNames(manga.artists),
    };
  }

  async listPage(section, page) {
    const data = await this.getData(
      `/view-all/${section}.data?adult=1&page=${page}&_routes=pages/ViewAllPage`,
    );
    const hydro = hydrate(7, data);
    const list = (hydro && hydro.manga_list) || [];
    const pagination = (hydro && hydro.pagination) || {};
    const totalPages = pagination.total_pages || page;
    return {
      list: list.map((m) => this.mangaData(m)),
      hasNextPage: page < totalPages,
    };
  }

  async getPopular(page) {
    return await this.listPage("most-tracked", page);
  }

  get supportsLatest() {
    return true;
  }

  async getLatestUpdates(page) {
    return await this.listPage("latest-updates", page);
  }

  filterByName(filters, name) {
    for (const f of filters || []) {
      if (f && f.name === name) return f;
    }
    return null;
  }

  textValue(filters, name) {
    const f = this.filterByName(filters, name);
    return f && f.state != null ? String(f.state).trim() : "";
  }

  triValues(filters, name) {
    const result = { include: [], exclude: [] };
    const f = this.filterByName(filters, name);
    if (!f || !Array.isArray(f.state)) return result;
    for (const entry of f.state) {
      if (!entry) continue;
      if (entry.state === 1 || entry.state === "1") result.include.push(entry.value);
      else if (entry.state === 2 || entry.state === "2") result.exclude.push(entry.value);
    }
    return result;
  }

  checkboxValues(filters, name) {
    const out = [];
    const f = this.filterByName(filters, name);
    if (!f || !Array.isArray(f.state)) return out;
    for (const entry of f.state) {
      if (entry && (entry.state === true || entry.state === "true") && entry.value != null) {
        out.push(entry.value);
      }
    }
    return out;
  }

  selectValue(filters, name, fallback) {
    const f = this.filterByName(filters, name);
    if (!f || !Array.isArray(f.values)) return fallback;
    const selected = f.values[f.state];
    return selected && selected.value != null ? selected.value : fallback;
  }

  async search(query, page, filters) {
    filters = filters && filters.length ? filters : this.getFilterList();
    const params = [];

    if (query && String(query).trim()) params.push(["search", String(query).trim()]);

    const sortOrder = this.selectValue(filters, "Sort Order", "desc");
    params.push(["sortOrder", sortOrder]);
    params.push(["page", String(Math.max(1, page))]);

    const ratings = this.checkboxValues(filters, "Content Rating");
    if (ratings.length) params.push(["content_rating", ratings.join(",")]);

    const genres = this.triValues(filters, "Genres");
    for (const g of genres.include) params.push(["genre", g]);
    for (const g of genres.exclude) params.push(["genre", "-" + g]);

    const splitTags = (text) =>
      String(text || "")
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
    for (const t of splitTags(this.textValue(filters, "Include Tags"))) {
      params.push(["tag", t]);
    }
    for (const t of splitTags(this.textValue(filters, "Exclude Tags"))) {
      params.push(["tag", "-" + t]);
    }

    const sortBy = this.selectValue(filters, "Sort By", "latest");
    if (sortBy && sortBy !== "latest") params.push(["sortBy", sortBy]);

    params.push(["_routes", "pages/SearchPage"]);

    const data = await this.getData("/search.data?" + buildQuery(params));
    const hydro = hydrate(4, data);
    const payload = (hydro && hydro.payload) || hydro || {};
    const list = payload.manga_list || [];
    const pagination = payload.pagination || {};
    const totalPages = pagination.total_pages || page;
    return {
      list: list.map((m) => this.mangaData(m)),
      hasNextPage: page < totalPages,
    };
  }

  idFromUrl(url) {
    const clean = String(url || "").split("?")[0].split("#")[0].replace(/\/+$/, "");
    const parts = clean.split("/").filter((p) => p.length > 0);
    return parts[parts.length - 1] || "";
  }

  async getChapters(id) {
    const data = await this.getApi(`/manga/${encodeURIComponent(id)}/chapters/list`, {
      Accept: "application/json",
      Referer: this.siteBase + "/manga/" + id,
    });
    const rawList = Array.isArray(data) ? data : data.chapters || [];
    const chapters = [];
    for (const c of rawList) {
      const num = c.chapter_number != null ? String(c.chapter_number) : "";
      let name = c.chapter_title && String(c.chapter_title).trim()
        ? String(c.chapter_title).trim()
        : "Chapter " + num;
      if (c.volume_number != null && String(c.volume_number).trim()) {
        name = "Vol. " + String(c.volume_number).trim() + " " + name;
      }
      let dateStr = String(c.date_added || "");
      if (dateStr && dateStr.indexOf("+") >= 0) {
        dateStr = dateStr.replace(/([+-]\d{2})$/, "$1:00").replace(" ", "T");
      }
      let ts = new Date(dateStr).getTime();
      if (!ts || isNaN(ts)) ts = Date.now();
      chapters.push({
        name: name,
        url: `${this.siteBase}/chapter/${c.id}`,
        dateUpload: String(ts),
        scanlator: c.group_name || c.scanlator_name || "Unknown",
      });
    }
    return chapters;
  }

  async getDetail(url) {
    const id = this.idFromUrl(url);
    const data = await this.getApi(`/manga/${encodeURIComponent(id)}`, {
      Accept: "application/json",
      Referer: this.siteBase + "/manga/" + id,
    });
    const manga = data.manga || {};
    return {
      name: fixMojibake(manga.title || ""),
      imageUrl: this.siteBase + (manga.photo || ""),
      description: fixMojibake(manga.description || ""),
      status: this.statusCode(manga.status),
      genre: Array.isArray(manga.genres) ? manga.genres : [],
      author: this.joinNames(manga.authors),
      artist: this.joinNames(manga.artists),
      link: url,
      chapters: await this.getChapters(id),
    };
  }

  async getPageList(url) {
    const match = String(url || "").match(/\/chapter\/([^/?#]+)/);
    const id = match ? match[1] : this.idFromUrl(url);
    const data = await this.getApi(`/uploads/${encodeURIComponent(id)}/images`, {
      Accept: "application/json",
      Referer: this.siteBase + "/chapter/" + id,
    });
    const images = Array.isArray(data.images) ? data.images : [];
    if (!images.length) throw new Error("Mangadot returned no pages.");
    const pages = images.map((img) => {
      const imageUrl = String(img.url || "");
      return {
        url: imageUrl.indexOf("http://") === 0 || imageUrl.indexOf("https://") === 0
          ? imageUrl
          : this.siteBase + imageUrl,
        headers: {
          Referer: this.siteBase + "/chapter/" + id,
          Accept: "image/webp,image/apng,image/*,*/*;q=0.8",
        },
      };
    });
    await this.checkPageAccess(pages[0]);
    return pages;
  }

  getFilterList() {
    const triDefault = {
      Action: 1,
      Supernatural: 1,
      Mystery: 1,
      Romance: 2,
      Adult: 2,
    };
    return [
      {
        type_name: "SelectFilter",
        type: "sort_by",
        name: "Sort By",
        state: 0,
        values: [
          ["Latest", "latest"],
          ["A -> Z", "alphabetical"],
          ["Chapters", "chapters"],
          ["Most Viewed", "views"],
          ["Most Tracked", "tracked"],
          ["Top Rated", "rating"],
        ].map(([name, value]) => ({
          type_name: "SelectOption",
          name: name,
          value: value,
        })),
      },
      {
        type_name: "SelectFilter",
        type: "sort_order",
        name: "Sort Order",
        state: 0,
        values: [
          ["Descending", "desc"],
          ["Ascending", "asc"],
        ].map(([name, value]) => ({
          type_name: "SelectOption",
          name: name,
          value: value,
        })),
      },
      {
        type_name: "GroupFilter",
        type: "content_rating",
        name: "Content Rating",
        state: [
          ["Safe", "safe", true],
          ["Suggestive", "suggestive", true],
          ["Erotica", "erotica", false],
          ["Pornographic", "pornographic", false],
        ].map(([name, value, state]) => ({
          type_name: "CheckBox",
          name: name,
          value: value,
          state: state,
        })),
      },
      {
        type_name: "GroupFilter",
        type: "genres",
        name: "Genres",
        state: MANGADOT_GENRES.map((name) => ({
          type_name: "TriState",
          name: name,
          value: name,
          state: triDefault[name] || 0,
        })),
      },
      {
        type_name: "TextFilter",
        type: "include_tags",
        name: "Include Tags",
        state: "Male Protagonist",
      },
      {
        type_name: "TextFilter",
        type: "exclude_tags",
        name: "Exclude Tags",
        state: "Female Protagonist",
      },
    ];
  }
}
