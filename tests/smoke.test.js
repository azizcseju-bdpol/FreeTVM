// Smoke tests for FreeTV core logic extracted from freetv.html
const fs = require('fs');
const html = fs.readFileSync(__dirname + '/../android/assets/freetv.html', 'utf8');
const m = html.match(/\/\/ === CORE LOGIC START ===([\s\S]*?)\/\/ === CORE LOGIC END ===/);
if (!m) { console.error('FAIL: core logic markers not found'); process.exit(1); }
eval(m[1]);

let fails = 0;
function check(name, cond) { console.log((cond ? 'PASS' : 'FAIL') + ': ' + name); if (!cond) fails++; }

// 1. Search URL construction
const u1 = buildSearchUrl('', 'feature_films', 20);
check('search URL is archive.org advancedsearch', u1.startsWith('https://archive.org/advancedsearch.php?q='));
check('search URL encodes collection', decodeURIComponent(u1).includes('collection:feature_films'));
check('search URL has output=json', u1.includes('output=json'));
const u2 = buildSearchUrl('Charlie Chaplin', null, 24);
check('query search encodes title', decodeURIComponent(u2).includes('title:(Charlie Chaplin)'));
check('classic_tv URL', decodeURIComponent(buildSearchUrl('', 'classic_tv', 10)).includes('collection:classic_tv'));

// 2. Metadata file-picking: prefer mp4, largest, skip thumbs / non-mp4
const files = [
  { name: 'movie.avi', size: '900000000', format: 'AVI' },
  { name: 'movie_512kb.mp4', size: '100000000', format: 'h.264' },
  { name: 'movie.mp4', size: '700000000', format: 'MPEG4' },
  { name: 'movie.thumbs/movie_000001.jpg', size: '5000', format: 'Thumbnail' },
  { name: 'poster_thumb.mp4', size: '999999999', format: 'MPEG4' },
  { name: '__ia_thumb.jpg', size: '2000', format: 'Item Tile' },
];
const picked = pickPlayableFile(files);
check('picks largest real mp4', picked && picked.name === 'movie.mp4');
check('returns null when no mp4', pickPlayableFile([{name:'a.avi',size:'10'}]) === null);
check('returns null on empty', pickPlayableFile([]) === null);
check('stream URL', streamUrl('my id', 'dir/movie file.mp4') === 'https://archive.org/download/my%20id/dir/movie%20file.mp4');
check('poster URL', posterUrl('abc') === 'https://archive.org/services/img/abc');

