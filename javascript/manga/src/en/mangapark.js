const mangayomiSources = [
  {
    name: "Manga Park",
    id: 1312610113,
    lang: "en",
    baseUrl: "https://mangapark.cc",
    apiUrl: "",
    iconUrl:
      "https://raw.githubusercontent.com/gehrman-grace/Mangayomi-Extentions/main/image/Manga/en.mangapark.png",
    typeSource: "single",
    itemType: 0,
    version: "0.2.0",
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
    pkgPath: "manga/src/en/mangapark.js",
  },
];

class DefaultExtension extends MProvider {
  get siteBase() {
    return String(this.source.baseUrl).replace(/\/+$/, "");
  }

  // The listing the source opens on:
  // https://mangapark.cc/search?type%5B%5D=manhwa&genre%5B%5D=action&genre%5B%5D=adventure&genre%5B%5D=revenge&status%5B%5D=1&sort=rating
  // Best rated Action/Adventure/Revenge manhwa that is still ongoing.
  get defaultQuery() {
    return "type[]=manhwa&genre[]=action&genre[]=adventure&genre[]=revenge&status[]=1&sort=rating";
  }

  get headers() {
    return {
      "User-Agent":
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml",
      Referer: this.siteBase + "/",
    };
  }

  async getDoc(path) {
    const url = path.indexOf("http") === 0 ? path : this.siteBase + path;
    const res = await new Client().get(url, this.headers);
    if (res.statusCode !== 200) throw new Error(`Manga Park ${res.statusCode} for ${url}`);
    return new Document(res.body);
  }

  // Cards: div.unit holding a poster anchor to /manga/<slug>, the cover image
  // and (for the updated feed) the latest chapters of that series.
  parseList(doc) {
    const list = [];
    const seen = {};
    for (const unit of doc.select("div.unit")) {
      const poster = unit.selectFirst("a.poster");
      const href = poster ? poster.attr("href") : "";
      if (!href || href.indexOf("/manga/") < 0 || seen[href]) continue;
      seen[href] = true;

      let name = String((poster && poster.attr("title")) || "").trim();
      if (!name) {
        const titleLink = unit.selectFirst("div.info a[href^='/manga/']");
        name = titleLink ? titleLink.text : "";
      }
      if (!name) {
        const img = unit.selectFirst("img");
        name = img ? String(img.attr("alt") || "").trim() : "";
      }
      name = String(name || "").trim();
      if (!name) continue;
      if (this.isNovel(unit, name)) continue;

      const img = unit.selectFirst("img");
      const imageUrl = img ? String(img.attr("data-src") || img.attr("src") || "").trim() : "";
      list.push({ name: name, imageUrl: imageUrl, link: this.siteBase + href });
    }
    return list;
  }

  // Novels are catalogued as manga entries ("Solo Leveling: Ragnarok (Novel)")
  // but have no pages, so cards the site tags as Novel are left out of every
  // listing and search result.
  isNovel(unit, name) {
    const type = unit.selectFirst("span.type");
    const label = type ? String(type.text || "").trim().toLowerCase() : "";
    if (label) return label === "novel";
    return /\(novel\)$/i.test(String(name || "").trim());
  }

  hasPage(doc, page) {
    const wanted = new RegExp(`[?&]page=${page}(&|$)`);
    for (const anchor of doc.select("a.page-link")) {
      if (wanted.test(String(anchor.attr("href") || ""))) return true;
    }
    return false;
  }

  async listing(path, page) {
    const doc = await this.getDoc(path);
    return { list: this.parseList(doc), hasNextPage: this.hasPage(doc, page + 1) };
  }

  // Values are written the way the site's own filter form writes them:
  // type[]=manhwa&genre[]=action&...
  encodeQuery(query) {
    return query
      .split("&")
      .map((part) => {
        const split = part.indexOf("=");
        if (split < 0) return encodeURIComponent(part);
        return (
          encodeURIComponent(part.slice(0, split)) +
          "=" +
          encodeURIComponent(part.slice(split + 1))
        );
      })
      .join("&");
  }

  async getPopular(page) {
    return await this.listing(`/search?${this.encodeQuery(this.defaultQuery)}&page=${page}`, page);
  }

  async getLatestUpdates(page) {
    return await this.listing(`/updated?page=${page}`, page);
  }

