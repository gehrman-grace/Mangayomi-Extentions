const mangayomiSources = [
  {
    name: "Manga Fire",
    id: 431927856,
    lang: "en",
    baseUrl: "https://mangafire.to",
    apiUrl: "https://mangafire.to",
    iconUrl:
      "https://raw.githubusercontent.com/gehrman-grace/Mangayomi-Extentions/main/image/Manga/en.mangafire.png",
    typeSource: "single",
    itemType: 0,
    version: "1.0.7",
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
    pkgPath: "manga/src/all/mangafire.js",
  },
];

// MangaFire signs every /api request with a `vrf` query parameter. The signature
// is a three-stage byte substitution over the canonical request path; the tables
// and keys below are the ones the site itself ships. Ported from the keiyoushi
// VrfSigner interceptor.
const VRF_TABLE_1 =
  "yINlmUNho8VYJT+ibTIP+9ESiULpVEtMOoD6U6lRE0R/xwXo/Xp9NrUgC4cw/Lmo33vUyjUE40kUoEWIr/fxfNNcq2s79ShQ5NhNrFnJ4hXPwOu/SuXzIbuTQKGFvfm08E9jvCfqAtoDqvQq3dVWPQFmJjgvkISBeXY3BgANR+yVnjGbcxZ47d6kLNfZPIayTq3/YGySb1KuVZodWp/WGNAO5pfMcpaK53Hhs0allBszaMaxuouOwdxbwgxIw6YunSsXjI05Yi0j9j4eHKfSXR8Ifo/Od+8iamRfCXTyvm7NGRGYdcQ0ywcK/u6RXhrbcCm4t2eCtrDgQVecJGkQ+A==";
const VRF_KEY_1 = "0Ec58JOY3uBzJK9m3zqIOpdlF7UFiax9DmA=";
const VRF_TABLE_2 =
  "IUFltCxD3Oc2cwCgkJffthaOg9cgPUb0LgW6H/VtfcF0kc5F25t+aWj6JH9VOhOaY0rAFdUxlDnl5BLNvwEJvQtP5qcw7vdb/K+chnbwnspSHT8mz5lqwz41TezG0hkO06FTjJZhsyNuFLDpD2ZZxQj/QIRcF90zpmQ7Byu483WsQqUE0C342HL+JXngRB6fRzxRyVTaKu83h7UYTJ0QMt6ixFh6S3F8gqkKwrGTL3jHNBsD45UnifK8+RGtishQV2K3rujLKEkiZxpr2dYcudFW4oFsDKhad3CLBvuyTqsCo4B7mL5IKQ1vXo/MOOvq1I1d8ar9X6Ttu5KF4fZgiA==";
const VRF_KEY_2 = "AAdjb1iPY8CiDmq9H34tKTBF8a3oDQ==";
const VRF_TABLE_3 =
  "NQHlu1/wVO5EmkwQymF810qqY2xG1k2obcas4Z9mCsPEIFl9pRIjFxbJ7ybMHbBckT5Ton85E0FOeHezbh/mjlEYpmpnlXOS8dgrqeq2KfxImTh1YK9y0PeMNhzA1OQzSY9brYOJq/l2QnE/hwOeZIhPixVSKIUlDb5vLcH6RWKxkIEMuP0bDwIqQ71AJJaEaMJL7A6YtyIwoRT+L5v4aZzodN/0+3nOGsfblFjgxSfPzVDjNFeNl5P26+kEC/8AHgdrpAbt3hHz3HrRN1Y6e+JHgF7ncFWnoF0y3THL1S71WgWGCa6KtSzTCCG58n68nTyj2T3Sshk7utqCtMi/ZQ==";
const VRF_KEY_3 = "DELOJgPsVaCcblDtTGMdHzM=";

class DefaultExtension extends MProvider {
  constructor() {
    super();
    this._vrfStages = null;
  }

  get siteBase() {
    return String(this.source.baseUrl).replace(/\/+$/, "");
  }

  get lang() {
    return (this.source.lang || "en").replace("es-419", "es-la").replace("pt-BR", "pt-br");
  }

  get headers() {
    return {
      Accept: "application/json",
      Referer: this.siteBase + "/browse",
    };
  }

  // ---- vrf signer -----------------------------------------------------------