// 3. Built-in catalogue well-formed
check('catalogue has 4 Blender entries', BLENDER_CATALOG.length === 4);
BLENDER_CATALOG.forEach((e, i) => {
  check(`catalogue[${i}] https mp4 + title + credit`,
    /^https:\/\//.test(e.url) && e.url.endsWith('.mp4') && !!e.title && /Blender/.test(e.credit));
});
const titles = BLENDER_CATALOG.map(e => e.title).join('|');
check('catalogue titles', /Big Buck Bunny/.test(titles) && /Sintel/.test(titles) && /Tears of Steel/.test(titles) && /Elephants Dream/.test(titles));

// 4. No banned sources in the whole HTML
const banned = ['aoneroom', 'moviebox', 'oneroom', 'cloudstream'];
banned.forEach(b => check('no banned source: ' + b, !html.toLowerCase().includes(b)));

// 5. v0.2 YouTube official channels (verified URLs — page og:title = channel name)
check('YT catalogue has 4 channels', YOUTUBE_CHANNELS.length === 4);
const expectYt = {
  'Goldmines Telefilms': 'https://www.youtube.com/@GoldminesTelefilms',
  'Shemaroo Movies': 'https://www.youtube.com/@shemaroomovies',
  'Rajshri': 'https://www.youtube.com/@rajshri',
  'Ultra Bollywood': 'https://www.youtube.com/@ultrabollywood',
};
YOUTUBE_CHANNELS.forEach((ch, i) => {
  check(`YT[${i}] ${ch.name} exact verified URL`, expectYt[ch.name] === ch.url);
  check(`YT[${i}] has desc`, !!ch.desc);
});
const ytSearch = youtubeSearchUrl();
check('YT search URL is youtube.com/results', ytSearch.startsWith('https://www.youtube.com/results?search_query='));
check('YT search query mentions Hindi dubbed', decodeURIComponent(ytSearch).includes('Hindi dubbed'));
check('YT row title in UI', html.includes('হিন্দি ডাবড ও হিন্দি মুভি — অফিসিয়াল YouTube'));
check('YT search tile in UI', html.includes('YouTube-এ হিন্দি ডাবড মুভি খুঁজুন'));
check('openExternal uses bridge', typeof openExternal === 'function' && html.includes('FreeTVBridge'));
// v0.2 rule was no embedding; v0.3 supersedes it: official embed player IS allowed,
// but stream extraction / downloading stays banned (checked in section 8 below)

// 6. v0.2 Archive Hindi row
const hu = buildHindiArchiveUrl(20);
check('Hindi URL is archive.org advancedsearch', hu.startsWith('https://archive.org/advancedsearch.php?q='));
const hq = decodeURIComponent(hu);
check('Hindi query has language:hindi', hq.includes('language:hindi'));
check('Hindi query has language:hin alt', hq.includes('language:hin'));
check('Hindi query scoped to feature_films', hq.includes('collection:feature_films'));
check('Hindi query mediatype movies', hq.includes('mediatype:movies'));
check('Hindi row title in UI', html.includes('ক্লাসিক হিন্দি মুভি — Internet Archive'));
check('Hindi row element exists', html.includes('id="hindiRow"'));

// 7. Native shell: external launch handling
const java = fs.readFileSync(__dirname + '/../android/src/com/aziz/freetv/MainActivity.java', 'utf8');
check('native has shouldOverrideUrlLoading', java.includes('shouldOverrideUrlLoading'));
check('native intercepts youtube.com', java.includes('youtube.com'));
check('native intercepts youtu.be', java.includes('youtu.be'));
check('native registers FreeTVBridge', java.includes('"FreeTVBridge"'));
check('native prefers YouTube app package', java.includes('com.google.android.youtube'));

// 8. v0.3 in-app YouTube embed catalogue + player
check('embed URL construction', youtubeEmbedUrl('9HJED2MFfLE') === 'https://www.youtube.com/embed/9HJED2MFfLE?rel=0&autoplay=1&playsinline=1&enablejsapi=1&origin=' + encodeURIComponent('https://freetv.app'));
check('thumb URL construction', youtubeThumbUrl('9HJED2MFfLE') === 'https://i.ytimg.com/vi/9HJED2MFfLE/hqdefault.jpg');
check('extract watch URL', extractYouTubeId('https://www.youtube.com/watch?v=9HJED2MFfLE') === '9HJED2MFfLE');
check('extract watch URL with extra params', extractYouTubeId('https://www.youtube.com/watch?v=9HJED2MFfLE&t=42s&list=PLx') === '9HJED2MFfLE');
check('extract youtu.be URL', extractYouTubeId('https://youtu.be/v9QpKYed3f4') === 'v9QpKYed3f4');
check('extract youtu.be with param', extractYouTubeId('https://youtu.be/v9QpKYed3f4?si=abc') === 'v9QpKYed3f4');
check('extract shorts URL', extractYouTubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ') === 'dQw4w9WgXcQ');
check('extract embed URL', extractYouTubeId('https://www.youtube.com/embed/dQw4w9WgXcQ') === 'dQw4w9WgXcQ');
check('extract mobile watch URL', extractYouTubeId('https://m.youtube.com/watch?v=dQw4w9WgXcQ') === 'dQw4w9WgXcQ');
check('reject non-YouTube URL', extractYouTubeId('https://example.com/watch?v=9HJED2MFfLE') === null);
check('reject vimeo URL', extractYouTubeId('https://vimeo.com/12345678901') === null);
check('reject bare non-URL text', extractYouTubeId('hello world') === null);
check('reject short id in URL', extractYouTubeId('https://youtu.be/abc123') === null);
check('reject empty', extractYouTubeId('') === null && extractYouTubeId(null) === null);
check('YT movie catalogue >= 10', YOUTUBE_MOVIES.length >= 10);
YOUTUBE_MOVIES.forEach((mv, i) => {
  check(`YTM[${i}] 11-char id`, /^[A-Za-z0-9_-]{11}$/.test(mv.id));
  check(`YTM[${i}] channel in allowed list`, YOUTUBE_MOVIE_CHANNELS.includes(mv.channel));
  check(`YTM[${i}] has title`, !!mv.title && mv.title.length > 5);
});
const ytChannelsUsed = [...new Set(YOUTUBE_MOVIES.map(mv => mv.channel))];
check('YT movie catalogue covers all 4 channels', ytChannelsUsed.length === 4);
check('embed row title in UI', html.includes('হিন্দি মুভি — অ্যাপের ভিতরেই দেখুন (YouTube)'));
check('embed row element exists', html.includes('id="ytEmbedRow"'));
check('yt player iframe created with id + allowfullscreen', html.includes("f.id = 'ytPlayer'") && html.includes('allowfullscreen'));
check('own YouTube link input exists', html.includes('id="ytLink"') && html.includes('নিজের YouTube লিংক'));
check('playYouTube uses embed URL', html.includes('f.src = youtubeEmbedUrl(videoId)'));
// banned: no stream extraction / download tooling anywhere
['yt-dlp', 'youtube-dl', 'youtubei/v1', 'googlevideo', 'yt_download', 'get_video_info'].forEach(b =>
  check('no extraction tooling: ' + b, !html.toLowerCase().includes(b)));
const java3 = fs.readFileSync(__dirname + '/../android/src/com/aziz/freetv/MainActivity.java', 'utf8');
check('native never intercepts embed player', java3.includes('youtube.com/embed/') && java3.includes('isForMainFrame()'));
// oEmbed verification results saved for every catalogue entry
const oembed = JSON.parse(fs.readFileSync(__dirname + '/oembed-v0.3.json', 'utf8'));
check('oEmbed results count matches catalogue', oembed.length === YOUTUBE_MOVIES.length);
YOUTUBE_MOVIES.forEach((mv, i) => {
  const o = oembed.find(x => x.videoId === mv.id);
  check(`oEmbed[${i}] verified 200 + author + exact title`, !!o && o.status === 200 && o.author_name === mv.channel && o.title === mv.title);
});

// 9. v0.4 native ExoPlayer routing (direct media -> playNative; YouTube -> embed only)
check('isDirectMediaUrl mp4', isDirectMediaUrl('https://example.com/video.mp4') === true);
check('isDirectMediaUrl mp4 with query', isDirectMediaUrl('https://example.com/video.mp4?tok=1') === true);
check('isDirectMediaUrl m3u8', isDirectMediaUrl('https://example.com/live/stream.m3u8') === true);
check('isDirectMediaUrl mpd', isDirectMediaUrl('https://example.com/dash/manifest.mpd') === true);
check('isDirectMediaUrl rejects youtube watch', isDirectMediaUrl('https://www.youtube.com/watch?v=9HJED2MFfLE') === false);
check('isDirectMediaUrl rejects plain page', isDirectMediaUrl('https://example.com/page.html') === false);
check('isDirectMediaUrl rejects empty', isDirectMediaUrl('') === false && isDirectMediaUrl(null) === false);

const rMp4 = routeOwnMedia('https://myserver.local/movie.mp4');
check('route own mp4 -> native', rMp4.type === 'native' && rMp4.url === 'https://myserver.local/movie.mp4');
check('route own m3u8 -> native', routeOwnMedia('https://myserver.local/live.m3u8').type === 'native');
check('route own mpd -> native', routeOwnMedia('https://myserver.local/manifest.mpd').type === 'native');
const rYt = routeOwnMedia('https://www.youtube.com/watch?v=9HJED2MFfLE');
check('route own youtube -> embed', rYt.type === 'youtube' && rYt.id === '9HJED2MFfLE');
check('route own youtu.be -> embed', routeOwnMedia('https://youtu.be/v9QpKYed3f4').type === 'youtube');
check('route own garbage -> invalid', routeOwnMedia('hello world').type === 'invalid');
check('route own empty -> invalid', routeOwnMedia('').type === 'invalid' && routeOwnMedia(null).type === 'invalid');
check('route own ftp -> invalid', routeOwnMedia('ftp://example.com/video.mp4').type === 'invalid');

// playNativeMedia must call the bridge with the exact resolved URL when present
let captured = null;
global.window = { FreeTVBridge: { playNative: function(u, t) { captured = [u, t]; } } };
check('playNativeMedia returns native with bridge', playNativeMedia('https://archive.org/download/x/movie.mp4', 'Movie') === 'native');
check('playNativeMedia passed exact url+title', !!captured && captured[0] === 'https://archive.org/download/x/movie.mp4' && captured[1] === 'Movie');
global.window = {};
check('playNativeMedia falls back without bridge', playNativeMedia('https://example.com/v.mp4', 'x') === 'fallback');
delete global.window;

// playDirect (Archive/Blender path) routes through playNativeMedia first
check('playDirect routes to native first', html.includes("playNativeMedia(url, title) === 'native'"));
// YouTube playback never touches the native player
const ytFn = html.match(/function playYouTube[\s\S]*?\n\}/);
check('playYouTube exists', !!ytFn);
check('playYouTube never calls playNative', !!ytFn && !ytFn[0].includes('playNative'));
// native side: bridge + PlayerActivity are real Media3
const mainJava = fs.readFileSync(__dirname + '/../android/src/com/aziz/freetv/MainActivity.java', 'utf8');
check('bridge has playNative', mainJava.includes('public void playNative'));
check('bridge starts PlayerActivity', mainJava.includes('PlayerActivity.class'));
const playerJava = fs.readFileSync(__dirname + '/../android/src/com/aziz/freetv/PlayerActivity.java', 'utf8');
check('PlayerActivity uses Media3 ExoPlayer', playerJava.includes('androidx.media3.exoplayer.ExoPlayer'));
check('PlayerActivity uses Media3 PlayerView', playerJava.includes('androidx.media3.ui.PlayerView'));
check('PlayerActivity sets HLS mime', playerJava.includes('MimeTypes.APPLICATION_M3U8'));
check('PlayerActivity sets DASH mime', playerJava.includes('MimeTypes.APPLICATION_MPD'));
check('PlayerActivity releases player', playerJava.includes('player.release()'));
const manifest4 = fs.readFileSync(__dirname + '/../android/AndroidManifest.xml', 'utf8');
check('manifest declares PlayerActivity', manifest4.includes('.PlayerActivity'));
check('manifest version 5 / 0.5', manifest4.includes('android:versionCode="5"') && manifest4.includes('android:versionName="0.5"'));

// 10. v0.5 YouTube embed error 151/153 fix: https base URL + IFrame API fallback
const mainJava5 = fs.readFileSync(__dirname + '/../android/src/com/aziz/freetv/MainActivity.java', 'utf8');
check('catalogue loaded with https base URL', mainJava5.includes('loadDataWithBaseURL("https://freetv.app/"'));
check('catalogue HTML read from assets', mainJava5.includes('getAssets().open("freetv.html")'));
check('no primary file:// catalogue load', !/if \(savedInstanceState == null\) \{\s*web\.loadUrl\("file:/.test(mainJava5));
check('embed URL has enablejsapi=1', youtubeEmbedUrl('9HJED2MFfLE').includes('enablejsapi=1'));
check('embed URL has origin param', youtubeEmbedUrl('9HJED2MFfLE').includes('origin=' + encodeURIComponent('https://freetv.app')));
check('embed URL is www.youtube.com (not nocookie)', youtubeEmbedUrl('9HJED2MFfLE').startsWith('https://www.youtube.com/embed/') && !youtubeEmbedUrl('9HJED2MFfLE').includes('nocookie'));
check('page referrer meta present', html.includes('<meta name="referrer" content="strict-origin-when-cross-origin">'));
check('iframe referrerpolicy set in JS', html.includes("setAttribute('referrerpolicy', 'strict-origin-when-cross-origin')"));
check('iframe allow includes picture-in-picture', html.includes("setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture')"));
check('iframe allowfullscreen set in JS', html.includes("setAttribute('allowfullscreen', '')"));
check('IFrame API script loaded', html.includes('https://www.youtube.com/iframe_api'));
check('IFrame API ready callback defined', html.includes('onYouTubeIframeAPIReady'));
check('IFrame API onError wired', html.includes('onError: onYtPlayerError'));
[101, 150, 151, 152, 153].forEach(c => check('embed error code handled: ' + c, isEmbedBlockedError(c) === true));
check('embed error 2 not in blocked list', isEmbedBlockedError(2) === false);
check('embed error string code coerced', isEmbedBlockedError('153') === true);
check('fallback panel exists', html.includes('id="ytFallback"') && html.includes('id="ytFallbackOpen"'));
check('fallback button Bengali label', html.includes('YouTube অ্যাপে খুলুন'));
check('fallback close button exists', html.includes('id="ytFallbackClose"'));
check('watch URL construction', youtubeWatchUrl('9HJED2MFfLE') === 'https://www.youtube.com/watch?v=9HJED2MFfLE');
check('fallback opens watch URL externally', html.includes('openExternal(youtubeWatchUrl(currentYtId))'));
check('player bar external button exists', html.includes('id="openYtExternal"'));
check('showYtFallback focuses open button', /function showYtFallback[\s\S]*?ytFallbackOpen'\)\.focus\(\)/.test(html));
// catalogue re-verified for v0.5
const oembed5 = JSON.parse(fs.readFileSync(__dirname + '/oembed-v0.5.json', 'utf8'));
check('v0.5 oEmbed results count matches catalogue', oembed5.length === YOUTUBE_MOVIES.length);
YOUTUBE_MOVIES.forEach((mv, i) => {
  const o = oembed5.find(x => x.videoId === mv.id);
  check(`v0.5 oEmbed[${i}] verified 200 + author + exact title`, !!o && o.status === 200 && o.author_name === mv.channel && o.title === mv.title);
});

console.log(fails ? `\n${fails} FAILURES` : '\nALL PASS');
process.exit(fails ? 1 : 0);
