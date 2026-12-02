const mangayomiSources = [
  {
    "name": "Atsumaru",
    "id": 2829806388,
    "baseUrl": "https://atsu.moe",
    "lang": "en",
    "typeSource": "single",
    "iconUrl": "https://raw.githubusercontent.com/gehrman-grace/Mangayomi-Extentions/main/image/Manga/en.atsu.png",
    "dateFormat": "",
    "dateFormatLocale": "",
    "isNsfw": false,
    "hasCloudflare": false,
    "sourceCodeUrl": "",
    "apiUrl": "",
    "version": "1.0.10",
    "isManga": true,
    "itemType": 0,
    "isFullData": false,
    "appMinVerReq": "0.5.0",
    "additionalParams": "",
    "sourceCodeLanguage": 1,
    "notes": "",
    "pkgPath": "manga/src/en/atsumaru.js",
  },
];

class DefaultExtension extends MProvider {
  constructor() {
    super();
    this.client = new Client();
  }

  getPreference(key) {
    return new SharedPreferences().get(key);
  }

  getHeaders() {
    return {
      Accept: "*/*",
      Referer: this.source.baseUrl,
      "Content-Type": "application/json",
      "User-Agent": "MangaYomi",
    };
  }

  getImageHeaders() {
    return {
      Accept: "image/avif,image/webp,*/*",
      Referer: this.source.baseUrl,
    };
  }

  get supportsLatest() {
    return true;
  }

  getBaseUrl() {
    return this.source.baseUrl;
  }

  getAdultParam() {
    var value = this.getPreference("atsumaru_show_adult");
    return value === true || value == "true" ? "&adult=1" : "";
  }

  isAdultEnabled(filters) {
    var pref = this.getPreference("atsumaru_show_adult");
    if (pref === true || pref == "true") return true;

    var filter = this.filterByName(filters, "Adult Content");
    if (!filter || !filter.values) return false;
    var chosen = filter.values[filter.state];
    return chosen ? chosen.value == "true" : false;
  }