  async search(query, page, filters) {
    const text = query ? String(query).trim() : "";
    if (!text && !this.hasSelection(filters)) return await this.getPopular(page);
    return await this.listing(this.searchPath(text, filters, page), page);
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
    for (const name of ["Type", "Genre", "Status", "Year from", "Year to", "Chapters"]) {
      if (this.selected(filters, name) || this.typed(filters, name)) return true;
    }
    return this.selected(filters, "Sort by") !== "recently_updated";
  }

  // The website's search form: q, type[], genre[], status[], year_from,
  // year_to, minchap and sort.
  searchPath(text, filters, page) {
    const parts = [];
    if (text) parts.push(`q=${encodeURIComponent(text)}`);

    const read = [
      ["Type", "type[]"],
      ["Genre", "genre[]"],
      ["Status", "status[]"],
    ];
    for (const row of read) {
      const value = this.selected(filters, row[0]);
      if (value) parts.push(`${row[1]}=${encodeURIComponent(value)}`);
    }

    const numbers = [
      ["Year from", "year_from"],
      ["Year to", "year_to"],
      ["Chapters", "minchap"],
    ];
    for (const row of numbers) {
      const value = this.typed(filters, row[0]);
      if (value) parts.push(`${row[1]}=${encodeURIComponent(value)}`);
    }

    parts.push(`sort=${encodeURIComponent(this.selected(filters, "Sort by") || "recently_updated")}`);
    parts.push(`page=${page}`);
    return `/search?${parts.join("&")}`;
  }

  slugFrom(url) {
    const parts = String(url || "")
      .split("?")[0]
      .split("#")[0]
      .split("/")
      .filter((part) => part.length > 0);
    const manga = parts.indexOf("manga");
    if (manga >= 0 && parts[manga + 1]) return parts[manga + 1];
    return parts.length ? parts[parts.length - 1] : "";
  }

  statusCode(status) {
    switch (String(status || "").trim().toLowerCase()) {
      case "ongoing":
      case "publishing":
        return 0;
      case "completed":
      case "finished":
        return 1;
      case "hiatus":
      case "on hiatus":
        return 2;
      case "cancelled":
      case "canceled":
      case "discontinued":
        return 3;
      default:
        return 5;
    }
  }

  // The sidebar lists the series under labels such as "Author:", "Type:",
  // "Genres:" and "Published:". Author and artist names, and the genres, are
  // links inside those rows.
  metaRow(doc, label) {
    for (const row of doc.select("div.meta > div")) {
      const text = String((row && row.text) || "").trim();
      if (text.toLowerCase().indexOf(label.toLowerCase()) !== 0) continue;
      return row;
    }
    return null;
  }

  metaNames(doc, label) {
    const row = this.metaRow(doc, label);
    if (!row) return "";
    const names = [];
    for (const anchor of row.select("a")) {
      const text = String(anchor.text || "").trim();
      if (text && names.indexOf(text) < 0) names.push(text);
    }
    if (!names.length) {
      const text = String(row.text || "")
        .replace(new RegExp(label + "\\s*:?", "i"), "")
        .trim();
      if (text) names.push(text);
    }
    return names.join(", ");
  }

  parseChapters(root) {
    const chapters = [];
    const seen = {};
    for (const item of root.select("li.item")) {
      const anchor = item.selectFirst("a[href*='/read/']");
      const href = anchor ? String(anchor.attr("href") || "") : "";
      if (!href || seen[href]) continue;
      seen[href] = true;

      let name = String(anchor.attr("title") || "").trim();
      if (!name) {
        const span = item.selectFirst("span");
        name = span ? String(span.text || "").trim() : "";
      }
      if (!name) continue;
      // The chapter title repeats the series name: "Chapter 53: <series> Chapter 53".
      const cut = name.indexOf(": ");
      if (cut > 0 && name.slice(cut + 2).indexOf(name.slice(0, cut)) >= 0) {
        name = name.slice(0, cut);
      }
      chapters.push({ name: name, url: this.siteBase + href, dateUpload: "" });
    }
    return chapters;
  }

