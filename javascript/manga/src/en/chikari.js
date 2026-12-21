const mangayomiSources = [
  {
    name: "Chikari",
    id: 1078523165,
    lang: "en",
    baseUrl: "https://chikari.moe",
    apiUrl: "https://chikari.moe",
    iconUrl:
      "https://raw.githubusercontent.com/gehrman-grace/Mangayomi-Extentions/main/image/Manga/en.chikari.png",
    typeSource: "single",
    itemType: 0,
    version: "1.0.0",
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
    pkgPath: "manga/src/en/chikari.js",
  },
];

const CHIKARI_GENRES = [
  ["Action", "action"],
  ["Adult", "adult"],
  ["Adventure", "adventure"],
  ["Avant Garde", "avant_garde"],
  ["Award Winning", "award_winning"],
  ["Boys Love", "boys_love"],
  ["Comedy", "comedy"],
  ["Doujinshi", "doujinshi"],
  ["Drama", "drama"],
  ["Ecchi", "ecchi"],
  ["Erotica", "erotica"],
  ["Fantasy", "fantasy"],
  ["Gender Bender", "gender_bender"],
  ["Girls Love", "girls_love"],
  ["Gourmet", "gourmet"],
  ["Harem", "harem"],
  ["Historical", "historical"],
  ["Horror", "horror"],
  ["Josei", "josei"],
  ["Lolicon", "lolicon"],
  ["Mahou Shoujo", "mahou_shoujo"],
  ["Martial Arts", "martial_arts"],
  ["Mature", "mature"],
  ["Mecha", "mecha"],
  ["Music", "music"],
  ["Mystery", "mystery"],
  ["Psychological", "psychological"],
  ["Romance", "romance"],
  ["School Life", "school_life"],
  ["Sci-Fi", "sci-fi"],
  ["Seinen", "seinen"],
  ["Shotacon", "shotacon"],
  ["Shoujo", "shoujo"],
  ["Shoujo Ai", "shoujo_ai"],
  ["Shounen", "shounen"],
  ["Shounen Ai", "shounen_ai"],
  ["Slice of Life", "slice_of_life"],
  ["Smut", "smut"],
  ["Sports", "sports"],
  ["Supernatural", "supernatural"],
  ["Suspense", "suspense"],
  ["Thriller", "thriller"],
  ["Tragedy", "tragedy"],
  ["Yaoi", "yaoi"],
  ["Yuri", "yuri"],
];

class DefaultExtension extends MProvider {
  get siteBase() {
    return String(this.source.baseUrl).replace(/\/+$/, "");
  }

  get headers() {
    return {
      Accept: "application/json",
      Referer: this.siteBase + "/",
    };
  }

  async getJson(path) {
    const res = await new Client().get(this.siteBase + path, this.headers);
    if (res.statusCode !== 200) {
      throw new Error(
        "Chikari request failed (" + res.statusCode + "): " + String(res.body || "").slice(0, 120),
      );
    }
    return JSON.parse(res.body);
  }

  statusCode(status) {
    const s = String(status || "").toLowerCase();
    if (s === "releasing" || s === "ongoing") return 0;
    if (s === "completed" || s === "finished") return 1;
    if (s === "hiatus" || s === "on_hiatus") return 2;
    if (s === "cancelled" || s === "canceled") return 3;
    if (s === "upcoming" || s === "not_yet_released") return 4;
    return 5;
  }

