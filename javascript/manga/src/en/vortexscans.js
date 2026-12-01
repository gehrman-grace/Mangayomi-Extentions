const mangayomiSources = [
  {
    name: "Vortex Scans",
    id: 758319402,
    lang: "en",
    baseUrl: "https://vortexscans.org",
    apiUrl: "",
    iconUrl: "https://raw.githubusercontent.com/gehrman-grace/Mangayomi-Extentions/main/image/Manga/en.vortexscans.png",
    typeSource: "single",
    itemType: 0,
    version: "1.2.0",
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
    pkgPath: "manga/src/en/vortexscans.js",
  },
];

class DefaultExtension extends MProvider {
  get siteBase() {
    return String(this.source.baseUrl).replace(/\/+$/, "");
  }

  get headers() {
    return { Referer: this.siteBase + "/", Accept: "text/html,application/xhtml+xml" };
  }

  async getBody(path) {
    const url = path.indexOf("http") === 0 ? path : this.siteBase + path;
    const res = await new Client().get(url, this.headers);
    if (res.statusCode !== 200) throw new Error(`Vortex Scans ${res.statusCode} for ${url}`);
    return res.body;
  }

  async getDoc(path) {
    return new Document(await this.getBody(path));
  }

  absolute(href) {
    if (!href) return "";
    if (href.indexOf("http") === 0) return href;
    return this.siteBase + (href.charAt(0) === "/" ? href : "/" + href);
  }

  // Covers are stored as multi-megabyte PNGs. The site itself serves them
  // through the WordPress image proxy, which returns a small resized copy.
  image(url, width) {
    const value = String(url || "");
    const match = /^https?:\/\/storage\.vortexscans\.org\/(.+)$/.exec(value);
    if (!match) return value.replace(/&amp;/g, "&");
    return (
      "https://i0.wp.com/storage.vortexscans.org/" +
      match[1] +
      "?w=" + (width || 300) + "&quality=70&strip=all&ssl=1"
    );
  }

  // Reads a plain JS value out of the page's serialized data, e.g. featuredImage:"..." .
  field(body, name) {
    const match = new RegExp(name + ':"([^"]*)"').exec(body);
    return match ? match[1] : "";
  }

  seriesSlug(url) {
    const clean = String(url || "").split("#")[0].split("?")[0].replace(/\/+$/, "");
    const last = clean.split("/").pop() || "";
    try {
      return decodeURIComponent(last);
    } catch (e) {
      return last;
    }
  }

  parseList(doc) {
    const list = [];
    const seen = {};
    // Each card is a bordered row holding a poster link and a title link.
    const cards = doc.select("div.relative.h-full.flex.gap-2");
    for (const card of cards) {
      const anchors = card.select("a[href*='/series/']");
      if (!anchors.length) continue;
      const poster = anchors[0];
      const link = this.absolute(poster.attr("href"));
      if (!link || seen[link]) continue;
      seen[link] = true;

      let name = (anchors.length > 1 && anchors[1].text) || poster.attr("title") || "";
      name = name.trim();
      if (!name) continue;

      const img = card.selectFirst("img");
      const imageUrl = img
        ? this.image(img.attr("src") || img.attr("data-src") || img.attr("data-fallback-src"), 300)
        : "";
      list.push({ name: name, imageUrl: imageUrl, link: link });
    }
    return list;
  }

  // The archive numbers its pages, so the presence of a link labelled with the
  // next page is exact (no guessing from result counts).
  hasNextPage(doc, page) {
    return !!doc.selectFirst(`a[aria-label='Page ${page + 1}']`);
  }

  async getPopular(page) {
    const doc = await this.getDoc(`/series?page=${page}&sortBy=popular`);
    const list = this.parseList(doc);
    return { list: list, hasNextPage: list.length > 0 && this.hasNextPage(doc, page) };
  }

  async getLatestUpdates(page) {
    const doc = await this.getDoc(`/series?page=${page}`);
    const list = this.parseList(doc);
    return { list: list, hasNextPage: list.length > 0 && this.hasNextPage(doc, page) };
  }

