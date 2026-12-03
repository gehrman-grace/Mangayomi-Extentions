const mangayomiSources = [
  {
    name: "Mgeko",
    id: 2046178395,
    lang: "en",
    baseUrl: "https://www.mgeko.cc",
    apiUrl: "",
    iconUrl:
      "https://raw.githubusercontent.com/gehrman-grace/Mangayomi-Extentions/main/image/Manga/en.mgeko.png",
    typeSource: "single",
    itemType: 0,
    version: "0.1.2",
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
    pkgPath: "manga/src/en/mgeko.js",
  },
];

class DefaultExtension extends MProvider {
  // The browse archive the source opens on:
  // https://www.mgeko.cc/browse-comics/?include_genres=Action%2CAdventure%2CFantasy&page=1
  // &min_chapters=0&max_chapters=9995&min_rating=0&safe_mode=1
  // &exclude_genres=Harem%2CRomance%2Cladies
  get defaultQuery() {
    return (
      "include_genres=Action%2CAdventure%2CFantasy&page=1&min_chapters=0" +
      "&max_chapters=9995&min_rating=0&safe_mode=1&exclude_genres=Harem%2CRomance%2Cladies"
    );
  }

  get siteBase() {
    return String(this.source.baseUrl).replace(/\/+$/, "");
  }

  get headers() {
    return {
      Referer: this.siteBase + "/",
      Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
      "User-Agent":
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
    };
  }

  // The browse page renders its cards from this JSON endpoint.
  async browseData(params) {
    const url = `${this.siteBase}/browse-comics/data/?${params}`;
    const res = await new Client().get(url, this.headers);
    if (res.statusCode !== 200) throw new Error(`Mgeko ${res.statusCode} for ${url}`);
    const body = res.body || "";
    try {
      return JSON.parse(body);
    } catch (error) {
      throw new Error("Mgeko returned an unexpected browse response.");
    }
  }