  mangaData(item) {
    return {
      name: item.title || "",
      imageUrl: item.cover_url || "",
      link: this.siteBase + "/series/" + item.slug,
      status: this.statusCode(item.status),
      description: item.description || "",
      genre: Array.isArray(item.genres)
        ? item.genres.map((g) => (typeof g === "string" ? g : g.name || ""))
        : [],
      author: "",
      artist: "",
    };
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

  checkedValues(filters, name) {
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

  async listSeries(query, page, filters) {
    filters = filters && filters.length ? filters : this.getFilterList();
    const limit = 30;
    const offset = (Math.max(1, page) - 1) * limit;
    const params = [];

    if (query && String(query).trim()) params.push(["q", String(query).trim()]);

    const genres = this.triValues(filters, "Genres");
    for (const g of genres.include) params.push(["genre", g]);
    for (const g of genres.exclude) params.push(["genre_exclude", g]);

    const splitIds = (text) =>
      String(text || "")
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
    for (const id of splitIds(this.textValue(filters, "Tag IDs"))) {
      params.push(["tag", id]);
    }
    for (const id of splitIds(this.textValue(filters, "Exclude Tag IDs"))) {
      params.push(["tag_exclude", id]);
    }

    for (const t of this.checkedValues(filters, "Type")) params.push(["type", t]);
    for (const s of this.checkedValues(filters, "Status")) params.push(["status", s]);

    const sortFilter = this.filterByName(filters, "Sort By");
    if (sortFilter && Array.isArray(sortFilter.values)) {
      const selected = sortFilter.values[sortFilter.state];
      if (selected && selected.value) params.push(["sort", selected.value]);
    }

    params.push(["limit", String(limit)]);
    params.push(["offset", String(offset)]);

    const qs = params
      .map((p) => encodeURIComponent(p[0]) + "=" + encodeURIComponent(p[1]))
      .join("&");
    const data = await this.getJson("/api/series?" + qs);
    const items = data.items || [];
    const total = typeof data.total === "number" ? data.total : offset + items.length;
    return {
      list: items.map((item) => this.mangaData(item)),
      hasNextPage: offset + items.length < total,
    };
  }

  async getPopular(page) {
    const limit = 30;
    const offset = (Math.max(1, page) - 1) * limit;
    const data = await this.getJson(
      `/api/series?sort=popular&limit=${limit}&offset=${offset}`,
    );
    const items = data.items || [];
    const total = typeof data.total === "number" ? data.total : offset + items.length;
    return {
      list: items.map((item) => this.mangaData(item)),
      hasNextPage: offset + items.length < total,
    };
  }

  get supportsLatest() {
    return true;
  }

  async getLatestUpdates(page) {
    const limit = 30;
    const offset = (Math.max(1, page) - 1) * limit;
    const data = await this.getJson(
      `/api/series?sort=updated&limit=${limit}&offset=${offset}`,
    );
    const items = data.items || [];
    const total = typeof data.total === "number" ? data.total : offset + items.length;
    return {
      list: items.map((item) => this.mangaData(item)),
      hasNextPage: offset + items.length < total,
    };
  }

  async search(query, page, filters) {
    return await this.listSeries(query, page, filters);
  }

  slugFromUrl(url) {
    const clean = String(url || "").split("?")[0].split("#")[0].replace(/\/+$/, "");
    const parts = clean.split("/").filter((p) => p.length > 0);
    return parts[parts.length - 1] || "";
  }

  joinNames(list) {
    if (!Array.isArray(list)) return "";
    return list
      .map((a) => (typeof a === "string" ? a : a && a.name ? a.name : ""))
      .filter((s) => s.length > 0)
      .join(", ");
  }

  async getChapters(slug) {
    let all = [];
    let offset = 0;
    let total = Infinity;
    while (offset < total && all.length < 5000) {
      const data = await this.getJson(
        `/api/series/${encodeURIComponent(slug)}/chapters?order=desc&limit=200&offset=${offset}`,
      );
      const items = data.items || [];
      if (!items.length) break;
      if (typeof data.total === "number") total = data.total;
      all = all.concat(items);
      offset += items.length;
      if (items.length < 200) break;
    }

    const chapters = [];
    for (const item of all) {
      const num = String(item.number);
      const scans = (item.scans || []).slice().sort((a, b) => {
        const da = String((a && a.created_at) || "");
        const db = String((b && b.created_at) || "");
        return db.localeCompare(da);
      });
      const scan = scans.length ? scans[0] : null;

      let name = "Chapter " + num;
      if (item.title && String(item.title).trim()) {
        name += ": " + String(item.title).trim();
      }
      if (item.volume && String(item.volume).trim()) {
        name = "Vol. " + String(item.volume).trim() + " " + name;
      }

      let chapterUrl = `${this.siteBase}/read/${slug}/${num}`;
      if (scan && scan.slug) {
        chapterUrl += "?scan=" + encodeURIComponent(scan.slug);
      }

      let ts = new Date(item.created_at).getTime();
      if (!ts || isNaN(ts)) ts = Date.now();
      chapters.push({
        name: name,
        url: chapterUrl,
        dateUpload: String(ts),
        scanlator: scan && scan.name ? scan.name : "Unknown",
      });
    }
    return chapters;
  }

  async getDetail(url) {
    const slug = this.slugFromUrl(url);
    const data = await this.getJson(`/api/series/${encodeURIComponent(slug)}`);
    const authors = Array.isArray(data.authors) ? data.authors : [];
    return {
      name: data.title || "",
      imageUrl: data.cover_url || "",
      description: data.description || "",
      status: this.statusCode(data.status),
      genre: Array.isArray(data.genres) ? data.genres.map((g) => g.name) : [],
      author: this.joinNames(authors),
      artist: this.joinNames(authors.filter((a) => a && a.role === "artist")),
      link: url,
      chapters: await this.getChapters(slug),
    };
  }

  async getPageList(url) {
    const match = String(url || "").match(/\/read\/([^/?#]+)\/([^/?#]+)/);
    if (!match) throw new Error("Chikari: bad chapter URL.");
    const slug = decodeURIComponent(match[1]);
    const number = decodeURIComponent(match[2]);
    const scanMatch = String(url).match(/[?&]scan=([^&#]+)/);
    let path = `/api/series/${encodeURIComponent(slug)}/chapters/${encodeURIComponent(number)}`;
    if (scanMatch) path += "?scan=" + scanMatch[1];
    const data = await this.getJson(path);
    const pages = Array.isArray(data.pages) ? data.pages : [];
    if (!pages.length) throw new Error("Chikari returned no pages.");
    return pages.map((page) => ({ url: page }));
  }

  getFilterList() {
    const genreState = {
      action: 1,
      adventure: 1,
      adult: 2,
    };
    return [
      {
        type_name: "GroupFilter",
        type: "genres",
        name: "Genres",
        state: CHIKARI_GENRES.map(([name, slug]) => ({
          type_name: "TriState",
          name: name,
          value: slug,
          state: genreState[slug] || 0,
        })),
      },
      {
        type_name: "TextFilter",
        type: "tag_ids",
        name: "Tag IDs",
        state: "121",
      },
      {
        type_name: "TextFilter",
        type: "tag_exclude_ids",
        name: "Exclude Tag IDs",
        state: "",
      },
      {
        type_name: "GroupFilter",
        type: "type",
        name: "Type",
        state: [
          ["Manga", "manga"],
          ["Manhwa", "manhwa"],
          ["Manhua", "manhua"],
          ["OEL", "oel"],
        ].map(([name, value]) => ({
          type_name: "CheckBox",
          name: name,
          value: value,
          state: false,
        })),
      },
      {
        type_name: "GroupFilter",
        type: "status",
        name: "Status",
        state: [
          ["Releasing", "releasing"],
          ["Completed", "completed"],
          ["Hiatus", "hiatus"],
          ["Cancelled", "cancelled"],
          ["Upcoming", "upcoming"],
        ].map(([name, value]) => ({
          type_name: "CheckBox",
          name: name,
          value: value,
          state: false,
        })),
      },
      {
        type_name: "SelectFilter",
        type: "sort",
        name: "Sort By",
        state: 0,
        values: [
          ["Popularity", ""],
          ["Top Rated", "top_rated"],
          ["Complete & Bingeable", "bingeable"],
          ["Hidden Gems", "gems"],
          ["Trending", "trending"],
          ["Recently Updated", "updated"],
          ["Recently Added", "added"],
          ["Most Bookmarked", "most_bookmarked"],
          ["Random", "random"],
        ].map(([name, value]) => ({
          type_name: "SelectOption",
          name: name,
          value: value,
        })),
      },
    ];
  }
}