  b64ToBytes(input) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const clean = String(input).replace(/[^A-Za-z0-9+/=]/g, "");
    const out = [];
    for (let i = 0; i < clean.length; i += 4) {
      const c0 = chars.indexOf(clean.charAt(i));
      const c1 = chars.indexOf(clean.charAt(i + 1));
      const c2 = chars.indexOf(clean.charAt(i + 2));
      const c3 = chars.indexOf(clean.charAt(i + 3));
      if (c0 < 0 || c1 < 0) break;
      const n = (c0 << 18) | (c1 << 12) | ((c2 < 0 ? 0 : c2) << 6) | (c3 < 0 ? 0 : c3);
      out.push((n >> 16) & 0xff);
      if (c2 >= 0) out.push((n >> 8) & 0xff);
      if (c3 >= 0) out.push(n & 0xff);
    }
    return out;
  }

  bytesToB64Url(bytes) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const b0 = bytes[i];
      const b1 = i + 1 < bytes.length ? bytes[i + 1] : null;
      const b2 = i + 2 < bytes.length ? bytes[i + 2] : null;
      out += chars.charAt(b0 >> 2);
      out += chars.charAt(((b0 & 3) << 4) | ((b1 === null ? 0 : b1) >> 4));
      if (b1 === null) break;
      out += chars.charAt(((b1 & 15) << 2) | ((b2 === null ? 0 : b2) >> 6));
      if (b2 === null) break;
      out += chars.charAt(b2 & 63);
    }
    return out;
  }

  utf8Bytes(text) {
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
          0x80 | (code & 63),
        );
    }
    return out;
  }

  get vrfStages() {
    if (this._vrfStages) return this._vrfStages;
    this._vrfStages = [
      { table: this.b64ToBytes(VRF_TABLE_1), key: this.b64ToBytes(VRF_KEY_1), iv: 0x5a },
      { table: this.b64ToBytes(VRF_TABLE_2), key: this.b64ToBytes(VRF_KEY_2), iv: 0x35 },
      { table: this.b64ToBytes(VRF_TABLE_3), key: this.b64ToBytes(VRF_KEY_3), iv: 0xba },
    ];
    return this._vrfStages;
  }

  vrfSign(path) {
    let data = this.utf8Bytes(path);
    const stages = this.vrfStages;
    for (let s = 0; s < stages.length; s++) {
      const stage = stages[s];
      const out = new Array(data.length);
      let prev = stage.iv;
      for (let i = 0; i < data.length; i++) {
        prev = stage.table[(data[i] ^ stage.key[i % stage.key.length] ^ prev) & 0xff];
        out[i] = prev;
      }
      data = out;
    }
    return this.bytesToB64Url(data);
  }

  // `params` is a list of [name, value] pairs, since names like languages[]
  // repeat. The signed form sorts by name and numbers the [] entries.
  vrfFor(path, params) {
    const sorted = params.slice().sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    let canonical = path.replace(/^\/api/, "");
    if (sorted.length) {
      let lastKey = "";
      let index = 0;
      const parts = [];
      for (let i = 0; i < sorted.length; i++) {
        let key = sorted[i][0];
        if (key.slice(-2) === "[]") {
          if (lastKey !== key) index = 0;
          lastKey = key;
          key = key.slice(0, -2) + "[" + index++ + "]";
        }
        parts.push(key + "=" + sorted[i][1]);
      }
      canonical += "?" + parts.join("&");
    }
    return this.vrfSign(canonical);
  }

  // ---- API -----------------------------------------------------------------

  async apiGet(path, params) {
    let url = this.siteBase + path;
    const query = [];
    for (const pair of params || []) {
      query.push(encodeURIComponent(pair[0]) + "=" + encodeURIComponent(pair[1]));
    }
    query.push("vrf=" + this.vrfFor(path, params || []));
    url += (url.indexOf("?") >= 0 ? "&" : "?") + query.join("&");

    const res = await new Client().get(url, this.headers);
    if (res.statusCode === 403) {
      const body = String(res.body || "");
      if (body.indexOf("captcha_required") >= 0) {
        throw new Error("MangaFire is asking for a captcha. Open this source in the app's WebView, solve it, then retry.");
      }
      throw new Error(`MangaFire refused the request (403): ${body.slice(0, 120)}`);
    }
    if (res.statusCode !== 200) {
      throw new Error(`MangaFire API ${res.statusCode} for ${path}: ${String(res.body || "").slice(0, 160)}`);
    }
    return JSON.parse(res.body);
  }

  statusCode(status) {
    switch (String(status || "").toLowerCase()) {
      case "releasing":
        return 0;
      case "finished":
      case "completed":
        return 1;
      case "on_hiatus":
        return 2;
      case "discontinued":
        return 3;
      case "not_yet_released":
        return 4;
      default:
        return 5;
    }
  }

  async listPage(params) {
    const json = await this.apiGet("/api/titles", params);
    const items = json.items || [];
    const meta = json.meta || {};
    return {
      list: items.map((item) => ({
        name: item.title || "",
        imageUrl: (item.poster && (item.poster.medium || item.poster.large || item.poster.small)) || "",
        link: this.siteBase + (item.url || `/title/${item.hid}-${item.slug}`),
      })),
      hasNextPage: meta.hasNext === true,
    };
  }

  langParam(extra) {
    return [["languages[]", this.lang]].concat(extra || []);
  }

  // Tapping the source opens the site's browse listing the user asked for:
  // manhwa only, Action (1) + Adventure (78) included, and 4/7/9/268930
  // excluded. The site's `content_rating=none` means no rating filter, which
  // is the API default, so it is not sent.
  async getPopular(page) {
    return this.listPage(
      this.langParam([
        ["types[]", "manhwa"],
        ["genres_in[]", "1"],
        ["genres_in[]", "78"],
        ["genres_ex[]", "4"],
        ["genres_ex[]", "7"],
        ["genres_ex[]", "9"],
        ["genres_ex[]", "268930"],
        ["order[views_7d]", "desc"],
        ["page", String(page)],
        ["limit", "30"],
      ]),
    );
  }

  async getLatestUpdates(page) {
    return this.listPage(
      this.langParam([
        ["order[chapter_updated_at]", "desc"],
        ["page", String(page)],
        ["limit", "30"],
      ]),
    );
  }

  async search(query, page, filters) {
    const params = [];
    const selected = filters || [];
    const byName = (name) => selected.find((f) => f && f.name === name);
    const readNumber = (value) => {
      const n = parseInt(String(value || "").trim(), 10);
      return Number.isFinite(n) && n > 0 ? n : null;
    };
    const groupNumber = (group, name) => {
      if (!group || !Array.isArray(group.state)) return null;
      const entry = group.state.find((e) => e && e.name === name);
      return entry ? readNumber(entry.state) : null;
    };

    // `authors[]` only takes author ids; a typed name falls back to the
    // site's keyword search.
    const authorEntry = byName("Author");
    const author = String((authorEntry && authorEntry.state) || "").trim();
    let keyword = query || "";
    if (author) {
      if (/^\d+$/.test(author)) params.push(["authors[]", author]);
      else if (!keyword) keyword = author;
    }
    if (keyword) params.push(["keyword", keyword]);

    const typeFilter = byName("Type");
    if (typeFilter && Array.isArray(typeFilter.state)) {
      for (const entry of typeFilter.state) if (entry.state) params.push(["types[]", entry.value]);
    }

    const ratingFilter = byName("Content rating");
    if (ratingFilter && Array.isArray(ratingFilter.values)) {
      const chosen = ratingFilter.values[ratingFilter.state];
      if (chosen && chosen.value) params.push(["content_rating", chosen.value]);
    }

    const genreFilter = byName("Genre");
    if (genreFilter && Array.isArray(genreFilter.state)) {
      for (const entry of genreFilter.state) {
        if (!entry || !entry.value) continue;
        if (entry.state === 1) params.push(["genres_in[]", entry.value]);
        else if (entry.state === 2) params.push(["genres_ex[]", entry.value]);
      }
    }

    const statusFilter = byName("Status");
    if (statusFilter && Array.isArray(statusFilter.state)) {
      for (const entry of statusFilter.state) if (entry.state) params.push(["statuses[]", entry.value]);
    }

    const yearFilter = byName("Release year");
    const yearFrom = groupNumber(yearFilter, "From");
    const yearTo = groupNumber(yearFilter, "To");
    if (yearFrom) params.push(["year_from", String(yearFrom)]);
    if (yearTo) params.push(["year_to", String(yearTo)]);

    const chapterFilter = byName("Chapters");
    const chapterMin = groupNumber(chapterFilter, "Min chapters");
    const chapterMax = groupNumber(chapterFilter, "Max chapters");
    // The chapters filter is a count; max only applies above a minimum.
    if (chapterMin) params.push(["min_chap", String(chapterMin)]);
    if (chapterMax) {
      if (!chapterMin) params.push(["min_chap", "1"]);
      params.push(["max_chap", String(chapterMax)]);
    }

    const sortFilter = byName("Sort");
    if (sortFilter && Array.isArray(sortFilter.values)) {
      const sort = sortFilter.values[sortFilter.state];
      if (sort && sort.value) {
        const [key, direction] = String(sort.value).split(":");
        params.push(["order[" + key + "]", direction]);
      }
    }

    return this.listPage(this.langParam(params.concat([["page", String(page)], ["limit", "30"]])));
  }

  // /title/{hid}-{slug}; older entries use /manga/{slug}.{hid}
  hidFromUrl(url) {
    let path = String(url || "")
      .replace(this.siteBase, "")
      .split("?")[0]
      .replace(/\/+$/, "");
    const last = path.split("/").filter(Boolean).pop() || "";
    if (last.indexOf(".") >= 0) return last.split(".").pop();
    return last.split("-")[0];
  }

  async getDetail(url) {
    const hid = this.hidFromUrl(url);
    if (!hid) throw new Error("Could not read a MangaFire id from " + url);

    const json = await this.apiGet("/api/titles/" + encodeURIComponent(hid));
    const data = json.data || json;

    const synopsisDoc = new Document(String(data.synopsisHtml || "").replace(/<br\s*\/?>/gi, "\n"));
    let description = synopsisDoc.text;
    const links = synopsisDoc.select("a");
    if (links.length) {
      const extra = [];
      for (const link of links) {
        const label = link.text;
        const href = link.getHref;
        if (label && href && description.indexOf(label) < 0) extra.push(`${label} - ${href}`);
      }
      if (extra.length) description += "\n\n" + extra.join("\n");
    }

    const chapters = [];
    let page = 1;
    let hasNext = true;
    while (hasNext && page <= 50) {
      const chunk = await this.apiGet(`/api/titles/${encodeURIComponent(hid)}/chapters`, [
        ["language", this.lang],
        ["sort", "number"],
        ["order", "desc"],
        ["limit", "200"],
        ["page", String(page)],
      ]);
      const rows = chunk.items || [];
      for (const row of rows) {
        const id = String(row.id);
        const number = row.number != null ? `Ch. ${row.number}` : "Chapter";
        const name = row.name ? `${number}: ${String(row.name).trim()}` : number;
        const chapter = {
          name: name,
          url: id,
          dateUpload: row.createdAt ? String(row.createdAt * 1000) : null,
        };
        if (row.type === "official") chapter.scanlator = "Official";
        chapters.push(chapter);
      }
      hasNext = !!(chunk.meta && chunk.meta.hasNext) && rows.length > 0;
      page++;
    }

    return {
      name: data.title || "",
      link: this.siteBase + (data.url || "/title/" + hid),
      imageUrl: (data.poster && (data.poster.large || data.poster.medium || data.poster.small)) || "",
      description: description,
      author: (data.authors || []).map((a) => a.title).filter(Boolean).join(", "),
      artist: (data.artists || []).map((a) => a.title).filter(Boolean).join(", "),
      status: this.statusCode(data.status),
      genre: (data.genres || []).map((g) => g.title).filter(Boolean),
      chapters: chapters,
    };
  }

  async getPageList(chapterId) {
    const id = String(chapterId).replace(/^.*\//, "").split("-")[0];
    const json = await this.apiGet("/api/chapters/" + encodeURIComponent(id));
    const pages = (json.data && json.data.pages) || [];
    if (!pages.length) throw new Error("MangaFire returned no pages for this chapter.");
    const headers = { Referer: this.siteBase + "/" };
    return pages.map((p) => ({ url: typeof p === "string" ? p : p.url, headers: headers }));
  }

  getFilterList() {
    const option = (name, value) => ({ type_name: "SelectOption", name: name, value: value });
    const box = (name, value) => ({ type_name: "CheckBox", name: name, value: value, state: false });
    const input = (name) => ({ type_name: "TextFilter", name: name, state: "" });
    // Ignore / only these / all but these. MangaFire filters every id through
    // genres_in[] and genres_ex[]; the sections are the site's own.
    const tri = (rows) =>
      rows.map((row) => ({
        type_name: "TriState",
        name: row[0],
        value: row[1],
        state: 0,
        included: true,
        ignored: true,
        excluded: true,
      }));
    const section = (name) => ({ type_name: "HeaderFilter", name: name, type: "" });

    return [
      {
        type_name: "GroupFilter",
        name: "Type",
        state: [
          ["Manga", "manga"],
          ["Manhwa", "manhwa"],
          ["Manhua", "manhua"],
          ["Other", "other"],
        ].map((row) => box(row[0], row[1])),
      },
      {
        type_name: "SelectFilter",
        name: "Content rating",
        state: 0,
        values: [
          ["Any", ""],
          ["Safe", "safe"],
          ["Suggestive", "suggestive"],
          ["Erotica", "erotica"],
          ["Pornographic", "pornographic"],
        ].map((row) => option(row[0], row[1])),
      },
      // Opens as one list, with the site's own sections: Genres, Themes,
      // Formats and Demographic.
      {
        type_name: "GroupFilter",
        name: "Genre",
        state: [
          section("Genres"),
          ...tri([
            ["Action", "1"],
            ["Adult", "268929"],
            ["Adventure", "78"],
            ["Boys Love", "4"],
            ["Comedy", "5"],
            ["Crime", "268921"],
            ["Drama", "6"],
            ["Ecchi", "7"],
            ["Fantasy", "79"],
            ["Girls Love", "9"],
            ["Hentai", "268930"],
            ["Historical", "268922"],
            ["Horror", "530"],
            ["Isekai", "13"],
            ["Magical Girls", "268923"],
            ["Mature", "268931"],
            ["Mecha", "19"],
            ["Medical", "268924"],
            ["Mystery", "22"],
            ["Philosophical", "268925"],
            ["Psychological", "536"],
            ["Romance", "26"],
            ["Sci-Fi", "28"],
            ["Slice of Life", "538"],
            ["Smut", "268932"],
            ["Sports", "34"],
            ["Superhero", "268926"],
            ["Thriller", "38"],
            ["Tragedy", "268927"],
            ["Wuxia", "268928"],
          ]),
          section("Themes"),
          ...tri([
            ["Aliens", "268933"],
            ["Animals", "268934"],
            ["Cooking", "268935"],
            ["Crossdressing", "268936"],
            ["Delinquents", "268937"],
            ["Demons", "268938"],
            ["Genderswap", "268939"],
            ["Ghosts", "268940"],
            ["Gyaru", "268941"],
            ["Harem", "268942"],
            ["Incest", "268943"],
            ["Loli", "268944"],
            ["Mafia", "268945"],
            ["Magic", "268946"],
            ["Martial Arts", "268947"],
            ["Military", "268948"],
            ["Monster Girls", "268949"],
            ["Monsters", "268950"],
            ["Music", "268951"],
            ["Ninja", "268952"],
            ["Office Workers", "268953"],
            ["Police", "268954"],
            ["Post-Apocalyptic", "268955"],
            ["Reincarnation", "268956"],
            ["Reverse Harem", "268957"],
            ["Samurai", "268958"],
            ["School Life", "268959"],
            ["Shota", "268960"],
            ["Supernatural", "268961"],
            ["Survival", "268962"],
            ["Time Travel", "268963"],
            ["Traditional Games", "268964"],
            ["Vampires", "268965"],
            ["Video Games", "268966"],
            ["Villainess", "268967"],
            ["Virtual Reality", "268968"],
            ["Zombies", "268969"],
          ]),
          section("Formats"),
          ...tri([
            ["4-Koma", "268970"],
            ["Adaptation", "268973"],
            ["Anthology", "268971"],
            ["Award Winning", "268972"],
            ["Doujinshi", "268974"],
            ["Full Color", "268978"],
            ["Long Strip", "268976"],
            ["Oneshot", "268975"],
            ["Web Comic", "268977"],
          ]),
          section("Demographic"),
          ...tri([
            ["Josei", "268919"],
            ["Kodomo", "340652"],
            ["Seinen", "268920"],
            ["Shoujo", "268917"],
            ["Shounen", "268918"],
          ]),
        ],
      },
      {
        type_name: "GroupFilter",
        name: "Status",
        state: [
          ["Releasing", "releasing"],
          ["Completed", "completed"],
          ["On Hiatus", "on_hiatus"],
          ["Discontinued", "discontinued"],
          ["Not Yet Released", "not_yet_released"],
        ].map((row) => box(row[0], row[1])),
      },
      input("Author"),
      {
        type_name: "GroupFilter",
        name: "Release year",
        state: [input("From"), input("To")],
      },
      {
        type_name: "GroupFilter",
        name: "Chapters",
        state: [input("Min chapters"), input("Max chapters")],
      },
      {
        type_name: "SelectFilter",
        name: "Sort",
        state: 0,
        values: [
          ["Best match", "relevance:desc"],
          ["Recently updated", "chapter_updated_at:desc"],
          ["Recently added", "created_at:desc"],
          ["Title (A-Z)", "title:asc"],
          ["Title (Z-A)", "title:desc"],
          ["Year (newest)", "year:desc"],
          ["Year (oldest)", "year:asc"],
          ["Highest rated", "score:desc"],
          ["Trending", "trending:desc"],
          ["Most viewed - 7 days", "views_7d:desc"],
          ["Most viewed - 30 days", "views_30d:desc"],
          ["Most viewed - all time", "views_total:desc"],
          ["Most followed", "follows_total:desc"],
        ].map((row) => option(row[0], row[1])),
      },
    ];
  }
}
