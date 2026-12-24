const { getStreams: scrape } = require('./core.js');
const { validateStreams } = require('../_shared/validate.js');

function resolveUrl(ref, base) {
    try {
        return new URL(ref, base).toString();
    } catch (e) {
        return null;
    }
}

function expandPerResolution(streams) {
    const promises = streams.map(function (s) {
        const server = String(s.server || '').toLowerCase();

        if (server !== 'light' && server !== 'nebula') {
            return Promise.resolve([]);
        }

        const headers = {
            Origin: 'https://cinejoy.pk',
            Referer: 'https://cinejoy.pk/'
        };

        return fetch(s.url, { headers: headers })
            .then(function (r) {
                if (!r.ok) throw new Error('Gagal mengambil playlist');
                return r.text();
            })
            .then(function (m3u8) {
                if (m3u8.indexOf('#EXTM3U') === -1) return [];

                const lines = m3u8.split(/\r?\n/);
                const variants = [];

                for (let i = 0; i < lines.length; i++) {
                    if (lines[i].indexOf('#EXT-X-STREAM-INF:') !== 0) {
                        continue;
                    }

                    const info = lines[i];
                    const resMatch = info.match(/RESOLUTION=(\d+x\d+)/);
                    const bwMatch = info.match(/(?:AVERAGE-)?BANDWIDTH=(\d+)/);

                    let variantUrl = '';

                    for (let j = i + 1; j < lines.length; j++) {
                        const line = lines[j].trim();

                        if (!line || line.indexOf('#') === 0) continue;

                        variantUrl = line;
                        break;
                    }

                    if (!resMatch || !variantUrl) continue;

                    const absoluteUrl = resolveUrl(variantUrl, s.url);
                    if (!absoluteUrl) continue;

                    variants.push({
                        resolution: resMatch[1],
                        bandwidth: bwMatch ? parseInt(bwMatch[1], 10) : 0,
                        url: absoluteUrl
                    });
                }

                return variants.map(function (v) {
                    const height = parseInt(v.resolution.split('x')[1], 10);
                    if (!height) return null;

                    const quality = height + 'p';
                    const mbps = v.bandwidth
                        ? Math.round(v.bandwidth / 1000000)
                        : 0;

                    const name = 'Cinejoy ' + s.server;
                    const title = name + ' ' + quality +
                        (mbps ? ' (' + mbps + ' Mbps)' : '');

                    return {
                        name: name,
                        title: title,
                        url: v.url,
                        quality: quality,
                        type: 'hls',
                        headers: headers,
                        subtitles: s.subtitles || [],
                        provider: 'cinejoy'
                    };
                }).filter(Boolean);
            })
            .catch(function () {
                // Jangan kembalikan master playlist sebagai Auto.
                return [];
            });
    });

    return Promise.all(promises).then(function (arrays) {
        let result = [];

        arrays.forEach(function (items) {
            result = result.concat(items);
        });

        result.sort(function (a, b) {
            return (parseInt(b.quality, 10) || 0) -
                   (parseInt(a.quality, 10) || 0);
        });

        return result;
    });
}

function getStreams(tmdbId, mediaType, season, episode) {
    return Promise.resolve(
        scrape(tmdbId, mediaType, season, episode)
    ).then(function (streams) {
        const filtered = (Array.isArray(streams) ? streams : []).filter(
            function (s) {
                const server = String(s.server || '').toLowerCase();
                return server === 'light' || server === 'nebula';
            }
        );

        return expandPerResolution(filtered);
    }).then(function (expanded) {
        return validateStreams(expanded);
    }).then(function (validated) {
        validated.sort(function (a, b) {
            return (parseInt(b.quality, 10) || 0) -
                   (parseInt(a.quality, 10) || 0);
        });

        return validated;
    });
}

module.exports = { getStreams };