  async search(query, page, filters) {
    const list = filters || [];
    const byName = (name) => list.find((f) => f && f.name === name);
    const text = (name) => {
      const filter = byName(name);
      return filter && filter.state != null ? String(filter.state).trim() : "";
    };
    const number = (value) => {
      const n = parseInt(String(value || "").trim(), 10);
      return Number.isFinite(n) && n > 0 ? n : null;
    };
    const selected = (name) => {
      const filter = byName(name);
      return filter && Array.isArray(filter.state)
        ? filter.state.filter((box) => box && box.state).map((box) => box.value)
        : [];
    };
    const groupText = (name, field) => {
      const group = byName(name);
      if (!group || !Array.isArray(group.state)) return "";
      const entry = group.state.find((row) => row && row.name === field);
      return entry && entry.state != null ? String(entry.state).trim() : "";
    };

    const params = [];
    if (query) params.push("searchTerm=" + encodeURIComponent(query));

    // Genres are tri-state ids: +id includes, -id excludes (the site's own
    // format for /series?genres=).
    const genres = [];
    const genreGroup = byName("Genres");
    if (genreGroup && Array.isArray(genreGroup.state)) {
      for (const entry of genreGroup.state) {
        if (!entry || !entry.value) continue;
        if (entry.state === 1) genres.push("+" + entry.value);
        else if (entry.state === 2) genres.push("-" + entry.value);
      }
    }
    if (genres.length) params.push("genres=" + encodeURIComponent(genres.join(",")));

    const statuses = selected("Status");
    if (statuses.length) params.push("seriesStatus=" + encodeURIComponent(statuses.join(",")));

    const availability = byName("Availability");
    if (availability && availability.values) {
      const option = availability.values[availability.state];
      if (option && option.value) params.push("saleFilter=" + option.value);
    }

    const types = selected("Type");
    if (types.length) params.push("seriesType=" + encodeURIComponent(types.join(",")));

    const studio = text("Studio");
    if (studio) params.push("studio=" + encodeURIComponent(studio));
    const tags = text("Tags");
    if (tags) params.push("tags=" + encodeURIComponent(tags));

    const year = (value) => {
      const n = parseInt(String(value || "").trim(), 10);
      return Number.isFinite(n) && n >= 1900 && n <= 2100 ? n : null;
    };
    const yearFrom = year(groupText("Release year", "From"));
    const yearTo = year(groupText("Release year", "To"));
    if (yearFrom) params.push("yearFrom=" + yearFrom);
    if (yearTo) params.push("yearTo=" + yearTo);

    const language = text("Original language");
    if (language) params.push("originalLanguage=" + encodeURIComponent(language));

    const ratings = selected("Content rating");
    if (ratings.length) params.push("contentRating=" + encodeURIComponent(ratings.join(",")));

    const minChapters = number(groupText("Chapter Count", "Min Chapters"));
    const maxChapters = number(groupText("Chapter Count", "Max Chapters"));
    if (minChapters) params.push("minChapters=" + minChapters);
    if (maxChapters) params.push("maxChapters=" + maxChapters);

    const date = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value || "").trim()) ? String(value).trim() : "");
    const createdAfter = date(groupText("Release Date", "Created After"));
    const createdBefore = date(groupText("Release Date", "Created Before"));
    if (createdAfter) params.push("createdAfter=" + createdAfter);
    if (createdBefore) params.push("createdBefore=" + createdBefore);

    const sortFilter = byName("Sort");
    if (sortFilter && sortFilter.values) {
      const sort = sortFilter.values[sortFilter.state];
      if (sort && sort.value) {
        const [key, direction] = String(sort.value).split(":");
        // The default order (latest chapters, descending) is the site's own
        // default and is left out of the URL.
        if (key && key !== "latest_chapters") params.push("sortBy=" + key);
        if (direction && !(key === "latest_chapters" && direction === "desc")) {
          params.push("sortDirection=" + direction);
        }
      }
    }

    params.push("page=" + page);
    const doc = await this.getDoc("/series?" + params.join("&"));
    const results = this.parseList(doc);
    return { list: results, hasNextPage: results.length > 0 && this.hasNextPage(doc, page) };
  }

  statusCode(status) {
    switch (String(status || "").toUpperCase()) {
      case "ONGOING":
        return 0;
      case "COMPLETED":
        return 1;
      case "HIATUS":
        return 2;
      case "DROPPED":
      case "CANCELLED":
        return 3;
      default:
        return 5;
    }
  }

  parseDate(value) {
    if (!value) return null;
    const ts = Date.parse(value);
    return Number.isNaN(ts) ? null : String(ts);
  }

  // Values in the details <dl> (Status, Type, Author, Artist, …), keyed by label.
  detailRows(doc) {
    const rows = {};
    const cells = doc.select("dl > div");
    for (const cell of cells) {
      const label = cell.selectFirst("dt");
      const value = cell.selectFirst("dd");
      if (!label || !value) continue;
      rows[String(label.text || "").replace(/[:\s]+$/g, "").toLowerCase()] = String(value.text || "").trim();
    }
    return rows;
  }

  parseChapterName(number, title) {
    const cleanTitle = String(title || "").trim();
    return "Chapter " + number + (cleanTitle ? " - " + cleanTitle : "");
  }

  // The detail page only embeds the newest 26 chapters; the full archive is
  // served by the site's chapters endpoint, which needs the post id found in
  // the page's serialized data.
  async fetchChapters(body, slug) {
    let postId = "";
    try {
      const escaped = slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match = new RegExp('\\{id:(\\d+),slug:"' + escaped + '",postTitle:').exec(body);
      if (match) postId = match[1];
    } catch (e) {
      postId = "";
    }
    if (!postId) return [];

    const res = await new Client().get(
      `${this.siteBase}/api/chapters?postId=${postId}&skip=0&take=all&order=desc`,
      this.headers
    );
    if (res.statusCode !== 200) return [];

    let data = null;
    try {
      data = JSON.parse(res.body);
    } catch (e) {
      return [];
    }
    const entries = (data && data.post && data.post.chapters) || [];
    const chapters = [];
    const seen = {};
    for (const entry of entries) {
      if (!entry || !entry.slug || seen[entry.slug]) continue;
      seen[entry.slug] = true;
      const seriesSlug = (entry.mangaPost && entry.mangaPost.slug) || slug;
      chapters.push({
        name: this.parseChapterName(entry.number, entry.title),
        url: `${this.siteBase}/series/${seriesSlug}/${entry.slug}`,
        dateUpload: this.parseDate(entry.createdAt),
      });
    }
    return chapters;
  }

  parseChapterRows(doc) {
    const chapters = [];
    const seen = {};
    for (const anchor of doc.select("a[href*='/chapter-']")) {
      const href = anchor.attr("href");
      if (!href || seen[href]) continue;
      // The "Start Reading" button also points at a chapter; its label is not a
      // chapter name, so the list is built from the actual chapter rows only.
      if (/start\s+reading/i.test(anchor.text)) continue;
      seen[href] = true;
      const link = this.absolute(href);

      let chapterName = "";
      for (const span of anchor.select("span")) {
        const text = String(span.text || "").trim();
        if (/^chapter\b/i.test(text)) {
          chapterName = text.replace(/\s+/g, " ");
          break;
        }
      }
      if (!chapterName) {
        const slug = (href.split("/").pop() || "")
          .replace(/-/g, " ")
          .replace(/\bchapter\s*/i, "Chapter ");
        chapterName = slug.trim();
      }

      const time = anchor.selectFirst("time");
      chapters.push({
        name: chapterName,
        url: link,
        dateUpload: time ? this.parseDate(time.attr("datetime")) : null,
      });
    }
    return chapters;
  }

  async getDetail(url) {
    const body = await this.getBody(url);
    const doc = new Document(body);
    const slug = this.seriesSlug(url);

    const nameEl = doc.selectFirst("h1[itemprop='name']") || doc.selectFirst("h1");
    let name = nameEl ? nameEl.text : "";
    if (!name) {
      const og = doc.selectFirst("meta[property='og:title']");
      name = og ? og.attr("content") : "";
    }
    // The <h1> carries the format ("Reality Quest Manhwa"); the title does not.
    name = name.replace(/\s+(manhwa|manga|manhua|comic)$/i, "").trim();

    // The cover is rendered client-side, so the serialized featured image is
    // the only reliable source for it.
    let imageUrl = this.image(this.field(body, "featuredImage"), 400);
    if (!imageUrl) {
      const cover = doc.selectFirst("img[itemprop='image']");
      imageUrl = cover ? this.image(cover.attr("src") || cover.attr("data-fallback-src"), 400) : "";
    }

    const rows = this.detailRows(doc);
    const status = this.statusCode(rows["status"] || "");

    let description = "";
    const descEl = doc.selectFirst("meta[name='description']");
    if (descEl) description = String(descEl.attr("content") || "").trim();

    const genre = [];
    for (const link of doc.select("a[href*='genre']")) {
      const text = String(link.text || "").trim();
      if (text && genre.indexOf(text) < 0) genre.push(text);
    }

    let chapters = [];
    try {
      chapters = await this.fetchChapters(body, slug);
    } catch (e) {
      chapters = [];
    }
    if (!chapters.length) chapters = this.parseChapterRows(doc);

    return {
      name: name,
      link: this.absolute(url),
      imageUrl: imageUrl,
      description: description,
      author: rows["author"] || "",
      artist: rows["artist"] || "",
      status: status,
      genre: genre,
      chapters: chapters,
    };
  }

  async getPageList(url) {
    const doc = await this.getDoc(url);
    const headers = { Referer: this.absolute(url) };
    const pages = [];
    for (const img of doc.select("figure.image-container img")) {
      const src = img.attr("src") || img.attr("data-src") || "";
      if (src && pages.indexOf(src) < 0) pages.push(src);
    }
    if (!pages.length) {
      // Older/newer reader layouts still tag the real page images.
      for (const img of doc.select("img[data-reader-page-image]")) {
        const src = img.attr("src") || "";
        if (src && pages.indexOf(src) < 0) pages.push(src);
      }
    }
    if (!pages.length) throw new Error("Vortex Scans returned no pages for this chapter.");
    return pages.map((pageUrl) => ({ url: pageUrl, headers: headers }));
  }

  // Mirrors https://vortexscans.org/series: Sort, Genres (include/exclude),
  // Status, Availability, Type, Studio, Tags, Release year, Original
  // language, Content rating, Chapter Count and Release Date.
  getFilterList() {
    const option = (name, value) => ({ type_name: "SelectOption", name: name, value: value });
    const box = (name, value) => ({ type_name: "CheckBox", name: name, value: value, state: false });
    const input = (name) => ({ type_name: "TextFilter", name: name, state: "" });
    // The site's genres are tri-state: click to include, again to exclude.
    const genres = [
            ["Action", "1"],
            ["Drama", "2"],
            ["Shounen", "3"],
            ["Sports", "4"],
            ["Manhwa", "5"],
            ["Martial Arts", "6"],
            ["Comedy", "7"],
            ["Fantasy", "8"],
            ["Horror", "9"],
            ["Seinen", "10"],
            ["Supernatural", "11"],
            ["Mature", "12"],
            ["Adventure", "13"],
            ["Monsters", "14"],
            ["System", "15"],
            ["Reincarnation", "16"],
            ["Revenge", "17"],
            ["Slice Of Life", "18"],
            ["Historical", "19"],
            ["Romance", "20"],
            ["Josei", "21"],
            ["Shoujo", "22"],
            ["School Life", "23"],
            ["terror", "24"],
            ["elf", "25"],
            ["shojo", "26"],
            ["Video Games", "27"],
            ["Fantas", "28"],
            ["WEB COMIC", "29"],
            ["Webtoons", "30"],
            ["Murim", "31"],
            ["Restaurant", "32"],
            ["Webtoon", "33"],
            ["+100 Chapter", "34"],
            ["Tower", "35"],
            ["Legendary ", "36"],
            ["Dungeons", "37"],
            ["bully", "38"],
            ["orphan", "39"],
            ["Sci-Fi", "40"],
            ["Gore", "41"],
            ["Isekai", "42"],
            ["magic", "43"],
            ["blood", "44"],
            ["war", "45"],
            ["magic and sword", "46"],
            ["academy", "47"],
            ["violence", "48"],
            ["Harem", "49"],
            ["Myth", "50"],
            ["OverpoweredMC", "51"],
            ["TerritoryManagement", "52"],
            ["Swordsman", "53"],
            ["Necromancer", "54"],
            ["Mage", "55"],
            ["JackOfAllTrades", "56"],
            ["Artifacts", "57"],
            ["CharacterGrowth", "58"],
            ["Mercenary", "59"],
            ["Elementals", "60"],
            ["Genius", "61"],
            ["Psychological", "62"],
            ["Tragedy", "63"],
            ["Gender Bender", "64"],
            ["Streamer", "405"],
            ["office", "423"],
            ["Modern Fantasy", "424"],
            ["super powers", "586"],
            ["mystery", "588"],
            ["Steampunk", "618"],
            ["SciFiAction", "619"],
            ["SciFi", "621"],
            ["cyperpunk", "622"],
            ["edgerunner", "623"],
            ["Neo-Noir", "624"],
            ["Thriller", "625"],
            ["Crime Mystery", "626"],
            ["Survival", "628"],
            ["Corporate Conspiracy", "629"],
            ["Bullying", "1359"],
            ["Delinquents", "1360"],
            ["Twins", "1361"],
            ["Identity Switch", "1362"],
            ["Family", "1507"],
            ["Shonen", "1557"],
            ["Urban", "1599"],
            ["High IQ", "1600"],
            ["Decisive", "1601"],
            ["Ruthless", "1602"],
            ["the death game", "1623"],
            ["the proactive", "1624"],
            ["Hunter", "1628"],
            ["Level Up", "1629"],
            ["Hot-Blooded", "1656"],
            ["Manly", "1657"],
            ["Zombies", "1658"],
            ["Apocalypse", "1660"],
            ["Vampire", "1667"],
            ["Worldbuilding", "1737"],
            ["DeathGame", "1743"],
            ["Refreshing", "1753"],
            ["CompetentMC", "1754"],
            ["Royalty", "1756"],
            ["PeriodPiece", "1757"],
            ["PostApocalyptic", "1814"],
            ["Cyberpunk", "1816"],
            ["Dystopian", "1817"],
            ["Martial_arts", "2866"],
            ["School_life", "2945"],
    ].map((row) => ({
      type_name: "TriState",
      name: row[0],
      value: row[1],
      state: 0,
      included: true,
      ignored: true,
      excluded: true,
    }));
    const section = (name) => ({ type_name: "HeaderFilter", name: name, type: "" });
    const pick = (name, rows) => ({
      type_name: "GroupFilter",
      name: name,
      state: rows.map((row) => box(row[0], row[1])),
    });

    return [
      {
        type_name: "SelectFilter",
        name: "Sort",
        state: 0,
        values: [
          option("Latest Chapters", "latest_chapters:desc"),
          option("Recently Updated", "recently_updated:desc"),
          option("Most Popular", "popular:desc"),
          option("Popular worldwide", "popular_global:desc"),
          option("Top rated", "top_rated:desc"),
          option("Newest Added", "newest:desc"),
          option("Oldest First", "oldest:asc"),
          option("Release year (newest)", "year_newest:desc"),
          option("Release year (oldest)", "year_oldest:asc"),
          option("Most Chapters", "most_chapters:desc"),
          option("A-Z", "alphabetical:asc"),
        ],
      },
      {
        type_name: "GroupFilter",
        name: "Genres",
        state: [section("Genres")].concat(genres),
      },
      pick("Status", [
        ["Ongoing", "ongoing"],
        ["Completed", "completed"],
        ["Cancelled", "cancelled"],
        ["Dropped", "dropped"],
        ["Mass Released", "massReleased"],
        ["Coming Soon", "comingSoon"],
        ["One Shot", "oneShot"],
        ["Hiatus", "hiatus"],
      ]),
      {
        type_name: "SelectFilter",
        name: "Availability",
        state: 0,
        values: [
          option("Any", ""),
          option("On Sale", "on_sale"),
          option("Full Price", "not_on_sale"),
        ],
      },
      pick("Type", [
        ["Manhwa", "manhwa"],
        ["Manhua", "manhua"],
        ["Manga", "manga"],
        ["Spanish", "spanish"],
        ["Russian", "russian"],
        ["Novel", "novel"],
      ]),
      input("Studio"),
      input("Tags"),
      {
        type_name: "GroupFilter",
        name: "Release year",
        state: [input("From"), input("To")],
      },
      input("Original language"),
      pick("Content rating", [
        ["All ages", "safe"],
        ["Teen", "suggestive"],
        ["Mature (18+)", "erotica"],
        ["Adult (18+)", "pornographic"],
      ]),
      {
        type_name: "GroupFilter",
        name: "Chapter Count",
        state: [input("Min Chapters"), input("Max Chapters")],
      },
      {
        type_name: "GroupFilter",
        name: "Release Date",
        state: [input("Created After"), input("Created Before")],
      },
    ];
  }
}