  // The page lists the newest 200 chapters; the rest arrive in batches of 200
  // from /manga/<slug>/chapters?offset=<n> until the batch says it is the last.
  async getChapterList(slug, doc) {
    const chapters = [];
    const seen = {};
    const add = (list) => {
      for (const chapter of list) {
        if (seen[chapter.url]) continue;
        seen[chapter.url] = true;
        chapters.push(chapter);
      }
    };

    const list = doc.selectFirst("ul.chapter-list-item");
    add(this.parseChapters(doc));
    if (!list) return chapters;

    const total = parseInt(list.attr("data-total") || "0", 10);
    let offset = parseInt(list.attr("data-offset") || "0", 10);
    let hasMore = list.attr("data-has-more") === "true";
    let guard = 0;
    while (hasMore && offset < total && guard < 50) {
      guard += 1;
      const fragment = await this.getDoc(`/manga/${slug}/chapters?offset=${offset}`);
      add(this.parseChapters(fragment));
      const meta = fragment.selectFirst("span.chapter-batch-meta");
      const next = meta ? parseInt(meta.attr("data-next-offset") || "0", 10) : 0;
      hasMore = !!meta && meta.attr("data-has-more") === "true";
      if (!next || next <= offset) break;
      offset = next;
    }
    return chapters;
  }

  async getDetail(url) {
    const slug = this.slugFrom(url);
    const doc = await this.getDoc(`/manga/${slug}`);

    let name = "";
    const h1 = doc.selectFirst("h1");
    if (h1) name = String(h1.text || "").trim();
    if (!name) {
      const img = doc.selectFirst("div.poster img");
      name = img ? String(img.attr("alt") || "").trim() : "";
    }

    const cover = doc.selectFirst("div.poster img");
    const imageUrl = cover ? String(cover.attr("src") || "").trim() : "";

    const descriptionNode = doc.selectFirst("div.description div.text");
    const description = descriptionNode ? String(descriptionNode.text || "").trim() : "";

    const statusNode = doc.selectFirst("#manga-page .info p");
    const status = this.statusCode(statusNode ? statusNode.text : "");

    const genreList = [];
    const genresRow = this.metaRow(doc, "Genres");
    if (genresRow) {
      for (const anchor of genresRow.select("a")) {
        const text = String(anchor.text || "").trim();
        if (text && genreList.indexOf(text) < 0) genreList.push(text);
      }
    }
    const typeRow = this.metaRow(doc, "Type");
    if (typeRow) {
      const text = String(typeRow.text || "")
        .trim()
        .replace(/^Type\s*:?\s*/i, "")
        .trim();
      if (text && genreList.indexOf(text) < 0) genreList.unshift(text);
    }

    return {
      name: name,
      link: this.siteBase + "/manga/" + slug,
      imageUrl: imageUrl,
      description: description,
      author: this.metaNames(doc, "Author"),
      artist: this.metaNames(doc, "Artist"),
      genre: genreList,
      status: status,
      chapters: await this.getChapterList(slug, doc),
    };
  }

