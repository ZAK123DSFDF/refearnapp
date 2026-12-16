!(function () {
  "use strict"
  var i,
    e = "user-agent",
    o = "",
    t = "function",
    r = "object",
    a = "string",
    n = "undefined",
    s = "browser",
    w = "cpu",
    d = "device",
    c = "engine",
    l = "os",
    b = "result",
    u = "name",
    p = "type",
    h = "vendor",
    m = "version",
    f = "architecture",
    g = "major",
    v = "model",
    k = "console",
    y = "mobile",
    x = "tablet",
    C = "smarttv",
    S = "wearable",
    _ = "xr",
    T = "embedded",
    O = "inapp",
    q = "brands",
    z = "formFactors",
    V = "fullVersionList",
    A = "platform",
    I = "platformVersion",
    M = "bitness",
    H = "sec-ch-ua",
    E = H + "-full-version-list",
    U = H + "-arch",
    R = H + "-" + M,
    j = H + "-form-factors",
    L = H + "-" + y,
    P = H + "-" + v,
    $ = H + "-" + A,
    B = $ + "-version",
    D = [q, V, y, v, A, I, f, z, M],
    N = "Amazon",
    F = "Apple",
    W = "ASUS",
    G = "BlackBerry",
    X = "Google",
    K = "Huawei",
    Y = "Lenovo",
    J = "Honor",
    Z = "LG",
    Q = "Microsoft",
    ii = "Motorola",
    ei = "Nvidia",
    oi = "OnePlus",
    ti = "OPPO",
    ri = "Samsung",
    ai = "Sharp",
    ni = "Sony",
    si = "Xiaomi",
    wi = "Zebra",
    di = "Chrome",
    ci = "Chromium",
    li = "Chromecast",
    bi = "Edge",
    ui = "Firefox",
    pi = "Opera",
    hi = "Facebook",
    mi = "Sogou",
    fi = "Mobile ",
    gi = " Browser",
    vi = "Windows",
    ki = typeof window !== n && window.navigator ? window.navigator : void 0,
    yi = ki && ki.userAgentData ? ki.userAgentData : void 0,
    xi = function (i) {
      for (var e = {}, o = 0; o < i.length; o++) e[i[o].toUpperCase()] = i[o]
      return e
    },
    Ci = function (i, e) {
      if (typeof i === r && i.length > 0) {
        for (var o in i) if (Oi(e) == Oi(i[o])) return !0
        return !1
      }
      return !!_i(i) && Oi(e) == Oi(i)
    },
    Si = function (i, e) {
      for (var o in i)
        return /^(browser|cpu|device|engine|os)$/.test(o) || (!!e && Si(i[o]))
    },
    _i = function (i) {
      return typeof i === a
    },
    Ti = function (i) {
      if (i) {
        for (
          var e = [], o = Vi(/\\?\"/g, i).split(","), t = 0;
          t < o.length;
          t++
        )
          if (o[t].indexOf(";") > -1) {
            var r = Ii(o[t]).split(";v=")
            e[t] = { brand: r[0], version: r[1] }
          } else e[t] = Ii(o[t])
        return e
      }
    },
    Oi = function (i) {
      return _i(i) ? i.toLowerCase() : i
    },
    qi = function (i) {
      return _i(i) ? Vi(/[^\d\.]/g, i).split(".")[0] : void 0
    },
    zi = function (i) {
      for (var e in i)
        if (i.hasOwnProperty(e)) {
          var o = i[e]
          typeof o == r && 2 == o.length
            ? (this[o[0]] = o[1])
            : (this[o] = void 0)
        }
      return this
    },
    Vi = function (i, e) {
      return _i(e) ? e.replace(i, o) : e
    },
    Ai = function (i) {
      return Vi(/\\?\"/g, i)
    },
    Ii = function (i, e) {
      return (
        (i = Vi(/^\s\s*/, String(i))),
        typeof e === n ? i : i.substring(0, e)
      )
    },
    Mi = function (i, e) {
      if (i && e)
        for (var o, a, n, s, w, d, c = 0; c < e.length && !w;) {
          var l = e[c],
            b = e[c + 1]
          for (o = a = 0; o < l.length && !w && l[o];)
            if ((w = l[o++].exec(i)))
              for (n = 0; n < b.length; n++)
                ((d = w[++a]),
                  typeof (s = b[n]) === r && s.length > 0
                    ? 2 === s.length
                      ? typeof s[1] == t
                        ? (this[s[0]] = s[1].call(this, d))
                        : (this[s[0]] = s[1])
                      : s.length >= 3 &&
                        (typeof s[1] !== t || (s[1].exec && s[1].test)
                          ? 3 == s.length
                            ? (this[s[0]] = d ? d.replace(s[1], s[2]) : void 0)
                            : 4 == s.length
                              ? (this[s[0]] = d
                                  ? s[3].call(this, d.replace(s[1], s[2]))
                                  : void 0)
                              : s.length > 4 &&
                                (this[s[0]] = d
                                  ? s[3].apply(
                                      this,
                                      [d.replace(s[1], s[2])].concat(s.slice(4))
                                    )
                                  : void 0)
                          : s.length > 3
                            ? (this[s[0]] = d
                                ? s[1].apply(this, s.slice(2))
                                : void 0)
                            : (this[s[0]] = d
                                ? s[1].call(this, d, s[2])
                                : void 0))
                    : (this[s] = d || void 0))
          c += 2
        }
    },
    Hi = function (i, e) {
      for (var o in e)
        if (typeof e[o] === r && e[o].length > 0) {
          for (var t = 0; t < e[o].length; t++)
            if (Ci(e[o][t], i)) return "?" === o ? void 0 : o
        } else if (Ci(e[o], i)) return "?" === o ? void 0 : o
      return e.hasOwnProperty("*") ? e["*"] : i
    },
    Ei = {
      ME: "4.90",
      "NT 3.51": "3.51",
      "NT 4.0": "4.0",
      2e3: ["5.0", "5.01"],
      XP: ["5.1", "5.2"],
      Vista: "6.0",
      7: "6.1",
      8: "6.2",
      8.1: "6.3",
      10: ["6.4", "10.0"],
      NT: "",
    },
    Ui = {
      embedded: "Automotive",
      mobile: "Mobile",
      tablet: ["Tablet", "EInk"],
      smarttv: "TV",
      wearable: "Watch",
      xr: ["VR", "XR"],
      "?": ["Desktop", "Unknown"],
      "*": void 0,
    },
    Ri = {
      Chrome: "Google Chrome",
      Edge: "Microsoft Edge",
      "Edge WebView2": "Microsoft Edge WebView2",
      "Chrome WebView": "Android WebView",
      "Chrome Headless": "HeadlessChrome",
      "Huawei Browser": "HuaweiBrowser",
      "MIUI Browser": "Miui Browser",
      "Opera Mobi": "OperaMobile",
      Yandex: "YaBrowser",
    },
    ji = {
      browser: [
        [/\b(?:crmo|crios)\/([\w\.]+)/i],
        [m, [u, fi + "Chrome"]],
        [/webview.+edge\/([\w\.]+)/i],
        [m, [u, bi + " WebView"]],
        [/edg(?:e|ios|a)?\/([\w\.]+)/i],
        [m, [u, "Edge"]],
        [
          /(opera mini)\/([-\w\.]+)/i,
          /(opera [mobiletab]{3,6})\b.+version\/([-\w\.]+)/i,
          /(opera)(?:.+version\/|[\/ ]+)([\w\.]+)/i,
        ],
        [u, m],
        [/opios[\/ ]+([\w\.]+)/i],
        [m, [u, pi + " Mini"]],
        [/\bop(?:rg)?x\/([\w\.]+)/i],
        [m, [u, pi + " GX"]],
        [/\bopr\/([\w\.]+)/i],
        [m, [u, pi]],
        [/\bb[ai]*d(?:uhd|[ub]*[aekoprswx]{5,6})[\/ ]?([\w\.]+)/i],
        [m, [u, "Baidu"]],
        [/\b(?:mxbrowser|mxios|myie2)\/?([-\w\.]*)\b/i],
        [m, [u, "Maxthon"]],
        [
          /(kindle)\/([\w\.]+)/i,
          /(lunascape|maxthon|netfront|jasmine|blazer|sleipnir)[\/ ]?([\w\.]*)/i,
          /(avant|iemobile|slim(?:browser|boat|jet))[\/ ]?([\d\.]*)/i,
          /(?:ms|\()(ie) ([\w\.]+)/i,
          /(atlas|flock|rockmelt|midori|epiphany|silk|skyfire|bolt|iron|vivaldi|iridium|phantomjs|bowser|qupzilla|falkon|rekonq|puffin|whale(?!.+naver)|qqbrowserlite|duckduckgo|klar|helio|(?=comodo_)?dragon|otter|dooble|(?:hi|lg |ovi|qute)browser|palemoon)\/v?([-\w\.]+)/i,
          /(brave)(?: chrome)?\/([\d\.]+)/i,
          /(aloha|heytap|ovi|115|surf|qwant)browser\/([\d\.]+)/i,
          /(qwant)(?:ios|mobile)\/([\d\.]+)/i,
          /(ecosia|weibo)(?:__| \w+@)([\d\.]+)/i,
        ],
        [u, m],
        [/quark(?:pc)?\/([-\w\.]+)/i],
        [m, [u, "Quark"]],
        [/\bddg\/([\w\.]+)/i],
        [m, [u, "DuckDuckGo"]],
        [/(?:\buc? ?browser|(?:juc.+)ucweb)[\/ ]?([\w\.]+)/i],
        [m, [u, "UCBrowser"]],
        [
          /microm.+\bqbcore\/([\w\.]+)/i,
          /\bqbcore\/([\w\.]+).+microm/i,
          /micromessenger\/([\w\.]+)/i,
        ],
        [m, [u, "WeChat"]],
        [/konqueror\/([\w\.]+)/i],
        [m, [u, "Konqueror"]],
        [/trident.+rv[: ]([\w\.]{1,9})\b.+like gecko/i],
        [m, [u, "IE"]],
        [/ya(?:search)?browser\/([\w\.]+)/i],
        [m, [u, "Yandex"]],
        [/slbrowser\/([\w\.]+)/i],
        [m, [u, "Smart " + Y + gi]],
        [/(av(?:ast|g|ira))\/([\w\.]+)/i],
        [[u, /(.+)/, "$1 Secure" + gi], m],
        [/norton\/([\w\.]+)/i],
        [m, [u, "Norton Private" + gi]],
        [/\bfocus\/([\w\.]+)/i],
        [m, [u, ui + " Focus"]],
        [/ mms\/([\w\.]+)$/i],
        [m, [u, pi + " Neon"]],
        [/ opt\/([\w\.]+)$/i],
        [m, [u, pi + " Touch"]],
        [/coc_coc\w+\/([\w\.]+)/i],
        [m, [u, "Coc Coc"]],
        [/dolfin\/([\w\.]+)/i],
        [m, [u, "Dolphin"]],
        [/coast\/([\w\.]+)/i],
        [m, [u, pi + " Coast"]],
        [/miuibrowser\/([\w\.]+)/i],
        [m, [u, "MIUI" + gi]],
        [/fxios\/([\w\.-]+)/i],
        [m, [u, fi + ui]],
        [/\bqihoobrowser\/?([\w\.]*)/i],
        [m, [u, "360"]],
        [/\b(qq)\/([\w\.]+)/i],
        [[u, /(.+)/, "$1Browser"], m],
        [/(oculus|sailfish|huawei|vivo|pico)browser\/([\w\.]+)/i],
        [[u, /(.+)/, "$1" + gi], m],
        [/samsungbrowser\/([\w\.]+)/i],
        [m, [u, ri + " Internet"]],
        [/metasr[\/ ]?([\d\.]+)/i],
        [m, [u, mi + " Explorer"]],
        [/(sogou)mo\w+\/([\d\.]+)/i],
        [[u, mi + " Mobile"], m],
        [
          /(electron)\/([\w\.]+) safari/i,
          /(tesla)(?: qtcarbrowser|\/(20\d\d\.[-\w\.]+))/i,
          /m?(qqbrowser|2345(?=browser|chrome|explorer))\w*[\/ ]?v?([\w\.]+)/i,
        ],
        [u, m],
        [/(lbbrowser|luakit|rekonq|steam(?= (clie|tenf|gameo)))/i],
        [u],
        [/ome\/([\w\.]+).+(iron(?= saf)|360(?=[es]e$))/i],
        [m, u],
        [/((?:fban\/fbios|fb_iab\/fb4a)(?!.+fbav)|;fbav\/([\w\.]+);)/i],
        [[u, hi], m, [p, O]],
        [
          /(kakao(?:talk|story))[\/ ]([\w\.]+)/i,
          /(naver)\(.*?(\d+\.[\w\.]+).*\)/i,
          /(daum)apps[\/ ]([\w\.]+)/i,
          /safari (line)\/([\w\.]+)/i,
          /\b(line)\/([\w\.]+)\/iab/i,
          /(alipay)client\/([\w\.]+)/i,
          /(twitter)(?:and| f.+e\/([\w\.]+))/i,
          /(bing)(?:web|sapphire)\/([\w\.]+)/i,
          /(instagram|snapchat|klarna)[\/ ]([-\w\.]+)/i,
        ],
        [u, m, [p, O]],
        [/\bgsa\/([\w\.]+) .*safari\//i],
        [m, [u, "GSA"], [p, O]],
        [/(?:musical_ly|trill)(?:.+app_?version\/|_)([\w\.]+)/i],
        [m, [u, "TikTok"], [p, O]],
        [/\[(linkedin)app\]/i],
        [u, [p, O]],
        [/(zalo(?:app)?)[\/\sa-z]*([\w\.-]+)/i],
        [[u, /(.+)/, "Zalo"], m, [p, O]],
        [/(chromium)[\/ ]([-\w\.]+)/i],
        [u, m],
        [/ome-(lighthouse)$/i],
        [u, [p, "fetcher"]],
        [/headlesschrome(?:\/([\w\.]+)| )/i],
        [m, [u, di + " Headless"]],
        [/wv\).+chrome\/([\w\.]+).+edgw\//i],
        [m, [u, bi + " WebView2"]],
        [/ wv\).+(chrome)\/([\w\.]+)/i],
        [[u, di + " WebView"], m],
        [/droid.+ version\/([\w\.]+)\b.+(?:mobile safari|safari)/i],
        [m, [u, "Android" + gi]],
        [/chrome\/([\w\.]+) mobile/i],
        [m, [u, fi + "Chrome"]],
        [/(chrome|omniweb|arora|[tizenoka]{5} ?browser)\/v?([\w\.]+)/i],
        [u, m],
        [/version\/([\w\.\,]+) .*mobile(?:\/\w+ | ?)safari/i],
        [m, [u, fi + "Safari"]],
        [/iphone .*mobile(?:\/\w+ | ?)safari/i],
        [[u, fi + "Safari"]],
        [/version\/([\w\.\,]+) .*(safari)/i],
        [m, u],
        [/webkit.+?(mobile ?safari|safari)(\/[\w\.]+)/i],
        [u, [m, "1"]],
        [/(webkit|khtml)\/([\w\.]+)/i],
        [u, m],
        [/(?:mobile|tablet);.*(firefox)\/([\w\.-]+)/i],
        [[u, fi + ui], m],
        [/(navigator|netscape\d?)\/([-\w\.]+)/i],
        [[u, "Netscape"], m],
        [/(wolvic|librewolf)\/([\w\.]+)/i],
        [u, m],
        [/mobile vr; rv:([\w\.]+)\).+firefox/i],
        [m, [u, ui + " Reality"]],
        [
          /ekiohf.+(flow)\/([\w\.]+)/i,
          /(swiftfox)/i,
          /(icedragon|iceweasel|camino|chimera|fennec|maemo browser|minimo|conkeror)[\/ ]?([\w\.\+]+)/i,
          /(seamonkey|k-meleon|icecat|iceape|firebird|phoenix|basilisk|waterfox)\/([-\w\.]+)$/i,
          /(firefox)\/([\w\.]+)/i,
          /(mozilla)\/([\w\.]+(?= .+rv\:.+gecko\/\d+)|[0-4][\w\.]+(?!.+compatible))/i,
          /(amaya|dillo|doris|icab|ladybird|lynx|mosaic|netsurf|obigo|polaris|w3m|(?:go|ice|up)[\. ]?browser)[-\/ ]?v?([\w\.]+)/i,
          /\b(links) \(([\w\.]+)/i,
        ],
        [u, [m, /_/g, "."]],
        [/(cobalt)\/([\w\.]+)/i],
        [u, [m, /[^\d\.]+./, o]],
      ],
      cpu: [
        [/\b((amd|x|x86[-_]?|wow|win)64)\b/i],
        [[f, "amd64"]],
        [/(ia32(?=;))/i, /\b((i[346]|x)86)(pc)?\b/i],
        [[f, "ia32"]],
        [/\b(aarch64|arm(v?[89]e?l?|_?64))\b/i],
        [[f, "arm64"]],
        [/\b(arm(v[67])?ht?n?[fl]p?)\b/i],
        [[f, "armhf"]],
        [/( (ce|mobile); ppc;|\/[\w\.]+arm\b)/i],
        [[f, "arm"]],
        [/ sun4\w[;\)]/i],
        [[f, "sparc"]],
        [
          /\b(avr32|ia64(?=;)|68k(?=\))|\barm(?=v([1-7]|[5-7]1)l?|;|eabi)|(irix|mips|sparc)(64)?\b|pa-risc)/i,
          /((ppc|powerpc)(64)?)( mac|;|\))/i,
          /(?:osf1|[freopnt]{3,4}bsd) (alpha)/i,
        ],
        [[f, /ower/, o, Oi]],
        [/mc680.0/i],
        [[f, "68k"]],
        [/winnt.+\[axp/i],
        [[f, "alpha"]],
      ],
      device: [
        [
          /\b(sch-i[89]0\d|shw-m380s|sm-[ptx]\w{2,4}|gt-[pn]\d{2,4}|sgh-t8[56]9|nexus 10)/i,
        ],
        [v, [h, ri], [p, x]],
        [
          /\b((?:s[cgp]h|gt|sm)-(?![lr])\w+|sc[g-]?[\d]+a?|galaxy nexus)/i,
          /samsung[- ]((?!sm-[lr]|browser)[-\w]+)/i,
          /sec-(sgh\w+)/i,
        ],
        [v, [h, ri], [p, y]],
        [/(?:\/|\()(ip(?:hone|od)[\w, ]*)[\/\);]/i],
        [v, [h, F], [p, y]],
        [
          /\b(?:ios|apple\w+)\/.+[\(\/](ipad)/i,
          /\b(ipad)[\d,]*[;\] ].+(mac |i(pad)?)os/i,
        ],
        [v, [h, F], [p, x]],
        [/(macintosh);/i],
        [v, [h, F]],
        [/\b(sh-?[altvz]?\d\d[a-ekm]?)/i],
        [v, [h, ai], [p, y]],
        [
          /\b((?:brt|eln|hey2?|gdi|jdn)-a?[lnw]09|(?:ag[rm]3?|jdn2|kob2)-a?[lw]0[09]hn)(?: bui|\)|;)/i,
        ],
        [v, [h, J], [p, x]],
        [/honor([-\w ]+)[;\)]/i],
        [v, [h, J], [p, y]],
        [
          /\b((?:ag[rs][2356]?k?|bah[234]?|bg[2o]|bt[kv]|cmr|cpn|db[ry]2?|jdn2|got|kob2?k?|mon|pce|scm|sht?|[tw]gr|vrd)-[ad]?[lw][0125][09]b?|605hw|bg2-u03|(?:gem|fdr|m2|ple|t1)-[7a]0[1-4][lu]|t1-a2[13][lw]|mediapad[\w\. ]*(?= bui|\)))\b(?!.+d\/s)/i,
        ],
        [v, [h, K], [p, x]],
        [
          /(?:huawei) ?([-\w ]+)[;\)]/i,
          /\b(nexus 6p|\w{2,4}e?-[atu]?[ln][\dx][\dc][adnt]?)\b(?!.+d\/s)/i,
        ],
        [v, [h, K], [p, y]],
        [
          /oid[^\)]+; (2[\dbc]{4}(182|283|rp\w{2})[cgl]|m2105k81a?c)(?: bui|\))/i,
          /\b(?:xiao)?((?:red)?mi[-_ ]?pad[\w- ]*)(?: bui|\))/i,
        ],
        [
          [v, /_/g, " "],
          [h, si],
          [p, x],
        ],
        [
          /\b; (\w+) build\/hm\1/i,
          /\b(hm[-_ ]?note?[_ ]?(?:\d\w)?) bui/i,
          /oid[^\)]+; (redmi[\-_ ]?(?:note|k)?[\w_ ]+|m?[12]\d[01]\d\w{3,6}|poco[\w ]+|(shark )?\w{3}-[ah]0|qin ?[1-3](s\+|ultra| pro)?)( bui|; wv|\))/i,
          /\b(mi[-_ ]?(?:a\d|one|one[_ ]plus|note|max|cc)?[_ ]?(?:\d{0,2}\w?)[_ ]?(?:plus|se|lite|pro)?( 5g|lte)?)(?: bui|\))/i,
          / ([\w ]+) miui\/v?\d/i,
        ],
        [
          [v, /_/g, " "],
          [h, si],
          [p, y],
        ],
        [
          /droid.+; (cph2[3-6]\d[13579]|((gm|hd)19|(ac|be|in|kb)20|(d[en]|eb|le|mt)21|ne22)[0-2]\d|p[g-l]\w[1m]10)\b/i,
          /(?:one)?(?:plus)? (a\d0\d\d)(?: b|\))/i,
        ],
        [v, [h, oi], [p, y]],
        [
          /; (\w+) bui.+ oppo/i,
          /\b(cph[12]\d{3}|p(?:af|c[al]|d\w|e[ar])[mt]\d0|x9007|a101op)\b/i,
        ],
        [v, [h, ti], [p, y]],
        [/\b(opd2(\d{3}a?))(?: bui|\))/i],
        [
          v,
          [
            h,
            Hi,
            { OnePlus: ["203", "304", "403", "404", "413", "415"], "*": ti },
          ],
          [p, x],
        ],
        [/(vivo (5r?|6|8l?|go|one|s|x[il]?[2-4]?)[\w\+ ]*)(?: bui|\))/i],
        [v, [h, "BLU"], [p, y]],
        [/; vivo (\w+)(?: bui|\))/i, /\b(v[12]\d{3}\w?[at])(?: bui|;)/i],
        [v, [h, "Vivo"], [p, y]],
        [/\b(rmx[1-3]\d{3})(?: bui|;|\))/i],
        [v, [h, "Realme"], [p, y]],
        [
          /(ideatab[-\w ]+|602lv|d-42a|a101lv|a2109a|a3500-hv|s[56]000|pb-6505[my]|tb-?x?\d{3,4}(?:f[cu]|xu|[av])|yt\d?-[jx]?\d+[lfmx])( bui|;|\)|\/)/i,
          /lenovo ?(b[68]0[08]0-?[hf]?|tab(?:[\w- ]+?)|tb[\w-]{6,7})( bui|;|\)|\/)/i,
        ],
        [v, [h, Y], [p, x]],
        [/lenovo[-_ ]?([-\w ]+?)(?: bui|\)|\/)/i],
        [v, [h, Y], [p, y]],
        [
          /\b(milestone|droid(?:[2-4x]| (?:bionic|x2|pro|razr))?:?( 4g)?)\b[\w ]+build\//i,
          /\bmot(?:orola)?[- ]([\w\s]+)(\)| bui)/i,
          /((?:moto(?! 360)[-\w\(\) ]+|xt\d{3,4}[cgkosw\+]?[-\d]*|nexus 6)(?= bui|\)))/i,
        ],
        [v, [h, ii], [p, y]],
        [/\b(mz60\d|xoom[2 ]{0,2}) build\//i],
        [v, [h, ii], [p, x]],
        [/\b(?:lg)?([vl]k\-?\d{3}) bui| 3\.[-\w; ]{10}lg?-([06cv9]{3,4})/i],
        [v, [h, Z], [p, x]],
        [
          /(lm(?:-?f100[nv]?|-[\w\.]+)(?= bui|\))|nexus [45])/i,
          /\blg[-e;\/ ]+(?!.*(?:browser|netcast|android tv|watch|webos))(\w+)/i,
          /\blg-?([\d\w]+) bui/i,
        ],
        [v, [h, Z], [p, y]],
        [/(nokia) (t[12][01])/i],
        [h, v, [p, x]],
        [
          /(?:maemo|nokia).*(n900|lumia \d+|rm-\d+)/i,
          /nokia[-_ ]?(([-\w\. ]*?))( bui|\)|;|\/)/i,
        ],
        [
          [v, /_/g, " "],
          [p, y],
          [h, "Nokia"],
        ],
        [/(pixel (c|tablet))\b/i],
        [v, [h, X], [p, x]],
        [
          /droid.+;(?: google)? (g(01[13]a|020[aem]|025[jn]|1b60|1f8f|2ybb|4s1m|576d|5nz6|8hhn|8vou|a02099|c15s|d1yq|e2ae|ec77|gh2x|kv4x|p4bc|pj41|r83y|tt9q|ur25|wvk6)|pixel[\d ]*a?( pro)?( xl)?( fold)?( \(5g\))?)( bui|\))/i,
        ],
        [v, [h, X], [p, y]],
        [/(google) (pixelbook( go)?)/i],
        [h, v],
        [
          /droid.+; (a?\d[0-2]{2}so|[c-g]\d{4}|so[-gl]\w+|xq-\w\w\d\d)(?= bui|\).+chrome\/(?![1-6]{0,1}\d\.))/i,
        ],
        [v, [h, ni], [p, y]],
        [/sony tablet [ps]/i, /\b(?:sony)?sgp\w+(?: bui|\))/i],
        [
          [v, "Xperia Tablet"],
          [h, ni],
          [p, x],
        ],
        [
          /(alexa)webm/i,
          /(kf[a-z]{2}wi|aeo(?!bc)\w\w)( bui|\))/i,
          /(kf[a-z]+)( bui|\)).+silk\//i,
        ],
        [v, [h, N], [p, x]],
        [/((?:sd|kf)[0349hijorstuw]+)( bui|\)).+silk\//i],
        [
          [v, /(.+)/g, "Fire Phone $1"],
          [h, N],
          [p, y],
        ],
        [/(playbook);[-\w\),; ]+(rim)/i],
        [v, h, [p, x]],
        [/\b((?:bb[a-f]|st[hv])100-\d)/i, /(?:blackberry|\(bb10;) (\w+)/i],
        [v, [h, G], [p, y]],
        [
          /(?:\b|asus_)(transfo[prime ]{4,10} \w+|eeepc|slider \w+|nexus 7|padfone|p00[cj])/i,
        ],
        [v, [h, W], [p, x]],
        [/ (z[bes]6[027][012][km][ls]|zenfone \d\w?)\b/i],
        [v, [h, W], [p, y]],
        [/(nexus 9)/i],
        [v, [h, "HTC"], [p, x]],
        [
          /(htc)[-;_ ]{1,2}([\w ]+(?=\)| bui)|\w+)/i,
          /(zte)[- ]([\w ]+?)(?: bui|\/|\))/i,
          /(alcatel|geeksphone|nexian|panasonic(?!(?:;|\.))|sony(?!-bra))[-_ ]?([-\w]*)/i,
        ],
        [h, [v, /_/g, " "], [p, y]],
        [
          /tcl (xess p17aa)/i,
          /droid [\w\.]+; ((?:8[14]9[16]|9(?:0(?:48|60|8[01])|1(?:3[27]|66)|2(?:6[69]|9[56])|466))[gqswx])(_\w(\w|\w\w))?(\)| bui)/i,
        ],
        [v, [h, "TCL"], [p, x]],
        [
          /droid [\w\.]+; (418(?:7d|8v)|5087z|5102l|61(?:02[dh]|25[adfh]|27[ai]|56[dh]|59k|65[ah])|a509dl|t(?:43(?:0w|1[adepqu])|50(?:6d|7[adju])|6(?:09dl|10k|12b|71[efho]|76[hjk])|7(?:66[ahju]|67[hw]|7[045][bh]|71[hk]|73o|76[ho]|79w|81[hks]?|82h|90[bhsy]|99b)|810[hs]))(_\w(\w|\w\w))?(\)| bui)/i,
        ],
        [v, [h, "TCL"], [p, y]],
        [/(itel) ((\w+))/i],
        [[h, Oi], v, [p, Hi, { tablet: ["p10001l", "w7001"], "*": "mobile" }]],
        [/droid.+; ([ab][1-7]-?[0178a]\d\d?)/i],
        [v, [h, "Acer"], [p, x]],
        [/droid.+; (m[1-5] note) bui/i, /\bmz-([-\w]{2,})/i],
        [v, [h, "Meizu"], [p, y]],
        [/; ((?:power )?armor(?:[\w ]{0,8}))(?: bui|\))/i],
        [v, [h, "Ulefone"], [p, y]],
        [/; (energy ?\w+)(?: bui|\))/i, /; energizer ([\w ]+)(?: bui|\))/i],
        [v, [h, "Energizer"], [p, y]],
        [/; cat (b35);/i, /; (b15q?|s22 flip|s48c|s62 pro)(?: bui|\))/i],
        [v, [h, "Cat"], [p, y]],
        [/((?:new )?andromax[\w- ]+)(?: bui|\))/i],
        [v, [h, "Smartfren"], [p, y]],
        [/droid.+; (a(in)?(0(15|59|6[35])|142)p?)/i],
        [v, [h, "Nothing"], [p, y]],
        [
          /; (x67 5g|tikeasy \w+|ac[1789]\d\w+)( b|\))/i,
          /archos ?(5|gamepad2?|([\w ]*[t1789]|hello) ?\d+[\w ]*)( b|\))/i,
        ],
        [v, [h, "Archos"], [p, x]],
        [/archos ([\w ]+)( b|\))/i, /; (ac[3-6]\d\w{2,8})( b|\))/i],
        [v, [h, "Archos"], [p, y]],
        [/; (n159v)/i],
        [v, [h, "HMD"], [p, y]],
        [
          /(imo) (tab \w+)/i,
          /(infinix|tecno) (x1101b?|p904|dp(7c|8d|10a)( pro)?|p70[1-3]a?|p904|t1101)/i,
        ],
        [h, v, [p, x]],
        [
          /(blackberry|benq|palm(?=\-)|sonyericsson|acer|asus(?! zenw)|dell|jolla|meizu|motorola|polytron|tecno|micromax|advan)[-_ ]?([-\w]*)/i,
          /; (blu|hmd|imo|infinix|lava|oneplus|tcl|wiko)[_ ]([\w\+ ]+?)(?: bui|\)|; r)/i,
          /(hp) ([\w ]+\w)/i,
          /(microsoft); (lumia[\w ]+)/i,
          /(oppo) ?([\w ]+) bui/i,
          /(hisense) ([ehv][\w ]+)\)/i,
          /droid[^;]+; (philips)[_ ]([sv-x][\d]{3,4}[xz]?)/i,
        ],
        [h, v, [p, y]],
        [
          /(kobo)\s(ereader|touch)/i,
          /(hp).+(touchpad(?!.+tablet)|tablet)/i,
          /(kindle)\/([\w\.]+)/i,
        ],
        [h, v, [p, x]],
        [/(surface duo)/i],
        [v, [h, Q], [p, x]],
        [/droid [\d\.]+; (fp\du?)(?: b|\))/i],
        [v, [h, "Fairphone"], [p, y]],
        [/((?:tegranote|shield t(?!.+d tv))[\w- ]*?)(?: b|\))/i],
        [v, [h, ei], [p, x]],
        [/(sprint) (\w+)/i],
        [h, v, [p, y]],
        [/(kin\.[onetw]{3})/i],
        [
          [v, /\./g, " "],
          [h, Q],
          [p, y],
        ],
        [/droid.+; ([c6]+|et5[16]|mc[239][23]x?|vc8[03]x?)\)/i],
        [v, [h, wi], [p, x]],
        [/droid.+; (ec30|ps20|tc[2-8]\d[kx])\)/i],
        [v, [h, wi], [p, y]],
        [/(philips)[\w ]+tv/i, /smart-tv.+(samsung)/i],
        [h, [p, C]],
        [/hbbtv.+maple;(\d+)/i],
        [
          [v, /^/, "SmartTV"],
          [h, ri],
          [p, C],
        ],
        [/(vizio)(?: |.+model\/)(\w+-\w+)/i, /tcast.+(lg)e?. ([-\w]+)/i],
        [h, v, [p, C]],
        [/(nux; netcast.+smarttv|lg (netcast\.tv-201\d|android tv))/i],
        [
          [h, Z],
          [p, C],
        ],
        [/(apple) ?tv/i],
        [h, [v, F + " TV"], [p, C]],
        [/crkey.*devicetype\/chromecast/i],
        [
          [v, li + " Third Generation"],
          [h, X],
          [p, C],
        ],
        [/crkey.*devicetype\/([^/]*)/i],
        [
          [v, /^/, "Chromecast "],
          [h, X],
          [p, C],
        ],
        [/fuchsia.*crkey/i],
        [
          [v, li + " Nest Hub"],
          [h, X],
          [p, C],
        ],
        [/crkey/i],
        [
          [v, li],
          [h, X],
          [p, C],
        ],
        [/(portaltv)/i],
        [v, [h, hi], [p, C]],
        [/droid.+aft(\w+)( bui|\))/i],
        [v, [h, N], [p, C]],
        [/(shield \w+ tv)/i],
        [v, [h, ei], [p, C]],
        [/\(dtv[\);].+(aquos)/i, /(aquos-tv[\w ]+)\)/i],
        [v, [h, ai], [p, C]],
        [/(bravia[\w ]+)( bui|\))/i],
        [v, [h, ni], [p, C]],
        [/(mi(tv|box)-?\w+) bui/i],
        [v, [h, si], [p, C]],
        [/Hbbtv.*(technisat) (.*);/i],
        [h, v, [p, C]],
        [
          /\b(roku)[\dx]*[\)\/]((?:dvp-)?[\d\.]*)/i,
          /hbbtv\/\d+\.\d+\.\d+ +\([\w\+ ]*; *([\w\d][^;]*);([^;]*)/i,
        ],
        [
          [h, /.+\/(\w+)/, "$1", Hi, { LG: "lge" }],
          [v, Ii],
          [p, C],
        ],
        [/(playstation \w+)/i],
        [v, [h, ni], [p, k]],
        [/\b(xbox(?: one)?(?!; xbox))[\); ]/i],
        [v, [h, Q], [p, k]],
        [
          /(ouya)/i,
          /(nintendo) (\w+)/i,
          /(retroid) (pocket ([^\)]+))/i,
          /(valve).+(steam deck)/i,
          /droid.+; ((shield|rgcube|gr0006))( bui|\))/i,
        ],
        [
          [h, Hi, { Nvidia: "Shield", Anbernic: "RGCUBE", Logitech: "GR0006" }],
          v,
          [p, k],
        ],
        [/\b(sm-[lr]\d\d[0156][fnuw]?s?|gear live)\b/i],
        [v, [h, ri], [p, S]],
        [
          /((pebble))app/i,
          /(asus|google|lg|oppo|xiaomi) ((pixel |zen)?watch[\w ]*)( bui|\))/i,
        ],
        [h, v, [p, S]],
        [/(ow(?:19|20)?we?[1-3]{1,3})/i],
        [v, [h, ti], [p, S]],
        [/(watch)(?: ?os[,\/]|\d,\d\/)[\d\.]+/i],
        [v, [h, F], [p, S]],
        [/(opwwe\d{3})/i],
        [v, [h, oi], [p, S]],
        [/(moto 360)/i],
        [v, [h, ii], [p, S]],
        [/(smartwatch 3)/i],
        [v, [h, ni], [p, S]],
        [/(g watch r)/i],
        [v, [h, Z], [p, S]],
        [/droid.+; (wt63?0{2,3})\)/i],
        [v, [h, wi], [p, S]],
        [/droid.+; (glass) \d/i],
        [v, [h, X], [p, _]],
        [/(pico) ([\w ]+) os\d/i],
        [h, v, [p, _]],
        [/(quest( \d| pro)?s?).+vr/i],
        [v, [h, hi], [p, _]],
        [/mobile vr; rv.+firefox/i],
        [[p, _]],
        [/(tesla)(?: qtcarbrowser|\/[-\w\.]+)/i],
        [h, [p, T]],
        [/(aeobc)\b/i],
        [v, [h, N], [p, T]],
        [/(homepod).+mac os/i],
        [v, [h, F], [p, T]],
        [/windows iot/i],
        [[p, T]],
        [/droid.+; ([\w- ]+) (4k|android|smart|google)[- ]?tv/i],
        [v, [p, C]],
        [
          /\b((4k|android|smart|opera)[- ]?tv|tv; rv:|large screen[\w ]+safari)\b/i,
        ],
        [[p, C]],
        [
          /droid .+?; ([^;]+?)(?: bui|; wv\)|\) applew|; hmsc).+?(mobile|vr|\d) safari/i,
        ],
        [v, [p, Hi, { mobile: "Mobile", xr: "VR", "*": x }]],
        [/\b((tablet|tab)[;\/]|focus\/\d(?!.+mobile))/i],
        [[p, x]],
        [/(phone|mobile(?:[;\/]| [ \w\/\.]*safari)|pda(?=.+windows ce))/i],
        [[p, y]],
        [/droid .+?; ([\w\. -]+)( bui|\))/i],
        [v, [h, "Generic"]],
      ],
      engine: [
        [/windows.+ edge\/([\w\.]+)/i],
        [m, [u, bi + "HTML"]],
        [/(arkweb)\/([\w\.]+)/i],
        [u, m],
        [/webkit\/537\.36.+chrome\/(?!27)([\w\.]+)/i],
        [m, [u, "Blink"]],
        [
          /(presto)\/([\w\.]+)/i,
          /(webkit|trident|netfront|netsurf|amaya|lynx|w3m|goanna|servo)\/([\w\.]+)/i,
          /ekioh(flow)\/([\w\.]+)/i,
          /(khtml|tasman|links|dillo)[\/ ]\(?([\w\.]+)/i,
          /(icab)[\/ ]([23]\.[\d\.]+)/i,
          /\b(libweb)/i,
        ],
        [u, m],
        [/ladybird\//i],
        [[u, "LibWeb"]],
        [/rv\:([\w\.]{1,9})\b.+(gecko)/i],
        [m, u],
      ],
      os: [
        [/(windows nt) (6\.[23]); arm/i],
        [
          [u, /N/, "R"],
          [m, Hi, Ei],
        ],
        [
          /(windows (?:phone|mobile|iot))(?: os)?[\/ ]?([\d\.]*( se)?)/i,
          /(windows)[\/ ](1[01]|2000|3\.1|7|8(\.1)?|9[58]|me|server 20\d\d( r2)?|vista|xp)/i,
        ],
        [u, m],
        [
          /windows nt ?([\d\.\)]*)(?!.+xbox)/i,
          /\bwin(?=3| ?9|n)(?:nt| 9x )?([\d\.;]*)/i,
        ],
        [
          [m, /(;|\))/g, "", Hi, Ei],
          [u, vi],
        ],
        [/(windows ce)\/?([\d\.]*)/i],
        [u, m],
        [
          /[adehimnop]{4,7}\b(?:.*os ([\w]+) like mac|; opera)/i,
          /(?:ios;fbsv|ios(?=.+ip(?:ad|hone)|.+apple ?tv)|ip(?:ad|hone)(?: |.+i(?:pad)?)os|apple ?tv.+ios)[\/ ]([\w\.]+)/i,
          /\btvos ?([\w\.]+)/i,
          /cfnetwork\/.+darwin/i,
        ],
        [
          [m, /_/g, "."],
          [u, "iOS"],
        ],
        [
          /(mac os x) ?([\w\. ]*)/i,
          /(macintosh|mac_powerpc\b)(?!.+(haiku|morphos))/i,
        ],
        [
          [u, "macOS"],
          [m, /_/g, "."],
        ],
        [/android ([\d\.]+).*crkey/i],
        [m, [u, li + " Android"]],
        [/fuchsia.*crkey\/([\d\.]+)/i],
        [m, [u, li + " Fuchsia"]],
        [/crkey\/([\d\.]+).*devicetype\/smartspeaker/i],
        [m, [u, li + " SmartSpeaker"]],
        [/linux.*crkey\/([\d\.]+)/i],
        [m, [u, li + " Linux"]],
        [/crkey\/([\d\.]+)/i],
        [m, [u, li]],
        [/droid ([\w\.]+)\b.+(android[- ]x86)/i],
        [m, u],
        [/(ubuntu) ([\w\.]+) like android/i],
        [[u, /(.+)/, "$1 Touch"], m],
        [
          /(harmonyos)[\/ ]?([\d\.]*)/i,
          /(android|bada|blackberry|kaios|maemo|meego|openharmony|qnx|rim tablet os|sailfish|series40|symbian|tizen)\w*[-\/\.; ]?([\d\.]*)/i,
        ],
        [u, m],
        [/\(bb(10);/i],
        [m, [u, G]],
        [/(?:symbian ?os|symbos|s60(?=;)|series ?60)[-\/ ]?([\w\.]*)/i],
        [m, [u, "Symbian"]],
        [
          /mozilla\/[\d\.]+ \((?:mobile[;\w ]*|tablet|tv|[^\)]*(?:viera|lg(?:l25|-d300)|alcatel ?o.+|y300-f1)); rv:([\w\.]+)\).+gecko\//i,
        ],
        [m, [u, ui + " OS"]],
        [
          /\b(?:hp)?wos(?:browser)?\/([\w\.]+)/i,
          /webos(?:[ \/]?|\.tv-20(?=2[2-9]))(\d[\d\.]*)/i,
        ],
        [m, [u, "webOS"]],
        [/web0s;.+?(?:chr[o0]me|safari)\/(\d+)/i],
        [
          [
            m,
            Hi,
            {
              25: "120",
              24: "108",
              23: "94",
              22: "87",
              6: "79",
              5: "68",
              4: "53",
              3: "38",
              2: "538",
              1: "537",
              "*": "TV",
            },
          ],
          [u, "webOS"],
        ],
        [/watch(?: ?os[,\/ ]|\d,\d\/)([\d\.]+)/i],
        [m, [u, "watchOS"]],
        [/cros [\w]+(?:\)| ([\w\.]+)\b)/i],
        [m, [u, "Chrome OS"]],
        [/kepler ([\w\.]+); (aft|aeo)/i],
        [m, [u, "Vega OS"]],
        [
          /(netrange)mmh/i,
          /(nettv)\/(\d+\.[\w\.]+)/i,
          /(nintendo|playstation) (\w+)/i,
          /(xbox); +xbox ([^\);]+)/i,
          /(pico) .+os([\w\.]+)/i,
          /\b(joli|palm)\b ?(?:os)?\/?([\w\.]*)/i,
          /linux.+(mint)[\/\(\) ]?([\w\.]*)/i,
          /(mageia|vectorlinux|fuchsia|arcaos|arch(?= ?linux))[;l ]([\d\.]*)/i,
          /([kxln]?ubuntu|debian|suse|opensuse|gentoo|slackware|fedora|mandriva|centos|pclinuxos|red ?hat|zenwalk|linpus|raspbian|plan 9|minix|risc os|contiki|deepin|manjaro|elementary os|sabayon|linspire|knoppix)(?: gnu[\/ ]linux)?(?: enterprise)?(?:[- ]linux)?(?:-gnu)?[-\/ ]?(?!chrom|package)([-\w\.]*)/i,
          /((?:open)?solaris)[-\/ ]?([\w\.]*)/i,
          /\b(aix)[; ]([1-9\.]{0,4})/i,
          /(hurd|linux|morphos)(?: (?:arm|x86|ppc)\w*| ?)([\w\.]*)/i,
          /(gnu) ?([\w\.]*)/i,
          /\b([-frentopcghs]{0,5}bsd|dragonfly)[\/ ]?(?!amd|[ix346]{1,2}86)([\w\.]*)/i,
          /(haiku) ?(r\d)?/i,
        ],
        [u, m],
        [/(sunos) ?([\d\.]*)/i],
        [[u, "Solaris"], m],
        [
          /\b(beos|os\/2|amigaos|openvms|hp-ux|serenityos)/i,
          /(unix) ?([\w\.]*)/i,
        ],
        [u, m],
      ],
    },
    Li =
      (zi.call(
        (i = { init: {}, isIgnore: {}, isIgnoreRgx: {}, toString: {} }).init,
        [
          [s, [u, m, g, p]],
          [w, [f]],
          [d, [p, v, h]],
          [c, [u, m]],
          [l, [u, m]],
        ]
      ),
      zi.call(i.isIgnore, [
        [s, [m, g]],
        [c, [m]],
        [l, [m]],
      ]),
      zi.call(i.isIgnoreRgx, [
        [s, / ?browser$/i],
        [l, / ?os$/i],
      ]),
      zi.call(i.toString, [
        [s, [u, m]],
        [w, [f]],
        [d, [h, v]],
        [c, [u, m]],
        [l, [u, m]],
      ]),
      i),
    Pi = function (i, e) {
      var t = Li.init[e],
        r = Li.isIgnore[e] || 0,
        a = Li.isIgnoreRgx[e] || 0,
        s = Li.toString[e] || 0
      function w() {
        zi.call(this, t)
      }
      return (
        (w.prototype.getItem = function () {
          return i
        }),
        (w.prototype.withClientHints = function () {
          return yi
            ? yi.getHighEntropyValues(D).then(function (e) {
                return i.setCH(new $i(e, !1)).parseCH().get()
              })
            : i.parseCH().get()
        }),
        (w.prototype.withFeatureCheck = function () {
          return i.detectFeature().get()
        }),
        e != b &&
          ((w.prototype.is = function (i) {
            var e = !1
            for (var o in this)
              if (
                this.hasOwnProperty(o) &&
                !Ci(r, o) &&
                Oi(a ? Vi(a, this[o]) : this[o]) == Oi(a ? Vi(a, i) : i)
              ) {
                if (((e = !0), i != n)) break
              } else if (i == n && e) {
                e = !e
                break
              }
            return e
          }),
          (w.prototype.toString = function () {
            var i = o
            for (var e in s)
              typeof this[s[e]] !== n && (i += (i ? " " : o) + this[s[e]])
            return i || n
          })),
        (w.prototype.then = function (i) {
          var e = this,
            o = function () {
              for (var i in e) e.hasOwnProperty(i) && (this[i] = e[i])
            }
          o.prototype = {
            is: w.prototype.is,
            toString: w.prototype.toString,
            withClientHints: w.prototype.withClientHints,
            withFeatureCheck: w.prototype.withFeatureCheck,
          }
          var t = new o()
          return (i(t), t)
        }),
        new w()
      )
    }
  function $i(i, e) {
    if (((i = i || {}), zi.call(this, D), e))
      zi.call(this, [
        [q, Ti(i[H])],
        [V, Ti(i[E])],
        [y, /\?1/.test(i[L])],
        [v, Ai(i[P])],
        [A, Ai(i[$])],
        [I, Ai(i[B])],
        [f, Ai(i[U])],
        [z, Ti(i[j])],
        [M, Ai(i[R])],
      ])
    else
      for (var o in i)
        this.hasOwnProperty(o) && typeof i[o] !== n && (this[o] = i[o])
  }
  function Bi(i, e, o, t) {
    return (
      zi.call(this, [
        ["itemType", i],
        ["ua", e],
        ["uaCH", t],
        ["rgxMap", o],
        ["data", Pi(this, i)],
      ]),
      this
    )
  }
  function Di(i, n, u) {
    if (
      (typeof i === r
        ? (Si(i, !0)
            ? (typeof n === r && (u = n), (n = i))
            : ((u = i), (n = void 0)),
          (i = void 0))
        : typeof i !== a || Si(n, !0) || ((u = n), (n = void 0)),
      u)
    )
      if (typeof u.append === t) {
        var p = {}
        ;(u.forEach(function (i, e) {
          p[String(e).toLowerCase()] = i
        }),
          (u = p))
      } else {
        var h = {}
        for (var m in u)
          u.hasOwnProperty(m) && (h[String(m).toLowerCase()] = u[m])
        u = h
      }
    if (!(this instanceof Di)) return new Di(i, n, u).getResult()
    var f =
        typeof i === a
          ? i
          : u && u[e]
            ? u[e]
            : ki && ki.userAgent
              ? ki.userAgent
              : o,
      g = new $i(u, !0),
      v = n
        ? (function (i, e) {
            var o = {},
              t = e
            if (!Si(e))
              for (var r in ((t = {}), e))
                for (var a in e[r]) t[a] = e[r][a].concat(t[a] ? t[a] : [])
            for (var n in i)
              o[n] = t[n] && t[n].length % 2 == 0 ? t[n].concat(i[n]) : i[n]
            return o
          })(ji, n)
        : ji,
      k = function (i) {
        return i == b
          ? function () {
              return new Bi(i, f, v, g)
                .set("ua", f)
                .set(s, this.getBrowser())
                .set(w, this.getCPU())
                .set(d, this.getDevice())
                .set(c, this.getEngine())
                .set(l, this.getOS())
                .get()
            }
          : function () {
              return new Bi(i, f, v[i], g).parseUA().get()
            }
      }
    return (
      zi
        .call(this, [
          ["getBrowser", k(s)],
          ["getCPU", k(w)],
          ["getDevice", k(d)],
          ["getEngine", k(c)],
          ["getOS", k(l)],
          ["getResult", k(b)],
          [
            "getUA",
            function () {
              return f
            },
          ],
          [
            "setUA",
            function (i) {
              return (_i(i) && (f = Ii(i, 500)), this)
            },
          ],
        ])
        .setUA(f),
      this
    )
  }
  ;((Bi.prototype.get = function (i) {
    return i ? (this.data.hasOwnProperty(i) ? this.data[i] : void 0) : this.data
  }),
    (Bi.prototype.set = function (i, e) {
      return ((this.data[i] = e), this)
    }),
    (Bi.prototype.setCH = function (i) {
      return ((this.uaCH = i), this)
    }),
    (Bi.prototype.detectFeature = function () {
      if (ki && ki.userAgent == this.ua)
        switch (this.itemType) {
          case s:
            ki.brave && typeof ki.brave.isBrave == t && this.set(u, "Brave")
            break
          case d:
            ;(!this.get(p) && yi && yi[y] && this.set(p, y),
              "Macintosh" == this.get(v) &&
                ki &&
                typeof ki.standalone !== n &&
                ki.maxTouchPoints &&
                ki.maxTouchPoints > 2 &&
                this.set(v, "iPad").set(p, x))
            break
          case l:
            !this.get(u) && yi && yi[A] && this.set(u, yi[A])
            break
          case b:
            var i = this.data,
              e = function (e) {
                return i[e].getItem().detectFeature().get()
              }
            this.set(s, e(s))
              .set(w, e(w))
              .set(d, e(d))
              .set(c, e(c))
              .set(l, e(l))
        }
      return this
    }),
    (Bi.prototype.parseUA = function () {
      switch (
        (this.itemType != b && Mi.call(this.data, this.ua, this.rgxMap),
        this.itemType)
      ) {
        case s:
          this.set(g, qi(this.get(m)))
          break
        case l:
          if ("iOS" == this.get(u) && "18.6" == this.get(m)) {
            var i = /\) Version\/([\d\.]+)/.exec(this.ua)
            i && parseInt(i[1].substring(0, 2), 10) >= 26 && this.set(m, i[1])
          }
      }
      return this
    }),
    (Bi.prototype.parseCH = function () {
      var i = this.uaCH,
        e = this.rgxMap
      switch (this.itemType) {
        case s:
        case c:
          var o,
            t = i[V] || i[q]
          if (t)
            for (var r = 0; r < t.length; r++) {
              var a = t[r].brand || t[r],
                n = t[r].version
              ;(this.itemType == s &&
                !/not.a.brand/i.test(a) &&
                (!o ||
                  (/Chrom/.test(o) && a != ci) ||
                  (o == bi && /WebView2/.test(a))) &&
                ((a = Hi(a, Ri)),
                ((o = this.get(u)) && !/Chrom/.test(o) && /Chrom/.test(a)) ||
                  this.set(u, a).set(m, n).set(g, qi(n)),
                (o = a)),
                this.itemType == c && a == ci && this.set(m, n))
            }
          break
        case w:
          var k = i[f]
          k &&
            (k && "64" == i[M] && (k += "64"), Mi.call(this.data, k + ";", e))
          break
        case d:
          if (
            (i[y] && this.set(p, y),
            i[v] && (this.set(v, i[v]), !this.get(p) || !this.get(h)))
          ) {
            var x = {}
            ;(Mi.call(x, "droid 9; " + i[v] + ")", e),
              !this.get(p) && x.type && this.set(p, x.type),
              !this.get(h) && x.vendor && this.set(h, x.vendor))
          }
          if (i[z]) {
            var C
            if ("string" != typeof i[z])
              for (var S = 0; !C && S < i[z].length;) C = Hi(i[z][S++], Ui)
            else C = Hi(i[z], Ui)
            this.set(p, C)
          }
          break
        case l:
          var _ = i[A]
          if (_) {
            var T = i[I]
            ;(_ == vi && (T = parseInt(qi(T), 10) >= 13 ? "11" : "10"),
              this.set(u, _).set(m, T))
          }
          this.get(u) == vi &&
            "Xbox" == i[v] &&
            this.set(u, "Xbox").set(m, void 0)
          break
        case b:
          var O = this.data,
            H = function (e) {
              return O[e].getItem().setCH(i).parseCH().get()
            }
          this.set(s, H(s)).set(w, H(w)).set(d, H(d)).set(c, H(c)).set(l, H(l))
      }
      return this
    }),
    (Di.VERSION = "2.0.9"),
    (Di.BROWSER = xi([u, m, g, p])),
    (Di.CPU = xi([f])),
    (Di.DEVICE = xi([v, h, p, k, y, C, x, S, T])),
    (Di.ENGINE = Di.OS = xi([u, m])))
  const Ni = document.currentScript,
    Fi = new URL((null == Ni ? void 0 : Ni.src) || window.location.href).origin,
    Wi = `${Fi}/track`,
    Gi = `${Fi}/org`,
    Xi = ["ref", "aff", "via"]
  function Ki(i, e, o) {
    document.cookie = `${i}=${encodeURIComponent(e)}; path=/; max-age=${o}`
  }
  const Yi = (function () {
      if (
        /bot|googlebot|crawler|spider|robot|crawling/i.test(navigator.userAgent)
      )
        return null
      const i = new URLSearchParams(window.location.search)
      for (const e of Xi) if (i.has(e)) return i.get(e)
      return null
    })(),
    Ji = (function (i) {
      const e = document.cookie.split("; ").find((e) => e.startsWith(i + "="))
      return e ? decodeURIComponent(e.split("=")[1]) : null
    })("refearnapp_affiliate_click_tracked")
  Yi &&
    (async function (i) {
      try {
        const e = await fetch(`${Gi}?code=${encodeURIComponent(i)}`)
        if (!e.ok) throw new Error("Failed to fetch organization info")
        const o = await e.json(),
          t =
            o.cookieLifetimeValue *
            ({
              second: 1,
              minute: 60,
              hour: 3600,
              day: 86400,
              week: 604800,
              month: 2592e3,
              year: 31536e3,
            }[o.cookieLifetimeUnit.toLowerCase()] || 86400),
          r = Date.now() + 1e3 * t
        return {
          maxAge: t,
          affiliateData: {
            code: i,
            commissionType: o.commissionType,
            commissionValue: o.commissionValue,
            commissionDurationValue: o.commissionDurationValue,
            commissionDurationUnit: o.commissionDurationUnit,
            attributionModel: o.attributionModel,
            expiresAt: r,
          },
        }
      } catch (i) {
        console.error("RefEarn: Error fetching org config", i)
      }
    })(Yi).then((i) => {
      if (!i) return
      const { maxAge: e, affiliateData: o } = i,
        t = "FIRST_CLICK" === o.attributionModel && !Ji,
        r = "LAST_CLICK" === o.attributionModel && Ji !== Yi
      ;(t || r) &&
        (!(function (i) {
          const e = JSON.stringify(i)
          navigator.sendBeacon(Wi, e) ||
            fetch(Wi, {
              method: "POST",
              mode: "no-cors",
              headers: { "Content-Type": "application/json" },
              body: e,
              keepalive: !0,
            }).catch(() => {})
        })(
          Object.assign(
            {
              ref: Yi,
              referrer: document.referrer,
              url: window.location.origin + window.location.pathname,
              host: window.location.hostname,
            },
            (function () {
              const i = new Di().getResult()
              return {
                browser: i.browser.name,
                os: i.os.name,
                deviceType: i.device.type || "desktop",
              }
            })()
          )
        ),
        Ki("refearnapp_affiliate_cookie", JSON.stringify(o), e),
        Ki("refearnapp_affiliate_click_tracked", Yi, e))
    })
})()
