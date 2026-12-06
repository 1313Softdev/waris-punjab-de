const Parser = require('rss-parser');
const crypto = require('crypto');
const db = require('../db/connection');

const parser = new Parser({
  headers: {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
  },
  customFields: {
    item: [
      ['yt:videoId', 'ytVideoId'],
      ['media:group', 'mediaGroup'],
      ['media:thumbnail', 'mediaThumbnail']
    ]
  },
  timeout: 8000
});

function stripHtml(html) {
  if (!html) return '';
  return html
    .replace(/<[^>]*>?/gm, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractYouTubeVideoId(url) {
  if (!url) return null;
  const patterns = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

async function resolveYouTubeFeedUrl(sourceUrl) {
  if (!sourceUrl) return null;
  if (sourceUrl.includes('feeds/videos.xml')) return sourceUrl;

  // Direct channel ID in URL
  const chMatch = sourceUrl.match(/youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{22})/);
  if (chMatch) {
    return `https://www.youtube.com/feeds/videos.xml?channel_id=${chMatch[1]}`;
  }

  // Playlist URL
  const plMatch = sourceUrl.match(/[?&]list=([a-zA-Z0-9_-]+)/);
  if (plMatch) {
    return `https://www.youtube.com/feeds/videos.xml?playlist_id=${plMatch[1]}`;
  }

  // Handle @username or /c/name or /user/name by fetching HTML metadata
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(sourceUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
      },
      signal: controller.signal
    });
    clearTimeout(timer);

    if (res.ok) {
      const html = await res.text();
      const idMatch =
        html.match(/"channelId":"(UC[a-zA-Z0-9_-]{22})"/) ||
        html.match(/<meta\s+itemprop="channelId"\s+content="(UC[a-zA-Z0-9_-]{22})"/i) ||
        html.match(/https:\/\/www\.youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{22})/);
      if (idMatch) {
        return `https://www.youtube.com/feeds/videos.xml?channel_id=${idMatch[1]}`;
      }
    }
  } catch (err) {
    // Network or sandbox restriction
  }

  return null;
}

function extractMetaTag(html, property) {
  const regex1 = new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']`, 'i');
  const regex2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${property}["']`, 'i');
  const m = html.match(regex1) || html.match(regex2);
  return m ? stripHtml(m[1]) : '';
}

function isLikelyRssUrl(url) {
  const lower = (url || '').toLowerCase();
  return (
    lower.includes('.xml') ||
    lower.includes('/rss') ||
    lower.includes('/feed') ||
    lower.includes('rss.app') ||
    lower.includes('fetchrss') ||
    lower.includes('rsshub') ||
    lower.includes('politepol')
  );
}

async function fetchOpenGraphMetadata(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
        'Accept-Language': 'en-US,en;q=0.9,pa;q=0.8'
      },
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const html = await res.text();
    const title = extractMetaTag(html, 'og:title') || extractMetaTag(html, 'twitter:title');
    const description = extractMetaTag(html, 'og:description') || extractMetaTag(html, 'description');
    const image = extractMetaTag(html, 'og:image');
    if (!title && !description) return null;
    return { title, description, image };
  } catch (err) {
    clearTimeout(timer);
    return null;
  }
}

function decodeJsonEscapedString(raw) {
  try {
    return JSON.parse('"' + raw + '"');
  } catch (e) {
    return raw.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\//g, '/');
  }
}