  filterByName(filters, name) {
    var list = filters || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].name == name) return list[i];
    }
    return null;
  }

  async requestJson(slug) {
    var baseUrl = this.getBaseUrl();
    var url = slug.includes("http") ? slug : baseUrl + slug;
    var res = await this.client.get(url, this.getHeaders());
    if (res.statusCode != 200) {
      throw new Error(`${url} returned status code ${res.statusCode}`);
    }
    return JSON.parse(res.body);
  }
  
  getCdnUrl() {
    return "https://cdn.atsu.moe";
  }

  toImageUrl(path) {
    if (path == null || path == "") return "";

    if (typeof path == "object") {
      path = path.image || path.url || path.mediumImage || path.smallImage || "";
    }

    if (path.startsWith("http")) return path.replace(/^https?:?\/\//, "https://");
    if (path.startsWith("//")) return `https:${path}`;

    path = path.replace(/^\//, "").replace(/^static\//, "");
    return `${this.getCdnUrl()}/static/${path}`.replace(
      /^https?:?\/\//,
      "https://"
    );
  }

  // The API only advertises the -small/-medium/-large derivatives as AVIF,
  // which the app's image decoder loads only intermittently, but the CDN
  // serves the same derivative names as WebP too: -medium.webp is 360x540
  // and ~60 KB, against 1-6 MB for some originals. "medium" for grids and
  // "large" for the detail header (400x600).
  coverVariant(path, size) {
    if (path == null || path == "") return "";
    var base = this.toImageUrl(path)
      .replace(/\.[a-z0-9]+$/i, "")
      .replace(/-(small|medium|large)$/i, "");
    return `${base}-${size}.webp`;
  }

  toCoverUrl(item, size) {
    if (item == null) return "";
    var poster = item.poster;
    if (typeof poster == "string") poster = { image: poster };
    var candidates = [
      item.mediumImage,
      item.image,
      poster && poster.image,
      item.largeImage,
      item.smallImage,
      poster && poster.largeImage,
      poster && poster.mediumImage,
      poster && poster.smallImage,
      item.posterMedium,
      item.posterSmall,
    ];
    for (var i = 0; i < candidates.length; i++) {
      var value = candidates[i];
      if (value != null && value != "") {
        return this.coverVariant(value, size || "medium");
      }
    }
    return "";
  }

  toManga(item) {
    return {
      name: item.title || item.englishTitle || "",
      link: `${this.getBaseUrl()}/manga/${item.id}`,
      imageUrl: this.toCoverUrl(item),
    };
  }

  async browse(slug) {
    var body = await this.requestJson(slug);
    var items = body.items || [];
    return {
      list: items.map((item) => this.toManga(item)),
      hasNextPage: items.length > 0,
    };
  }

  // Opening the source shows the site's explore default:
  // https://atsu.moe/explore?timeframe=daily&genres=39.37&excludeGenres=46.180.4.10&types=Manhwa
  async getPopular(page) {
    var limit = 40;
    var offset = Math.max(parseInt(page) - 1, 0) * limit;
    var slug =
      `/api/home2/popular?offset=${offset}&limit=${limit}` +
      `&types=Manhwa&mediums=Comic` +
      `&includedTags=39,37` +
      `&excludedTags=46,180,4,10` +
      `&timeframe=daily` +
      this.getAdultParam();
    return await this.browse(slug);
  }

  async getLatestUpdates(page) {
    var limit = 40;
    var offset = Math.max(parseInt(page) - 1, 0) * limit;
    var slug = `/api/home2/recentlyUpdated?offset=${offset}&limit=${limit}&types=Manga,Manwha,Manhua,OEL&mediums=Comic${this.getAdultParam()}`;
    return await this.browse(slug);
  }

  addQueryParam(params, key, value) {
    if (value != null && value !== "") {
      params.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
    }
  }

  // Genres are the site's tri-state rows: 1 includes, 2 excludes, 0 ignores.
  tristateValues(filter) {
    var included = [];
    var excluded = [];
    if (!filter || !filter.state) return { included, excluded };
    filter.state.forEach((item) => {
      if (item.state === 1 || item.state == "1") included.push(item.value);
      else if (item.state === 2 || item.state == "2") excluded.push(item.value);
    });
    return { included, excluded };
  }

  selectedGroupValues(filter) {
    var values = [];
    if (!filter || !filter.state) return values;
    filter.state.forEach((item) => {
      if (item.state == true) values.push(item.value);
    });
    return values;
  }

  selectedValue(filter, fallback) {
    if (!filter || !filter.values) return fallback;
    var selected = filter.values[filter.state];
    return selected ? selected.value : fallback;
  }

  addExactFilter(filterBy, field, values) {
    if (values.length == 0) return;
    filterBy.push(values.map((value) => `${field}:=\`${value}\``).join(" && "));
  }

  addListFilter(filterBy, field, values) {
    if (values.length == 0) return;
    filterBy.push(`${field}:=[${values.map((value) => `\`${value}\``).join(",")}]`);
  }

  // Typesense drops any document whose array field contains one of the values.
  addExcludeFilter(filterBy, field, values) {
    if (values.length == 0) return;
    filterBy.push(`${field}:!=[${values.map((value) => `\`${value}\``).join(",")}]`);
  }

  // The filters every search carries, read by name so the list can grow.
  buildSearchParams(query, filters, extraFilter) {
    var filterBy = ["hidden:!=true"];

    var genres = this.tristateValues(this.filterByName(filters, "Genres"));
    this.addExactFilter(filterBy, "genreIds", genres.included);
    // Including and excluding the same genre returns nothing, so an explicit
    // include wins over the exclude list.
    this.addExcludeFilter(
      filterBy,
      "genreIds",
      genres.excluded.filter((value) => genres.included.indexOf(value) == -1)
    );
    var tags = this.tristateValues(this.filterByName(filters, "Tags"));
    this.addExactFilter(filterBy, "tagIds", tags.included);
    this.addExcludeFilter(
      filterBy,
      "tagIds",
      tags.excluded.filter((value) => tags.included.indexOf(value) == -1)
    );
    this.addListFilter(filterBy, "type", this.selectedGroupValues(this.filterByName(filters, "Manga Type")));
    this.addListFilter(filterBy, "status", this.selectedGroupValues(this.filterByName(filters, "Publishing Status")));

    var year = this.selectedValue(this.filterByName(filters, "Release Year"), "");
    if (year != "") filterBy.push(`releaseYear:=[${year}]`);

    var minChapters = this.selectedValue(this.filterByName(filters, "Minimum Chapters"), "");
    if (minChapters != "") filterBy.push(`chapterCount:>=${minChapters}`);

    if (!this.isAdultEnabled(filters)) {
      filterBy.push("isAdult:=false");
    }

    var officialTranslation = this.selectedValue(this.filterByName(filters, "Official Translation"), "false");
    if (officialTranslation == "true") {
      filterBy.push("officialTranslation:=true");
    }

    if (extraFilter) filterBy.push(extraFilter);

    var params = [];
    var hasQuery = query != null && query.trim() != "";
    this.addQueryParam(params, "q", hasQuery ? query : "*");
    this.addQueryParam(params, "filter_by", filterBy.join(" && "));
    this.addQueryParam(params, "sort_by", this.selectedValue(this.filterByName(filters, "Sort By"), "views:desc"));

    if (hasQuery) {
      this.addQueryParam(params, "query_by", "title,englishTitle,otherNames,authors");
      this.addQueryParam(params, "query_by_weights", "4,3,2,1");
      this.addQueryParam(params, "num_typos", "4,3,2,1");
    }

    return params;
  }

  async search(query, page, filters) {
    filters = filters && filters.length > 0 ? filters : this.getFilterList();

    var timeframe = this.selectedValue(this.filterByName(filters, "Time frame"), "");
    if (timeframe) {
      return await this.trendingSearch(query, page, filters, timeframe);
    }

    var params = this.buildSearchParams(query, filters, null);
    this.addQueryParam(params, "page", `${page}`);
    this.addQueryParam(params, "per_page", "40");

    var body = await this.requestJson(
      `/collections/manga/documents/search?${params.join("&")}`
    );

    if (body.hits) {
      var perPage = body.request_params ? body.request_params.per_page : 40;
      return {
        list: body.hits.map((hit) => this.toManga(hit.document)),
        hasNextPage: body.page * perPage < body.found,
      };
    }

    var items = body.items || [];
    return {
      list: items.map((item) => this.toManga(item)),
      hasNextPage: items.length > 0,
    };
  }

  // The site's Daily/Weekly/Monthly ranking comes from its popular feed, which
  // pages but takes no filters. The page's ids are narrowed through the search
  // index, so the selected genres, tags, status and the rest still apply while
  // the ranking keeps its own order.
  async trendingSearch(query, page, filters, timeframe) {
    var limit = 40;
    var offset = (Math.max(parseInt(page), 1) - 1) * limit;
    var types = this.selectedGroupValues(this.filterByName(filters, "Manga Type"));
    var typeParam = types.length > 0 ? types.join(",") : "Manga,Manwha,Manhua,OEL";
    var includedTags = this.tristateValues(this.filterByName(filters, "Genres")).included.concat(
      this.tristateValues(this.filterByName(filters, "Tags")).included
    );
    var slug =
      `/api/home2/popular?offset=${offset}&limit=${limit}` +
      `&types=${encodeURIComponent(typeParam)}&mediums=Comic` +
      (includedTags.length > 0 ? `&includedTags=${encodeURIComponent(includedTags.join(","))}` : "") +
      this.getAdultParam() +
      `&timeframe=${encodeURIComponent(timeframe)}`;

    var body = await this.requestJson(slug);
    var items = body.items || [];
    var ranked = items.map((item) => ({
      id: item.id,
      name: item.title || item.englishTitle || "",
      link: `${this.getBaseUrl()}/manga/${item.id}`,
      imageUrl: this.toCoverUrl(item),
    }));

    var narrowed =
      (query != null && query.trim() != "") ||
      this.selectedGroupValues(this.filterByName(filters, "Publishing Status")).length > 0 ||
      this.tristateValues(this.filterByName(filters, "Genres")).excluded.length > 0 ||
      this.tristateValues(this.filterByName(filters, "Tags")).excluded.length > 0 ||
      this.selectedValue(this.filterByName(filters, "Release Year"), "") != "" ||
      this.selectedValue(this.filterByName(filters, "Minimum Chapters"), "") != "" ||
      this.selectedValue(this.filterByName(filters, "Official Translation"), "false") == "true";

    if (narrowed && ranked.length > 0) {
      var ids = ranked.map((item) => "`" + item.id + "`").join(",");
      var params = this.buildSearchParams(query, filters, `id:[${ids}]`);
      this.addQueryParam(params, "per_page", "40");
      var found = await this.requestJson(
        `/collections/manga/documents/search?${params.join("&")}`
      );
      var keep = {};
      (found.hits || []).forEach((hit) => {
        keep[hit.document.id] = true;
      });
      ranked = ranked.filter((item) => keep[item.id]);
    }

    return {
      list: ranked.map((item) => ({ name: item.name, link: item.link, imageUrl: item.imageUrl })),
      hasNextPage: items.length >= limit,
    };
  }

  parseNames(value) {
    if (!value || !Array.isArray(value)) return [];
    return value
      .map((item) => (typeof item == "string" ? item : item.name))
      .filter((item) => item != null && item != "");
  }

  parseAuthors(value, type) {
    if (!value || !Array.isArray(value)) return "";
    var names = [];
    value.forEach((item) => {
      if (typeof item == "string") {
        if (type == null) names.push(item);
      } else if (item.name && (item.type == type || (type == null && !item.type))) {
        names.push(item.name);
      }
    });
    return names.join(", ");
  }

  statusCode(status) {
    return (
      {
        ongoing: 0,
        completed: 1,
        hiatus: 2,
        canceled: 3,
      }[(status || "").toLowerCase().trim()] ?? 5
    );
  }

  buildDescription(item) {
    var parts = [];
    if (item.avgRating && item.avgRating > 0) {
      parts.push(`Rating: ${item.avgRating.toFixed(2)}/10`);
    }

    var released = item.released || item.releaseDate;
    if (released && released > 0) {
      parts.push(`Year: ${new Date(released).getFullYear()}`);
    } else if (item.releaseYear || item.year) {
      parts.push(`Year: ${item.releaseYear || item.year}`);
    }

    if (item.views != null) parts.push(`Views: ${item.views}`);
    if (item.synopsis && item.synopsis.trim() != "") {
      parts.push(`Synopsis: ${item.synopsis.trim()}`);
    }

    var otherNames = (item.otherNames || []).filter((name) => name != item.title);
    if (otherNames.length > 0) {
      parts.push(`Alternative Names:\n${otherNames.map((name) => `- ${name}`).join("\n")}`);
    }

    return parts.join("\n\n");
  }

  parseMangaId(url) {
    if (!url) return "";
    url = url.replace(this.getBaseUrl(), "");
    var parts = url.split("/").filter((part) => part != "");
    return parts.length == 0 ? url : parts[parts.length - 1];
  }

  async getDetail(url) {
    var mangaId = this.parseMangaId(url);
    var detailBody = await this.requestJson(
      `/api/manga/page?id=${encodeURIComponent(mangaId)}`
    );
    var item = detailBody.mangaPage || detailBody;
    var chaptersBody = await this.requestJson(
      `/api/manga/allChapters?mangaId=${encodeURIComponent(mangaId)}`
    );

    var scanlators = {};
    (item.scanlators || []).forEach((scanlator) => {
      scanlators[scanlator.id] = scanlator.name;
    });

    var chapters = (chaptersBody.chapters || [])
      .sort((a, b) => {
        if (a.number != b.number) return b.number - a.number;
        var scanlatorA = scanlators[a.scanlationMangaId] || "";
        var scanlatorB = scanlators[b.scanlationMangaId] || "";
        if (scanlatorA != scanlatorB) return scanlatorA.localeCompare(scanlatorB);
        return this.parseDate(b.createdAt) - this.parseDate(a.createdAt);
      })
      .map((chapter) => ({
        name: chapter.title || `Chapter ${chapter.number}`,
        url: `${mangaId}/${chapter.id}`,
        scanlator: scanlators[chapter.scanlationMangaId] || "",
        dateUpload: this.parseDate(chapter.createdAt),
      }));

    var genre = [];
    if (item.type) genre.push(item.type);
    genre = genre.concat(this.parseNames(item.genres || item.tags));

    return {
      name: item.title || item.englishTitle || "",
      link: `${this.getBaseUrl()}/manga/${mangaId}`,
      imageUrl: this.toCoverUrl(item, "large"),
      description: this.buildDescription(item),
      author: this.parseAuthors(item.authors, "Author") || this.parseAuthors(item.authors, null),
      artist: this.parseAuthors(item.authors, "Artist"),
      genre,
      status: this.statusCode(item.status),
      chapters,
    };
  }

  parseDate(value) {
    if (value == null) return "";
    if (typeof value == "number") return value.toString();
    var parsed = parseInt(value);
    if (!isNaN(parsed) && `${parsed}` == `${value}`) return `${parsed}`;
    var date = new Date(value.replace("T ", "T"));
    return isNaN(date.getTime()) ? "" : date.getTime().toString();
  }

  parseChapterUrl(url) {
    url = url.replace(this.getBaseUrl(), "");
    var parts = url.split("/").filter((part) => part != "");
    return {
      mangaId: parts[parts.length - 2],
      chapterId: parts[parts.length - 1],
    };
  }

  async getPageList(url) {
    var ids = this.parseChapterUrl(url);
    var body = await this.requestJson(
      `/api/read/chapter?mangaId=${encodeURIComponent(ids.mangaId)}&chapterId=${encodeURIComponent(ids.chapterId)}`
    );
    var pages = (body.readChapter && body.readChapter.pages) || [];
    var headers = this.getImageHeaders();

    return pages.map((page) => ({
      url: this.toImageUrl(page.image),
      headers,
    }));
  }

  option(name, value) {
    return { type_name: "SelectOption", name, value };
  }

  checkbox(name, value) {
    return { type_name: "CheckBox", name, value };
  }

  tristate(name, value) {
    return {
      type_name: "TriState",
      name,
      value,
      state: 0,
      included: true,
      ignored: true,
      excluded: true,
    };
  }

  getYearOptions() {
    var values = [this.option("Any", "")];
    var currentYear = new Date().getFullYear();
    for (var year = currentYear; year >= 1940; year--) {
      values.push(this.option(`${year}`, `${year}`));
    }
    return values;
  }

  getFilterList() {
    return [
      {
        type_name: "SelectFilter",
        name: "Time frame",
        state: 0,
        values: [
          this.option("All time", ""),
          this.option("Daily", "daily"),
          this.option("Weekly", "weekly"),
          this.option("Monthly", "monthly"),
        ],
      },
      {
        type_name: "SelectFilter",
        name: "Sort By",
        state: 0,
        values: [
          this.option("Popularity", "views:desc"),
          this.option("Trending", "trending:desc"),
          this.option("Date Added", "dateAdded:desc"),
          this.option("Release Date", "released:desc"),
          this.option("Title A-Z", "title:asc"),
          this.option("Title Z-A", "title:desc"),
        ],
      },
      {
        type_name: "GroupFilter",
        name: "Genres",
        state: ATSUMARU_GENRES.map((item) => this.tristate(item[0], item[1])),
      },
      {
        type_name: "GroupFilter",
        name: "Tags",
        state: ATSUMARU_TAGS.map((item) => this.tristate(item[0], item[1])),
      },
      {
        type_name: "GroupFilter",
        name: "Manga Type",
        state: [
          ["Manga", "Manga"],
          ["Manhwa", "Manwha"],
          ["Manhua", "Manhua"],
          ["OEL", "OEL"],
        ].map((item) => this.checkbox(item[0], item[1])),
      },
      {
        type_name: "GroupFilter",
        name: "Publishing Status",
        state: [
          ["Ongoing", "Ongoing"],
          ["Completed", "Completed"],
          ["Hiatus", "Hiatus"],
          ["Canceled", "Canceled"],
        ].map((item) => this.checkbox(item[0], item[1])),
      },
      {
        type_name: "SelectFilter",
        name: "Release Year",
        state: 0,
        values: this.getYearOptions(),
      },
      {
        type_name: "SelectFilter",
        name: "Minimum Chapters",
        state: 0,
        values: [
          this.option("Any", ""),
          this.option("1+", "1"),
          this.option("5+", "5"),
          this.option("10+", "10"),
          this.option("20+", "20"),
          this.option("50+", "50"),
          this.option("100+", "100"),
          this.option("200+", "200"),
          this.option("500+", "500"),
        ],
      },
      {
        type_name: "SelectFilter",
        name: "Adult Content",
        state: 0,
        values: [this.option("Hide", "false"), this.option("Show", "true")],
      },
      {
        type_name: "SelectFilter",
        name: "Official Translation",
        state: 0,
        values: [this.option("Any", "false"), this.option("Only Official", "true")],
      },
    ];
  }

  getSourcePreferences() {
    return [
      {
        key: "atsumaru_show_adult",
        switchPreferenceCompat: {
          title: "Show adult content",
          summary: "Include adult entries in browse and search results",
          value: false,
        },
      },
    ];
  }
}

const ATSUMARU_GENRES = [
  ["Action", "39"],
  ["Adult", "46"],
  ["Adventure", "37"],
  ["Boys Love", "180"],
  ["Comedy", "6"],
  ["Drama", "31"],
  ["Fantasy", "36"],
  ["Girls Love", "4"],
  ["Hentai", "10"],
  ["Historical", "45"],
  ["Horror", "44"],
  ["Martial Arts", "29"],
  ["Mystery", "32"],
  ["Psychological", "18"],
  ["Romance", "9"],
  ["Sci-Fi", "1"],
  ["Slice of Life", "7"],
  ["Smut", "41"],
  ["Supernatural", "22"],
  ["Thriller", "19"],
  ["Tragedy", "5"],
];

const ATSUMARU_TAGS = [
  ["Blackmail", "285"],
  ["Cooking", "669"],
  ["Crimes", "288"],
  ["Crossdressing", "167"],
  ["Murder", "250"],
  ["Prostitution", "366"],
  ["Swordplay", "337"],
  ["Working", "248"],
  ["Josei", "43"],
  ["Seinen", "8"],
  ["Shoujo", "40"],
  ["Shounen", "38"],
  ["Otaku", "264"],
  ["Tsundere", "313"],
  ["Yandere", "315"],
  ["Animal Characteristics", "274"],
  ["Beautiful Female Lead", "72"],
  ["Big Breasts", "123"],
  ["Flat Chest", "320"],
  ["Glasses-Wearing Male Lead", "71"],
  ["Handsome Male Lead", "68"],
  ["Kemonomimi", "279"],
  ["MILF", "339"],
  ["Small Breasts", "124"],
  ["Young Male Lead", "787"],
  ["Adult Cast", "159"],
  ["Bisexual", "382"],
  ["Ensemble Cast", "362"],
  ["Female Lead", "59"],
  ["Male Lead", "58"],
  ["Non-Human Protagonist", "247"],
  ["Primarily Adult Cast", "158"],
  ["Primarily Female Cast", "333"],
  ["Primarily Male Cast", "335"],
  ["Primarily Teen Cast", "334"],
  ["Strong Female Lead", "69"],
  ["Strong Male Lead", "67"],
  ["Adapted to Anime", "166"],
  ["Based on a Light Novel", "76"],
  ["Based on a Novel", "75"],
  ["Based on a Video Game", "77"],
  ["Based on a Web Novel", "74"],
  ["College", "257"],
  ["Company", "1205"],
  ["Countryside", "415"],
  ["Europe", "405"],
  ["Foreign", "336"],
  ["High School", "162"],
  ["Hospital", "760"],
  ["Japan", "225"],
  ["School", "107"],
  ["School Clubs", "356"],
  ["Amnesia", "283"],
  ["Appearance Different from Personality", "651"],
  ["Caught in the Act", "874"],
  ["Dead Family Member", "831"],
  ["Family Drama", "848"],
  ["Flashbacks", "449"],
  ["Gender Bender", "12"],
  ["Love Triangle", "125"],
  ["Male Lead Falls in Love First", "653"],
  ["Misunderstandings", "647"],
  ["Past Plays a Big Role", "648"],
  ["Reincarnation", "126"],
  ["Secret Identity", "260"],
  ["Time Manipulation", "311"],
  ["Time Skip", "172"],
  ["Time Travel", "249"],
  ["Tragic Past", "898"],
  ["Weak to Strong", "1064"],
  ["Delinquents", "239"],
  ["Detectives", "240"],
  ["Idols", "281"],
  ["Maids", "116"],
  ["Office Lady", "312"],
  ["Office Worker", "429"],
  ["School Girl", "788"],
  ["Teachers", "175"],
  ["Age Gap", "106"],
  ["Childhood Friends", "97"],
  ["Coworkers", "286"],
  ["Female Harem", "163"],
  ["Friends to Lovers", "243"],
  ["Friendship", "242"],
  ["Harem", "20"],
  ["Heterosexual", "108"],
  ["Incest", "174"],
  ["Infidelity", "231"],
  ["Interspecies Relationship", "308"],
  ["Love-Hate Relationship", "889"],
  ["Master-Servant Relationship", "406"],
  ["Older Female Younger Male", "114"],
  ["Older Male Younger Female", "649"],
  ["Older Uke Younger Seme", "880"],
  ["Siblings", "254"],
  ["Student-Student Relationship", "573"],
  ["Student-Teacher Relationship", "177"],
  ["Twins", "253"],
  ["Chinese Ambience", "588"],
  ["European Ambience", "450"],
  ["Fantasy World", "642"],
  ["Feudal Japan", "606"],
  ["Game Elements", "399"],
  ["Game World", "641"],
  ["Isekai", "94"],
  ["Isekaied Into a Novel", "258"],
  ["Mecha", "11"],
  ["Mythology", "259"],
  ["Urban", "338"],
  ["Urban Fantasy", "261"],
  ["Anal Intercourse", "100"],
  ["Bondage", "280"],
  ["Boobjob", "381"],
  ["Borderline H", "448"],
  ["Cunnilingus", "171"],
  ["Defloration", "306"],
  ["Dubious Consent", "985"],
  ["Ecchi", "21"],
  ["Erotica", "14"],
  ["Exhibitionism", "287"],
  ["Group Intercourse", "373"],
  ["Handjob", "303"],
  ["Lolicon", "28"],
  ["Masturbation", "161"],
  ["Mature", "15"],
  ["Nakadashi", "169"],
  ["Netorare", "232"],
  ["Nudity", "109"],
  ["Oral Intercourse", "99"],
  ["Outdoor Intercourse", "307"],
  ["Public Intercourse", "103"],
  ["Rape", "95"],
  ["Sex Addict", "650"],
  ["Sex Toys", "289"],
  ["Shotacon", "35"],
  ["Teens Love", "374"],
  ["Threesome", "173"],
  ["Virginity", "369"],
  ["Animals", "278"],
  ["Cats", "284"],
  ["Demons", "160"],
  ["Ghosts", "229"],
  ["Gods", "176"],
  ["Monsters", "395"],
  ["Non-human", "547"],
  ["Vampires", "252"],
  ["21st century", "132"],
  ["Betrayal", "403"],
  ["Bullying", "235"],
  ["Cohabitation", "228"],
  ["Coming of Age", "117"],
  ["Danmei", "305"],
  ["Depression", "1090"],
  ["Family Life", "282"],
  ["Female Empowerment", "1816"],
  ["Forbidden Love", "699"],
  ["Gore", "262"],
  ["Gourmet", "2"],
  ["Harlequin", "304"],
  ["Jealousy", "881"],
  ["LGBTQ+", "326"],
  ["Love Confession", "882"],
  ["Marriage", "360"],
  ["Mature Romance", "241"],
  ["Medical", "350"],
  ["Military", "230"],
  ["Music", "27"],
  ["Nobility", "127"],
  ["Obsessive Love", "893"],
  ["Orphans", "237"],
  ["Religion", "498"],
  ["Reunion", "984"],
  ["Revenge", "227"],
  ["Royalty", "128"],
  ["School Life", "42"],
  ["Shoujo Ai", "47"],
  ["Shounen Ai", "23"],
  ["Special Ability", "883"],
  ["Sports", "30"],
  ["Suicide", "309"],
  ["Super Powers", "236"],
  ["Unrequited Love", "226"],
  ["Violence", "830"],
  ["War", "238"],
  ["Yaoi", "16"],
  ["Yuri", "33"],
  ["4-Koma", "105"],
  ["Anthology", "113"],
  ["Chinese Novels", "1112"],
  ["Collection of Stories", "111"],
  ["Doujinshi", "24"],
  ["Episodic", "115"],
  ["Full color", "57"],
  ["Korean Novels", "1111"],
  ["Light Novel", "466"],
  ["Longstrip", "93"],
  ["One Shot", "110"],
  ["Web Comic", "428"],
  ["Web Novel", "427"],
  ["Magic", "121"],
];