  decode(value) {
    return String(value || "")
      .replace(/&#0?39;|&#x27;/g, "'")
      .replace(/&#8217;/g, "’")
      .replace(/&#8216;/g, "‘")
      .replace(/&#8220;/g, "“")
      .replace(/&#8221;/g, "”")
      .replace(/&#8211;/g, "–")
      .replace(/&#038;|&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  absolute(url) {
    const value = String(url || "").trim();
    if (!value) return "";
    if (value.indexOf("//") === 0) return "https:" + value;
    if (value.indexOf("http") === 0) return value;
    return this.siteBase + (value.charAt(0) === "/" ? value : "/" + value);
  }

  // Every result card is <article class="comic-card"> with a cover, a title and a link.
  parseCards(html) {
    const list = [];
    const seen = {};
    const cards = String(html || "").split('class="comic-card"').slice(1);
    for (const card of cards) {
      const link = /<a href="(\/manga\/[^"]+)"/.exec(card);
      if (!link) continue;
      const url = this.absolute(link[1]);
      if (seen[url]) continue;
      seen[url] = true;

      const title = /class="comic-card__title"[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/.exec(card);
      const image = /<img[^>]*src="([^"]+)"/.exec(card);
      list.push({
        name: title ? this.decode(title[1].replace(/<[^>]+>/g, "")) : "",
        imageUrl: image ? this.absolute(this.decode(image[1])) : "",
        link: url,
      });
    }
    return list;
  }

  byName(filters, name) {
    return Array.isArray(filters) ? filters.find((filter) => filter && filter.name === name) : null;
  }

  // These lists are SortFilters: the app shows them as a dropdown of values
  // (a SelectFilter would open a picker sheet from the bottom instead). The
  // chosen row arrives as { index, ascending }.
  selected(filters, name, fallback) {
    const filter = this.byName(filters, name);
    if (!filter || !Array.isArray(filter.values)) return fallback;
    const state = filter.state;
    const raw = state && typeof state === "object" ? state.index : state;
    const index = parseInt(raw, 10);
    if (!Number.isFinite(index) || index < 0 || index >= filter.values.length) return fallback;
    const option = filter.values[index];
    return option && option.value != null ? String(option.value) : fallback;
  }

  // The Genre group is tri-state: 1 = only this, 2 = all but this, 0 = ignore.
  // A missing group falls back to the defaults the source opens on; a group the
  // app did send (even all zeros) is respected.
  genres(filters) {
    const group = this.byName(filters, "Genre");
    const included = [];
    const excluded = [];
    if (!group || !Array.isArray(group.state)) {
      return { included: ["Action", "Adventure", "Fantasy"], excluded: ["Harem", "Romance", "ladies"] };
    }
    for (const entry of group.state) {
      if (!entry || entry.value == null) continue;
      if (entry.state === 1) included.push(String(entry.value));
      else if (entry.state === 2) excluded.push(String(entry.value));
    }
    return { included: included, excluded: excluded };
  }

  isChecked(filters, name, fallback) {
    const box = this.byName(filters, name);
    if (!box || typeof box.state !== "boolean") return fallback === true;
    return box.state;
  }

  // Mirrors the site's browse filters: genre chips, the three selects, the
  // chapter/rating ranges and the extra-option checkboxes.
  archiveQuery(filters, page) {
    const number = Math.max(parseInt(page, 10) || 1, 1);
    const parts = [];
    const add = (key, value) => {
      if (value !== "" && value != null) parts.push(key + "=" + encodeURIComponent(value));
    };

    const genres = this.genres(filters);
    add("include_genres", genres.included.join(","));
    add("page", String(number));
    add("min_chapters", this.selected(filters, "Min chapters", "0"));
    add("max_chapters", this.selected(filters, "Max chapters", "9995"));
    add("min_rating", this.selected(filters, "Min rating", "0"));
    if (this.isChecked(filters, "Safe mode", true)) add("safe_mode", "1");
    add("exclude_genres", genres.excluded.join(","));
    add("status", this.selected(filters, "Status", ""));
    add("type", this.selected(filters, "Type", ""));
    add("sort", this.selected(filters, "Sort by", ""));
    if (this.isChecked(filters, "Only completed series", false)) add("only_completed", "1");
    if (this.isChecked(filters, "At least 50 chapters translated", false))
      add("only_translated", "1");
    if (this.isChecked(filters, "Hide long hiatus (> 6 months)", false))
      add("hide_on_break", "1");

    return parts.join("&");
  }

  async browse(query, page) {
    const data = await this.browseData(query);
    const pageNumber = parseInt(data.page, 10) || Math.max(parseInt(page, 10) || 1, 1);
    const totalPages = parseInt(data.num_pages, 10) || 1;
    return {
      list: this.parseCards(data.results_html),
      hasNextPage: pageNumber < totalPages,
    };
  }

  async getPopular(page) {
    return await this.browse(this.archiveQuery([], page), page);
  }

  async getLatestUpdates(page) {
    const number = Math.max(parseInt(page, 10) || 1, 1);
    return await this.browse(`sort=latest&page=${number}`, page);
  }

  async search(query, page, filters) {
    const text = query ? String(query).trim() : "";
    if (!text) return await this.browse(this.archiveQuery(filters, page), page);
    const number = Math.max(parseInt(page, 10) || 1, 1);
    return await this.browse(`q=${encodeURIComponent(text)}&page=${number}`, page);
  }

  statusCode(status) {
    const value = String(status || "").toLowerCase();
    if (value.indexOf("ongoing") >= 0) return 0;
    if (value.indexOf("complete") >= 0) return 1;
    if (value.indexOf("hiatus") >= 0) return 2;
    if (value.indexOf("dropped") >= 0 || value.indexOf("cancel") >= 0) return 3;
    if (value.indexOf("upcoming") >= 0) return 4;
    return 5;
  }

  slugOf(url) {
    const path = String(url || "")
      .replace(/^https?:\/\/[^/]+/i, "")
      .replace(/[?#].*$/, "")
      .replace(/\/+$/, "");
    const parts = path.split("/").filter((part) => part.length > 0);
    return parts.length ? parts[parts.length - 1] : "";
  }

  description(html) {
    const match = /<p class="description">([\s\S]*?)<\/p>/.exec(html);
    if (!match) return "";
    let text = this.decode(
      match[1]
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(p|div)>/gi, "\n")
        .replace(/<[^>]+>/g, "")
    );
    // The site prefixes every summary with its own boilerplate; keep the summary.
    const marker = text.indexOf("The Summary is");
    if (marker >= 0) text = text.slice(marker + "The Summary is".length).trim();
    return text.replace(/\s*\n\s*/g, "\n").trim();
  }

  async getDetail(url) {
    const link = this.absolute(url);
    const res = await new Client().get(link, this.headers);
    if (res.statusCode !== 200) throw new Error(`Mgeko ${res.statusCode} for ${link}`);
    const html = res.body || "";

    const title = /<h1[^>]*class="novel-title[^"]*"[^>]*>([\s\S]*?)<\/h1>/.exec(html);
    const image = /<meta property="og:image" content="([^"]+)"/.exec(html);
    const author = /itemprop="author">([\s\S]*?)<\/span>/.exec(html);
    const status = /<strong class="(ongoing|completed|hiatus|dropped)">/i.exec(html);

    const genres = [];
    const genreBlock = /<div class="categories">([\s\S]*?)<\/div>/.exec(html);
    if (genreBlock) {
      const regex = /<a [^>]*class="property-item"[^>]*>([\s\S]*?)<\/a>/g;
      let match;
      while ((match = regex.exec(genreBlock[1])) !== null) {
        const name = this.decode(match[1].replace(/<[^>]+>/g, ""));
        if (name && genres.indexOf(name) < 0) genres.push(name);
      }
    }

    const slug = this.slugOf(link);
    let chapters = [];
    if (slug) {
      try {
        chapters = await this.getChapters(`${this.siteBase}/manga/${slug}/all-chapters/`);
      } catch (error) {
        chapters = await this.getChapters(link);
      }
    }

    return {
      name: title ? this.decode(title[1].replace(/<[^>]+>/g, "")) : "",
      link: link,
      imageUrl: image ? this.absolute(this.decode(image[1])) : "",
      description: this.description(html),
      author: author ? this.decode(author[1].replace(/<[^>]+>/g, "")) : "",
      genre: genres,
      status: this.statusCode(status ? status[1] : ""),
      chapters: chapters,
    };
  }

  // Chapter rows: <li><a href="/reader/en/<slug>-chapter-<n>-eng-li/">…</a></li>
  parseChapters(html) {
    const chapters = [];
    const seen = {};
    const block =
      /<ul class="chapter-list"[^>]*>([\s\S]*?)<\/ul>/.exec(html) || [null, html];
    const rows =
      /<a href="(\/reader\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
    let row;
    while ((row = rows.exec(block[1])) !== null) {
      const url = this.absolute(row[1]);
      if (seen[url]) continue;
      seen[url] = true;

      const label = /<strong class="chapter-title">([\s\S]*?)<\/strong>/.exec(row[2]);
      let name = this.decode(
        (label ? label[1] : row[2]).replace(/<[^>]+>/g, "")
      )
        .replace(/-eng-li$/i, "")
        .replace(/\s*-\s*/g, " - ")
        .trim();
      if (!name) continue;
      if (/^[0-9]+(\.[0-9]+)?$/.test(name)) name = "Chapter " + name;
      else if (!/^chapter/i.test(name)) name = "Chapter " + name;

      chapters.push({ name: name, url: url, dateUpload: "" });
    }
    return chapters;
  }

  async getChapters(url) {
    const link = this.absolute(url);
    const res = await new Client().get(link, this.headers);
    if (res.statusCode !== 200) throw new Error(`Mgeko ${res.statusCode} for ${link}`);
    return this.parseChapters(res.body || "");
  }

  async getPageList(url) {
    const link = this.absolute(url);
    const res = await new Client().get(link, this.headers);
    if (res.statusCode !== 200) throw new Error(`Mgeko ${res.statusCode} for ${link}`);
    const html = res.body || "";
    const headers = { Referer: link };
    const images = [];
    const seen = {};
    const regex = /<img[^>]*class="mgr-page"[^>]*src="([^"]+)"|<img[^>]*src="([^"]+)"[^>]*class="mgr-page"/g;
    let match;
    while ((match = regex.exec(html)) !== null) {
      const src = this.absolute(this.decode(match[1] || match[2]));
      // The reader ends with the site's own credits banner, not a page.
      if (!src || seen[src] || /\/credits-[^/]+\.png$/i.test(src)) continue;
      seen[src] = true;
      images.push({ url: src, headers: headers });
    }
    if (!images.length) throw new Error("No pages found for this chapter.");
    return images;
  }

  // Mirrors the site's browse form: genre chips, Status, Type, Sort by,
  // the chapter/rating ranges and the extra options.
  // Defaults reproduce the archive URL the source opens on
  // (Action + Adventure + Fantasy, minus Harem/Romance/ladies).
  getFilterList() {
    const option = (name, value) => ({ type_name: "SelectOption", name: name, value: value });
    // A dropdown of values, like the app's sort rows; SelectFilter would open a
    // picker sheet from the bottom of the screen.
    const select = (name, rows, state) => ({
      type_name: "SortFilter",
      name: name,
      state: { index: state || 0, ascending: false, type_name: "SortState" },
      values: rows.map((row) => option(row[0], row[1])),
    });
    // Ignore / only this / all but this, like MangaFire's genre group: state 1
    // fills include_genres, state 2 fills exclude_genres.
    const tri = (included, excluded) =>
      [
        "Action",
        "Adventure",
        "Comedy",
        "Cooking",
        "Manga",
        "Drama",
        "Fantasy",
        "Gender bender",
        "Harem",
        "Historical",
        "Horror",
        "Isekai",
        "Josei",
        "Manhua",
        "Manhwa",
        "Martial arts",
        "Mature",
        "Mecha",
        "Medical",
        "Mystery",
        "One shot",
        "Psychological",
        "Romance",
        "School life",
        "Sci fi",
        "Seinen",
        "Shoujo",
        "Shounen",
        "Slice of life",
        "Sports",
        "Supernatural",
        "Tragedy",
        "Webtoons",
        "ladies",
      ].map((name) => ({
        type_name: "TriState",
        name: name,
        value: name,
        state: included.indexOf(name) >= 0 ? 1 : excluded.indexOf(name) >= 0 ? 2 : 0,
        included: true,
        ignored: true,
        excluded: true,
      }));

    return [
      {
        type_name: "GroupFilter",
        name: "Genre",
        state: tri(
          ["Action", "Adventure", "Fantasy"],
          ["Harem", "Romance", "ladies"]
        ),
      },
      select(
        "Status",
        [
          ["Any", ""],
          ["Ongoing", "ongoing"],
          ["Completed", "completed"],
          ["Hiatus", "hiatus"],
        ],
        0
      ),
      select(
        "Type",
        [
          ["Any", ""],
          ["Manga", "manga"],
          ["Manhwa", "manhwa"],
          ["Manhua", "manhua"],
          ["Webtoon", "webtoon"],
        ],
        0
      ),
      select(
        "Sort by",
        [
          ["Latest update", ""],
          ["Recently added", "recently_added"],
          ["Popular daily", "popular_daily"],
          ["Popular weekly", "popular_weekly"],
          ["Popular monthly", "popular_monthly"],
          ["Popular all time", "popular_all_time"],
          ["Top rated", "rating"],
          ["Title A-Z", "az"],
          ["Title Z-A", "za"],
        ],
        0
      ),
      select(
        "Min chapters",
        [
          ["Any", "0"],
          ["25+", "25"],
          ["50+", "50"],
          ["100+", "100"],
          ["200+", "200"],
          ["300+", "300"],
        ],
        0
      ),
      select(
        "Max chapters",
        [
          ["Any", "9995"],
          ["50", "50"],
          ["100", "100"],
          ["200", "200"],
          ["500", "500"],
          ["1000", "1000"],
        ],
        0
      ),
      select(
        "Min rating",
        [
          ["Any", "0"],
          ["3+", "30"],
          ["3.5+", "35"],
          ["4+", "40"],
          ["4.5+", "45"],
        ],
        0
      ),
      {
        type_name: "CheckBoxFilter",
        name: "Only completed series",
        state: false,
      },
      {
        type_name: "CheckBoxFilter",
        name: "At least 50 chapters translated",
        state: false,
      },
      {
        type_name: "CheckBoxFilter",
        name: "Hide long hiatus (> 6 months)",
        state: false,
      },
      {
        type_name: "CheckBoxFilter",
        name: "Safe mode",
        state: true,
      },
    ];
  }
}