async function fetchFacebookPagePosts(pageUrl, maxPosts = 6) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(pageUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        'Accept-Language': 'en-US,en;q=0.9,pa;q=0.8'
      },
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) return { pageName: '', posts: [] };

    const html = await res.text();
    const pageName = extractMetaTag(html, 'og:title') || 'Facebook Page';

    // Extract clean page slug for matching permalinks
    const slugMatch = pageUrl.match(/facebook\.com\/([^/?#]+)/i);
    const slug = slugMatch ? slugMatch[1] : '';

    const messageRegex = /"message":\{"text":"((?:\\.|[^"\\])*)"/g;
    const seenTexts = new Set();
    const posts = [];
    let match;

    while ((match = messageRegex.exec(html)) !== null && posts.length < maxPosts) {
      const text = decodeJsonEscapedString(match[1]).trim();
      if (!text || text.length < 15 || seenTexts.has(text)) continue;
      seenTexts.add(text);

      // Inspect surrounding JSON chunk for permalink, timestamp, and image
      const chunkStart = Math.max(0, match.index - 3500);
      const chunkEnd = Math.min(html.length, match.index + 6000);
      const chunk = html.slice(chunkStart, chunkEnd);

      const urlRegex = slug
        ? new RegExp(`https:\\\\/\\\\/www\\.facebook\\.com\\\\/${slug}\\\\/(?:posts|videos|photos|reel)\\\\/[^"\\\\]+`, 'i')
        : /https:\\\/\\\/www\.facebook\.com\\\/[^"\\]+\/(?:posts|videos|photos|reel)\/[^"\\]+/i;
      const urlMatch = chunk.match(urlRegex) || chunk.match(/https:\\\/\\\/www\.facebook\.com\\\/permalink\.php\?[^"\\]+/i);
      const postUrl = urlMatch ? urlMatch[0].replace(/\\\//g, '/') : pageUrl;

      const timeMatch = chunk.match(/"(?:creation_time|publish_time)":(\d{10})/);
      const publishedAt = timeMatch ? new Date(parseInt(timeMatch[1], 10) * 1000).toISOString() : new Date().toISOString();

      // Build clean title from first line or first ~85 chars
      const firstLine = text.split('\n').find(l => l.trim().length > 0) || text;
      const title = firstLine.length > 90 ? firstLine.slice(0, 87).trim() + '...' : firstLine.trim();

      const hash = crypto.createHash('md5').update(text.slice(0, 120)).digest('hex').slice(0, 16);

      posts.push({
        external_id: `fb_${hash}`,
        title,
        content: text,
        source_url: postUrl,
        published_at: publishedAt
      });
    }

    return { pageName, posts };
  } catch (err) {
    clearTimeout(timer);
    return { pageName: '', posts: [] };
  }
}

async function syncSingleSource(source) {
  if (!source || !source.is_active) {
    return { sourceId: source?.id, added: 0, status: 'Paused' };
  }

  const platform = source.platform;
  const targetStatus = source.auto_publish ? 'published' : 'draft';
  let addedCount = 0;
  let resolvedFeedUrl = source.resolved_feed_url || null;
  let statusMsg = '';

  try {
    // 1. YOUTUBE SYNC
    if (platform === 'youtube') {
      const directVideoId = extractYouTubeVideoId(source.source_url);
      if (directVideoId && !source.source_url.includes('list=')) {
        // Single YouTube video URL fed by admin
        const og = await fetchOpenGraphMetadata(source.source_url);
        const extId = `yt_${directVideoId}`;
        const existingPosts = await db.getBlogPosts({ status: 'all', limit: 200 });
        if (!existingPosts.some(p => p.external_id === extId)) {
          await db.createBlogPost({
            title: og?.title || `YouTube Update — ${source.label}`,
            content: og?.description || `Watch the latest official video update from ${source.label}.`,
            source_platform: 'youtube',
            source_url: source.source_url,
            external_id: extId,
            media_url: `https://i.ytimg.com/vi/${directVideoId}/hqdefault.jpg`,
            embed_url: `https://www.youtube.com/embed/${directVideoId}`,
            author: source.label || 'YouTube Official',
            category: 'YouTube Video',
            status: targetStatus
          });
          addedCount++;
        }
        statusMsg = `Synced YouTube video (${addedCount} new)`;
      } else {
        // Channel or Playlist RSS feed
        if (!resolvedFeedUrl) {
          resolvedFeedUrl = await resolveYouTubeFeedUrl(source.source_url);
        }
        if (resolvedFeedUrl) {
          const feed = await parser.parseURL(resolvedFeedUrl);
          const existingPosts = await db.getBlogPosts({ status: 'all', limit: 200 });
          const existingExtIds = new Set(existingPosts.map(p => p.external_id));

          for (const item of (feed.items || []).slice(0, 6)) {
            const videoId = item.ytVideoId || extractYouTubeVideoId(item.link);
            const extId = `yt_${videoId || item.guid || item.link}`;
            if (!existingExtIds.has(extId)) {
              const rawDesc = item.mediaGroup?.['media:description']?.[0] || item.contentSnippet || item.content || '';
              await db.createBlogPost({
                title: item.title || 'YouTube Channel Update',
                content: stripHtml(rawDesc) || `Watch video from ${source.label}: ${item.link}`,
                source_platform: 'youtube',
                source_url: item.link || source.source_url,
                external_id: extId,
                media_url: videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null,
                embed_url: videoId ? `https://www.youtube.com/embed/${videoId}` : null,
                author: feed.title || source.label || 'YouTube Channel',
                category: 'YouTube Video',
                status: targetStatus,
                published_at: item.pubDate ? new Date(item.pubDate).toISOString() : new Date().toISOString()
              });
              existingExtIds.add(extId);
              addedCount++;
            }
          }
          statusMsg = `Synced ${addedCount} new video(s) from YouTube RSS`;
        } else {
          statusMsg = 'Saved YouTube link (Use /channel/UC... or RSS URL if handle lookup is blocked)';
        }
      }
    }

    // 2. FACEBOOK & INSTAGRAM SYNC
    else if (platform === 'facebook' || platform === 'instagram') {
      const feedUrl = isLikelyRssUrl(source.source_url)
        ? source.source_url
        : (resolvedFeedUrl && isLikelyRssUrl(resolvedFeedUrl) ? resolvedFeedUrl : null);

      if (feedUrl) {
        resolvedFeedUrl = feedUrl;
        const feed = await parser.parseURL(feedUrl);
        const existingPosts = await db.getBlogPosts({ status: 'all', limit: 200 });
        const existingExtIds = new Set(existingPosts.map(p => p.external_id));

        for (const item of (feed.items || []).slice(0, 6)) {
          const extId = `${platform}_${item.guid || item.link}`;
          if (!existingExtIds.has(extId)) {
            const imgMatch = (item.content || '').match(/<img[^>]+src=["']([^"']+)["']/i);
            await db.createBlogPost({
              title: item.title || `${platform === 'facebook' ? 'Facebook' : 'Instagram'} Update`,
              content: stripHtml(item.contentSnippet || item.content || item.title || ''),
              source_platform: platform,
              source_url: item.link || source.source_url,
              external_id: extId,
              media_url: item.enclosure?.url || (imgMatch ? imgMatch[1] : null),
              author: source.label || (platform === 'facebook' ? 'Facebook Official' : 'Instagram Official'),
              category: platform === 'facebook' ? 'Facebook Post' : 'Instagram Post',
              status: targetStatus,
              published_at: item.pubDate ? new Date(item.pubDate).toISOString() : new Date().toISOString()
            });
            existingExtIds.add(extId);
            addedCount++;
          }
        }
        statusMsg = `Synced ${addedCount} new post(s) from ${platform} feed`;
      } else if (platform === 'facebook') {
        // Direct Facebook Page or Post URL: extract real posts automatically
        const { pageName, posts: fbPosts } = await fetchFacebookPagePosts(source.source_url, 6);
        const existingPosts = await db.getBlogPosts({ status: 'all', limit: 200 });
        const existingExtIds = new Set(existingPosts.map(p => p.external_id));

        if (fbPosts.length > 0) {
          for (const fbPost of fbPosts) {
            if (!existingExtIds.has(fbPost.external_id)) {
              await db.createBlogPost({
                title: fbPost.title,
                content: fbPost.content,
                source_platform: 'facebook',
                source_url: fbPost.source_url,
                external_id: fbPost.external_id,
                author: pageName || source.label || 'Facebook Official',
                category: 'Facebook Post',
                status: targetStatus,
                published_at: fbPost.published_at
              });
              existingExtIds.add(fbPost.external_id);
              addedCount++;
            }
          }
          statusMsg = addedCount > 0
            ? `Auto-synced ${addedCount} new Facebook post(s)`
            : `Up to date (${fbPosts.length} latest Facebook posts synced)`;
        } else {
          // Fallback to OpenGraph if single post or blocked
          const og = await fetchOpenGraphMetadata(source.source_url);
          const isSpecificPost = /\/(p|reel|reels|posts|videos|watch|photo)\b/i.test(source.source_url);
          const extId = `fb_url_${Buffer.from(source.source_url).toString('base64').slice(0, 48)}`;
          if ((og || isSpecificPost) && !existingExtIds.has(extId)) {
            await db.createBlogPost({
              title: og?.title || `${source.label || 'Facebook'} — Latest Update`,
              content: og?.description || `Official Facebook update from ${source.source_url}.`,
              source_platform: 'facebook',
              source_url: source.source_url,
              external_id: extId,
              media_url: og?.image || null,
              author: source.label || 'Facebook Official',
              category: 'Facebook Post',
              status: targetStatus
            });
            addedCount++;
            statusMsg = `Published Facebook update (${addedCount} new)`;
          } else {
            statusMsg = existingExtIds.has(extId)
              ? 'Up to date (already published)'
              : 'Link saved (Waiting for public posts or RSS feed)';
          }
        }
      } else {
        // Direct Instagram Page or Post URL: try OpenGraph fetch
        const og = await fetchOpenGraphMetadata(source.source_url);
        const isSpecificPost = /\/(p|reel|reels|posts|videos|watch|photo)\b/i.test(source.source_url);
        const extId = `${platform}_url_${Buffer.from(source.source_url).toString('base64').slice(0, 48)}`;
        const existingPosts = await db.getBlogPosts({ status: 'all', limit: 200 });

        if ((og || isSpecificPost) && !existingPosts.some(p => p.external_id === extId)) {
          await db.createBlogPost({
            title: og?.title || `${source.label || 'Instagram'} — Latest Update`,
            content: og?.description || `Official ${platform} update shared from ${source.source_url}. Click "View Original" to interact directly on ${platform}.`,
            source_platform: platform,
            source_url: source.source_url,
            external_id: extId,
            media_url: og?.image || null,
            author: source.label || 'Instagram Official',
            category: 'Instagram Post',
            status: targetStatus
          });
          addedCount++;
          statusMsg = og
            ? `Published ${platform} update (${addedCount} new)`
            : `Linked ${platform} post (${addedCount} new)`;
        } else if (existingPosts.some(p => p.external_id === extId)) {
          statusMsg = `Up to date (already published)`;
        } else {
          statusMsg = `Link saved! Note: ${platform} blocks direct profile scraping; paste a post URL or RSS feed URL for continuous auto-pull.`;
        }
      }
    }
  } catch (err) {
    statusMsg = `Sync notice: ${err.message}`;
  }

  await db.updateSocialSource(source.id, {
    resolved_feed_url: resolvedFeedUrl,
    last_status: statusMsg,
    last_synced_at: new Date().toISOString()
  });

  return { sourceId: source.id, platform, added: addedCount, status: statusMsg };
}

async function syncAllSocialSources() {
  let sources = await db.getSocialSources({ activeOnly: false });
  if (sources.length === 0) {
    // Seed default official Akali Dal Waris Punjab De Facebook page so it auto-syncs immediately
    await db.upsertSocialSource({
      platform: 'facebook',
      label: 'Akali Dal Waris Punjab De (Official FB)',
      source_url: 'https://www.facebook.com/officialadwpd',
      auto_publish: true,
      is_active: true,
      last_status: 'Initializing...'
    });
  }

  sources = await db.getSocialSources({ activeOnly: true });
  const results = [];
  let totalAdded = 0;

  for (const src of sources) {
    const res = await syncSingleSource(src);
    results.push(res);
    totalAdded += res.added || 0;
  }

  return { totalSources: sources.length, totalAdded, results };
}

function startBlogSyncCron(intervalMinutes = 15, onUpdate = null) {
  const runSync = async () => {
    try {
      const summary = await syncAllSocialSources();
      if (summary.totalAdded > 0 && typeof onUpdate === 'function') {
        onUpdate(summary);
      }
    } catch (err) {
      // silent background error
    }
  };

  setTimeout(runSync, 5000);
  setInterval(runSync, intervalMinutes * 60 * 1000);
}

module.exports = {
  syncSingleSource,
  syncAllSocialSources,
  startBlogSyncCron,
  extractYouTubeVideoId
};