  // Reader pages hold one figure per page image. Two URL shapes are in use:
  // .../storage/chapters/<hash>/001.png and .../<cd>/chapter/<hash>/1-<hash>.jpg.
  async getPageList(url) {
    const path = String(url).indexOf(this.siteBase) === 0 ? String(url).slice(this.siteBase.length) : url;
    const doc = await this.getDoc(path || url);
    const headers = { Referer: this.siteBase + "/" };
    const pages = [];
    const seen = {};
    let nodes = doc.select("section.chapter-reader img");
    if (!nodes.length) nodes = doc.select("figure img");
    for (const img of nodes) {
      const src = String(img.attr("data-src") || img.attr("src") || "").trim();
      if (!src || src.indexOf("http") !== 0 || seen[src]) continue;
      seen[src] = true;
      pages.push({ url: src, headers: headers });
    }
    if (!pages.length) throw new Error("Manga Park returned no pages for this chapter.");
    return pages;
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

    const genres = [
      ["Action", "action"],
      ["Adaptation", "adaptation"],
      ["Adult", "adult"],
      ["Adult Cast", "adult-cast"],
      ["Adventure", "adventure"],
      ["Aliens", "aliens"],
      ["Animals", "animals"],
      ["Anthology", "anthology"],
      ["Award Winning", "award-winning"],
      ["Boys' Love", "boys-love"],
      ["Childcare", "childcare"],
      ["Comedy", "comedy"],
      ["Cooking", "cooking"],
      ["Crazy MC", "crazy-mc"],
      ["Crime", "crime"],
      ["Crossdressing", "crossdressing"],
      ["Dark Fantasy", "dark-fantasy"],
      ["Delinquents", "delinquents"],
      ["Demons", "demons"],
      ["Doujinshi", "doujinshi"],
      ["Drama", "drama"],
      ["Dungeons", "dungeons"],
      ["Eastern", "eastern"],
      ["Ecchi", "ecchi"],
      ["Fan Colored", "fan-colored"],
      ["Fantasy", "fantasy"],
      ["Full Color", "full-color"],
      ["Game", "game"],
      ["Gender Bender", "gender-bender"],
      ["Genius MC", "genius-mc"],
      ["Ghosts", "ghosts"],
      ["Girls' Love", "girls-love"],
      ["Gore", "gore"],
      ["Gyaru", "gyaru"],
      ["Harem", "harem"],
      ["High Stakes Game", "high-stakes-game"],
      ["Historical", "historical"],
      ["Horror", "horror"],
      ["Isekai", "isekai"],
      ["Josei", "josei"],
      ["Long Strip", "long-strip"],
      ["Love Polygon", "love-polygon"],
      ["Magic", "magic"],
      ["Magical Girls", "magical-girls"],
      ["Martial Arts", "martial-arts"],
      ["Mature", "mature"],
      ["Mecha", "mecha"],
      ["Medical", "medical"],
      ["Military", "military"],
      ["Monster Girls", "monster-girls"],
      ["Monsters", "monsters"],
      ["Murim", "murim"],
      ["Music", "music"],
      ["Mystery", "mystery"],
      ["Mythology", "mythology"],
      ["Necromancer", "necromancer"],
      ["Ninja", "ninja"],
      ["Organized Crime", "organized-crime"],
      ["Otaku Culture", "otaku-culture"],
      ["Overpowered", "overpowered"],
      ["Parody", "parody"],
      ["Philosophical", "philosophical"],
      ["Post-Apocalyptic", "post-apocalyptic"],
      ["Psychological", "psychological"],
      ["Regression", "regression"],
      ["Reincarnation", "reincarnation"],
      ["Revenge", "revenge"],
      ["Reverse Harem", "reverse-harem"],
      ["Romance", "romance"],
      ["Romantic Subtext", "romantic-subtext"],
      ["School Life", "school-life"],
      ["Sci-Fi", "sci-fi"],
      ["Seinen", "seinen"],
      ["Self-Published", "self-published"],
      ["Sexual Violence", "sexual-violence"],
      ["Shota", "shota"],
      ["Shoujo", "shoujo"],
      ["Shounen", "shounen"],
      ["Showbiz", "showbiz"],
      ["Slice of Life", "slice-of-life"],
      ["Smut", "smut"],
      ["Space", "space"],
      ["Sports", "sports"],
      ["Streaming", "streaming"],
      ["Suggestive", "suggestive"],
      ["Super Power", "super-power"],
      ["Superhero", "superhero"],
      ["Supernatural", "supernatural"],
      ["Survival", "survival"],
      ["System", "system"],
      ["Thriller", "thriller"],
      ["Time Travel", "time-travel"],
      ["Tower", "tower"],
      ["Tragedy", "tragedy"],
      ["Transmigration", "transmigration"],
      ["Urban Fantasy", "urban-fantasy"],
      ["User Created", "user-created"],
      ["Vampires", "vampires"],
      ["Vanilla", "vanilla"],
      ["Video Games", "video-games"],
      ["Villainess", "villainess"],
      ["Virtual Reality", "virtual-reality"],
      ["Web Comic", "web-comic"],
      ["Workplace", "workplace"],
      ["Wuxia", "wuxia"],
      ["Xianxia", "xianxia"],
      ["Xuanhuan", "xuanhuan"],
      ["Zombies", "zombies"],
    ];

    // The site also lists a Novel type; novels stay out of this source.
    return [
      select("Type", [
        ["Any", ""],
        ["Manga", "manga"],
        ["Manhwa", "manhwa"],
        ["Manhua", "manhua"],
        ["Webcomic", "other"],
      ]),
      select("Genre", [["Any", ""]].concat(genres)),
      select("Status", [
        ["Any", ""],
        ["Releasing", "1"],
        ["Finished", "2"],
        ["On Hiatus", "3"],
        ["Discontinued", "4"],
      ]),
      text("Year from"),
      text("Year to"),
      text("Chapters"),
      select("Sort by", [
        ["Latest update", "recently_updated"],
        ["Recently added", "recently_added"],
        ["Title (A-Z)", "title_az"],
        ["Title (Z-A)", "title_za"],
        ["Year (newest)", "year_desc"],
        ["Year (oldest)", "year_asc"],
        ["Highest rated", "rating"],
      ]),
    ];
  }
}
