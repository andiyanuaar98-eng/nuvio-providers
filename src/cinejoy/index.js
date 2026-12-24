const { getStreams: scrape } = require('./core.js');
const { validateStreams, dropWrongYear, dropIndianLanguages } = require('../_shared/validate.js');

// Pecah master HLS menjadi baris per-resolusi
function expandPerResolution(streams) {
    var promises = streams.map(function (s) {
        var hdrs = s.headers || {};
        // Light wajib Origin: https://cinejoy.pk
        if ((s.name || '').toLowerCase().indexOf('light') !== -1) {
            hdrs['Origin'] = 'https://cinejoy.pk';
        }
        return fetch(s.url, { headers: hdrs })
            .then(function (r) { return r.text(); })
            .then(function (m3u8) {
                if (m3u8.indexOf('#EXTM3U') === -1) return [s];
                var lines = m3u8.split('\n');
                var variants = [];
                for (var j = 0; j < lines.length; j++) {
                    if (lines[j].indexOf('#EXT-X-STREAM-INF') === 0) {
                        var resMatch = lines[j].match(/RESOLUTION=(\d+x\d+)/);
                        var bwMatch = lines[j].match(/BANDWIDTH=(\d+)/);
                        var nextUrl = (lines[j + 1] || '').trim();
                        if (nextUrl && nextUrl.indexOf('#') !== 0) {
                            variants.push({
                                resolution: resMatch ? resMatch[1] : 'unknown',
                                bandwidth: bwMatch ? parseInt(bwMatch[1], 10) : 0,
                                url: nextUrl
                            });
                        }
                    }
                }
                if (variants.length === 0) return [s];
                return variants.map(function (v) {
                    var q = v.resolution.split('x')[1] + 'p';
                    var mbps = v.bandwidth ? Math.round(v.bandwidth / 1000000) : 0;
                    return {
                        name: s.name,
                        title: s.title + ' ' + q + (mbps ? ' (' + mbps + ' Mbps)' : ''),
                        url: v.url,
                        quality: q,
                        type: 'hls',
                        headers: hdrs,
                        subtitles: s.subtitles,
                        provider: s.provider
                    };
                });
            })
            .catch(function () { return [s]; });
    });
    return Promise.all(promises).then(function (arrays) {
        var out = [];
        for (var k = 0; k < arrays.length; k++) out = out.concat(arrays[k]);
        out.sort(function (a, b) {
            var qa = parseInt(a.quality, 10) || 0;
            var qb = parseInt(b.quality, 10) || 0;
            return qb - qa;
        });
        return out;
    });
}

function getStreams(tmdbId, mediaType, season, episode) {
    return Promise.resolve(scrape(tmdbId, mediaType, season, episode)).then(function (streams) {
        // Filter hanya Light dan Nebula
        var filtered = streams.filter(function (s) {
            var n = (s.name || '').toLowerCase();
            return n.indexOf('light') !== -1 || n.indexOf('nebula') !== -1;
        });
        return dropWrongYear(dropIndianLanguages(filtered), tmdbId, mediaType);
    }).then(function (streams) {
        // Pecah master jadi per-resolusi, lalu validasi
        return expandPerResolution(streams).then(function (expanded) {
            return validateStreams(expanded);
        });
    });
}

module.exports = { getStreams };