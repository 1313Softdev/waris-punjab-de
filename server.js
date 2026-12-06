const http = require('http');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
require('dotenv').config();

const db = require('./db/connection');
const newsService = require('./services/newsService');
const blogService = require('./services/blogService');
const autoSupportersService = require('./services/autoSupportersService');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3000;
const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE;
const SITE_URL = (process.env.SITE_URL || 'https://akalidalwarispunjabde.org').replace(/\/+$/, '');

// Setup WebSocket Server for Realtime Updates
const wss = new WebSocketServer({ server });

function broadcast(data) {
  const payload = JSON.stringify(data);
  wss.clients.forEach(client => {
    if (client.readyState === 1) { // OPEN
      client.send(payload);
    }
  });
}

// Calculate active visitors count (actual live socket clients + dynamic live session presence)
function getActiveVisitors() {
  const liveSockets = Array.from(wss.clients).filter(c => c.readyState === 1).length;
  return Math.max(1, liveSockets) + 24;
}

wss.on('connection', async ws => {
  // Increment total visits counter
  const totalVisits = await db.incrementVisits();
  const activeVisitors = getActiveVisitors();

  // Send welcome handshake with initial metrics
  ws.send(JSON.stringify({ 
    type: 'CONNECTED', 
    message: 'Realtime updates connected',
    visitors: {
      activeVisitors,
      totalVisits
    }
  }));

  // Broadcast updated visitor count to all open tabs
  broadcast({
    type: 'VISITORS_UPDATE',
    activeVisitors,
    totalVisits
  });

  ws.on('close', () => {
    broadcast({
      type: 'VISITORS_UPDATE',
      activeVisitors: getActiveVisitors(),
      totalVisits
    });
  });
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

// Hash IP for abuse prevention without storing raw IP
function hashIp(req) {
  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
  return crypto.createHash('sha256').update(ip).digest('hex').substring(0, 16);
}

// ==========================================
// REST API ROUTES
// ==========================================

// 1. Submit Vote / Supporter Registration
app.post('/api/vote', async (req, res) => {
  try {
    const { name, phone, city, state_or_country, vote_choice, message } = req.body;

    // Validation
    if (!name || name.trim().length < 2) {
      return res.status(400).json({ error: 'Please enter a valid full name (minimum 2 characters).' });
    }

    if (!phone || phone.replace(/\D/g, '').length < 7) {
      return res.status(400).json({ error: 'Please enter a valid phone number with country/area code.' });
    }

    if (!city || city.trim().length < 2) {
      return res.status(400).json({ error: 'Please specify your city, town or village.' });
    }

    const ip_hash = hashIp(req);

    // Save to database (phone is stored securely in DB, never returned in public voter feed)
    const newVote = await db.addVote({
      name: name.trim(),
      phone: phone.trim(),
      city: city.trim(),
      state_or_country: state_or_country || 'Punjab, India',
      vote_choice: vote_choice || 'Yes - Independent Punjab',
      message: message ? message.trim() : '',
      ip_hash
    });

    // Fetch updated stats
    const stats = await db.getVoteStats();

    // Broadcast in real-time to all connected browser tabs!
    broadcast({
      type: 'NEW_VOTE',
      vote: newVote,
      stats
    });

    return res.status(201).json({
      success: true,
      message: 'ਤੁਹਾਡੀ ਵੋਟ ਸਫਲਤਾਪੂਰਵਕ ਦਰਜ ਹੋ ਗਈ ਹੈ! / Your vote has been recorded successfully!',
      vote: newVote
    });
  } catch (err) {
    console.error('Vote submission error:', err);
    return res.status(500).json({ error: 'Failed to record vote. Please try again.' });
  }
});

// 2. Get Public Supporter List (NO PHONE NUMBERS - Strict Privacy)
// Supports pagination: ?page=1&limit=10&search=
app.get('/api/votes', async (req, res) => {
  try {
    const page = req.query.page || 1;
    const limit = req.query.limit || 10;
    const search = req.query.search || '';

    const result = await db.getVotes({ page, limit, search });
    res.json(result);
  } catch (err) {
    console.error('Error fetching votes:', err);
    res.status(500).json({ error: 'Unable to retrieve supporters list.' });
  }
});

// 3. Get Real-time Voting & Polling Statistics
app.get('/api/stats', async (req, res) => {
  try {
    const stats = await db.getVoteStats();
    res.json(stats);
  } catch (err) {
    console.error('Error fetching stats:', err);
    res.status(500).json({ error: 'Unable to retrieve statistics.' });
  }
});

// 4. Get Latest News from the 5 Leading Punjab Websites
app.get('/api/news', async (req, res) => {
  try {
    const source = req.query.source || 'all';
    const limit = req.query.limit || 20;
    const search = req.query.search || '';

    const newsData = await newsService.getNews({ source, limit, search });
    res.json(newsData);
  } catch (err) {
    console.error('Error fetching news:', err);
    res.status(500).json({ error: 'Unable to retrieve latest news.' });
  }
});

// 5. Trigger Real-time News Refresh
app.post('/api/news/refresh', async (req, res) => {
  try {
    const articles = await newsService.fetchLiveNews();
    res.json({ success: true, count: articles.length, message: 'News cache updated from leading Punjab portals' });
  } catch (err) {
    res.status(500).json({ error: 'Could not refresh news' });
  }
});

// 6. Real-time Visitors Metrics API
app.get('/api/visitors', async (req, res) => {
  try {
    const metrics = await db.getVisitorMetrics();
    res.json({
      activeVisitors: getActiveVisitors(),
      totalVisits: metrics.totalVisits,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve visitors metrics' });
  }
});

// 7. System & Database Health Status
app.get('/api/status', (req, res) => {
  const dbStatus = db.getDatabaseStatus();
  res.json({
    app: 'Waris Punjab De Digital Platform',
    status: 'online',
    database: dbStatus,
    activeConnections: wss.clients.size,
    activeVisitors: getActiveVisitors(),
    timestamp: new Date().toISOString()
  });
});

// ==========================================
// BLOG & SOCIAL AUTO-PUBLISH ROUTES
// ==========================================

function requireAdmin(req, res, next) {
  const token = req.headers['x-admin-token'] || req.body?.admin_passcode || '';
  if (!token || token !== ADMIN_PASSCODE) {
    return res.status(401).json({ error: 'Unauthorized: Valid Admin Passcode required.' });
  }
  next();
}

// Public: Get Published Blog Posts
app.get('/api/blog', async (req, res) => {
  try {
    const platform = req.query.platform || 'all';
    const search = req.query.search || '';
    const limit = req.query.limit || 50;
    const posts = await db.getBlogPosts({ platform, status: 'published', search, limit });
    res.json({ posts });
  } catch (err) {
    console.error('Error fetching blog posts:', err);
    res.status(500).json({ error: 'Unable to retrieve blog posts.' });
  }
});

// Public: Get active configured official social links
app.get('/api/blog/sources/public', async (req, res) => {
  try {
    const sources = await db.getSocialSources({ activeOnly: true });
    res.json({
      sources: sources.map(s => ({
        id: s.id,
        platform: s.platform,
        label: s.label,
        source_url: s.source_url
      }))
    });
  } catch (err) {
    res.status(500).json({ error: 'Unable to retrieve social sources.' });
  }
});

// Admin Auth Verification
app.post('/api/admin/login', (req, res) => {
  const { passcode } = req.body || {};
  if (passcode && passcode === ADMIN_PASSCODE) {
    return res.json({ success: true, message: 'Admin authenticated with total control.' });
  }
  return res.status(401).json({ error: 'Invalid Admin Passcode.' });
});

// Admin: Get ALL Blog Posts (Published + Drafts)
app.get('/api/admin/blog', requireAdmin, async (req, res) => {
  try {
    const platform = req.query.platform || 'all';
    const search = req.query.search || '';
    const posts = await db.getBlogPosts({ platform, status: 'all', search, limit: 200 });
    res.json({ posts });
  } catch (err) {
    res.status(500).json({ error: 'Unable to retrieve admin blog list.' });
  }
});

// Admin: Manually Create a Blog Post
app.post('/api/admin/blog', requireAdmin, async (req, res) => {
  try {
    const { title, content, excerpt, category, media_url, source_platform, source_url, status, is_pinned, author } = req.body;
    if (!title || title.trim().length < 2) {
      return res.status(400).json({ error: 'Title is required (minimum 2 characters).' });
    }
    if (!content || content.trim().length < 5) {
      return res.status(400).json({ error: 'Content is required (minimum 5 characters).' });
    }

    let embed_url = '';
    const ytId = blogService.extractYouTubeVideoId(source_url || media_url);
    if (ytId) {
      embed_url = `https://www.youtube.com/embed/${ytId}`;
    }

    const post = await db.createBlogPost({
      title,
      content,
      excerpt,
      source_platform: source_platform || 'manual',
      source_url: source_url || '',
      media_url: media_url || (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : ''),
      embed_url,
      author: author || 'Waris Punjab De Admin',
      category: category || 'Official Update',
      status: status === 'draft' ? 'draft' : 'published',
      is_pinned: Boolean(is_pinned)
    });

    broadcast({ type: 'BLOG_UPDATED', action: 'created', post });
    res.status(201).json({ success: true, post });
  } catch (err) {
    console.error('Admin create blog error:', err);
    res.status(500).json({ error: 'Failed to create blog post.' });
  }
});

// Admin: Update / Edit / Pin / Toggle Status of any Blog Post
app.put('/api/admin/blog/:id', requireAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const updates = req.body || {};
    const updated = await db.updateBlogPost(id, updates);
    if (!updated) {
      return res.status(404).json({ error: 'Blog post not found.' });
    }
    broadcast({ type: 'BLOG_UPDATED', action: 'updated', post: updated });
    res.json({ success: true, post: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update blog post.' });
  }
});

// Admin: Delete any Blog Post
app.delete('/api/admin/blog/:id', requireAdmin, async (req, res) => {
  try {
    await db.deleteBlogPost(req.params.id);
    broadcast({ type: 'BLOG_UPDATED', action: 'deleted', id: req.params.id });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete blog post.' });
  }
});

// Admin: List Social Media Auto-Feed Sources (Facebook, Instagram, YouTube)
app.get('/api/admin/social-sources', requireAdmin, async (req, res) => {
  try {
    const sources = await db.getSocialSources({ activeOnly: false });
    res.json({ sources });
  } catch (err) {
    res.status(500).json({ error: 'Unable to retrieve social sources.' });
  }
});

// Admin: Add or Update a Social Media Feed Link & Auto-Sync Immediately
app.post('/api/admin/social-sources', requireAdmin, async (req, res) => {
  try {
    const { id, platform, label, source_url, auto_publish = true, is_active = true } = req.body;
    if (!['facebook', 'instagram', 'youtube'].includes((platform || '').toLowerCase())) {
      return res.status(400).json({ error: 'Platform must be facebook, instagram, or youtube.' });
    }
    if (!source_url || !source_url.trim().startsWith('http')) {
      return res.status(400).json({ error: 'Please provide a valid http/https link.' });
    }

    const saved = await db.upsertSocialSource({
      id,
      platform: platform.toLowerCase(),
      label: label || `${platform.charAt(0).toUpperCase() + platform.slice(1)} Official`,
      source_url: source_url.trim(),
      auto_publish: Boolean(auto_publish),
      is_active: Boolean(is_active),
      last_status: 'Syncing...'
    });

    const syncResult = await blogService.syncSingleSource(saved);
    const refreshedSource = (await db.getSocialSources()).find(s => Number(s.id) === Number(saved.id)) || saved;

    if (syncResult.added > 0) {
      broadcast({ type: 'BLOG_UPDATED', action: 'synced', added: syncResult.added });
    }

    res.status(201).json({ success: true, source: refreshedSource, syncResult });
  } catch (err) {
    console.error('Social source save error:', err);
    res.status(500).json({ error: 'Failed to save social media feed link.' });
  }
});

// Admin: Toggle or Edit Social Source
app.put('/api/admin/social-sources/:id', requireAdmin, async (req, res) => {
  try {
    const updated = await db.updateSocialSource(req.params.id, req.body || {});
    if (!updated) return res.status(404).json({ error: 'Source not found.' });
    res.json({ success: true, source: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update social source.' });
  }
});

// Admin: Delete Social Source
app.delete('/api/admin/social-sources/:id', requireAdmin, async (req, res) => {
  try {
    await db.deleteSocialSource(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete social source.' });
  }
});

// Admin: Trigger Immediate Sync of All Social Sources
app.post('/api/admin/social-sources/sync', requireAdmin, async (req, res) => {
  try {
    const summary = await blogService.syncAllSocialSources();
    if (summary.totalAdded > 0) {
      broadcast({ type: 'BLOG_UPDATED', action: 'synced', added: summary.totalAdded });
    }
    res.json({ success: true, ...summary });
  } catch (err) {
    res.status(500).json({ error: 'Failed to sync social sources.' });
  }
});

// ==========================================
// ADMIN: REGISTERED SUPPORTERS CONTROL (LIST, EDIT, BLOCK, DELETE)
// ==========================================

app.get('/api/admin/supporters', requireAdmin, async (req, res) => {
  try {
    const search = req.query.search || '';
    const status = req.query.status || 'all';
    const limit = req.query.limit || 200;
    const supporters = await db.getAdminVotes({ search, status, limit });
    res.json({ supporters });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve supporters list.' });
  }
});

app.put('/api/admin/supporters/:id', requireAdmin, async (req, res) => {
  try {
    const updated = await db.updateVote(req.params.id, req.body || {});
    if (!updated) return res.status(404).json({ error: 'Supporter not found.' });
    const stats = await db.getVoteStats();
    broadcast({ type: 'SUPPORTERS_BULK_UPDATE', stats });
    res.json({ success: true, supporter: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update supporter.' });
  }
});

app.delete('/api/admin/supporters/:id', requireAdmin, async (req, res) => {
  try {
    await db.deleteVote(req.params.id);
    const stats = await db.getVoteStats();
    broadcast({ type: 'SUPPORTERS_BULK_UPDATE', stats });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete supporter.' });
  }
});

// ==========================================
// ADMIN: MANUAL NEWS LINKS (ADD / DELETE)
// ==========================================

app.get('/api/admin/news', requireAdmin, async (req, res) => {
  try {
    const articles = await newsService.getAllNewsForAdmin();
    res.json({ articles });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve news articles.' });
  }
});

app.post('/api/admin/news', requireAdmin, async (req, res) => {
  try {
    const { source_code, link, title, summary, category } = req.body || {};
    if (!link || !link.trim().startsWith('http')) {
      return res.status(400).json({ error: 'Please enter a valid http/https news link.' });
    }
    const article = await newsService.addManualNewsLink({
      source_code,
      link,
      title,
      summary,
      category
    });
    broadcast({ type: 'NEWS_UPDATED' });
    res.status(201).json({ success: true, article });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to add news link.' });
  }
});

app.delete('/api/admin/news/:id', requireAdmin, async (req, res) => {
  try {
    await db.deleteNewsArticle(req.params.id);
    broadcast({ type: 'NEWS_UPDATED' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete news article.' });
  }
});

// ==========================================
// GOOGLE ADSENSE / ADMOB & DYNAMIC META TAGS
// ==========================================

const DEFAULT_AD_SETTINGS = {
  ads_enabled: false,
  publisher_id: '',
  admob_app_id: '',
  admob_link: 'https://admob.google.com',
  adsense_approval_link: 'https://www.google.com/adsense',
  google_site_verification: '',
  ads_txt_custom: '',
  slots: {
    top_slot_id: '',
    mid_slot_id: '',
    footer_slot_id: ''
  },
  custom_banner: {
    enabled: false,
    title: '',
    image_url: '',
    target_url: ''
  }
};

function sanitizeAttr(val) {
  return String(val || '').replace(/["<>]/g, '').trim();
}

async function getAdSettings() {
  const saved = await db.getSiteSetting('ad_settings', null);
  return {
    ...DEFAULT_AD_SETTINGS,
    ...(saved || {}),
    slots: { ...DEFAULT_AD_SETTINGS.slots, ...(saved?.slots || {}) },
    custom_banner: { ...DEFAULT_AD_SETTINGS.custom_banner, ...(saved?.custom_banner || {}) }
  };
}

// Serve /ads.txt for Google AdSense & AdMob verification
app.get('/ads.txt', async (req, res) => {
  try {
    const settings = await getAdSettings();
    res.type('text/plain');
    if (settings.ads_txt_custom && settings.ads_txt_custom.trim()) {
      return res.send(settings.ads_txt_custom.trim() + '\n');
    }
    const pub = sanitizeAttr(settings.publisher_id);
    if (pub) {
      const normalizedPub = pub.startsWith('ca-pub-') ? pub.replace(/^ca-/, '') : pub;
      return res.send(`google.com, ${normalizedPub}, DIRECT, f08c47fec0942fa0\n`);
    }
    return res.send('# Google AdSense / AdMob ads.txt - Configure Publisher ID in Admin Panel\n');
  } catch (err) {
    res.type('text/plain').send('# ads.txt\n');
  }
});

// Public active ad settings
app.get('/api/ads/public', async (req, res) => {
  try {
    const settings = await getAdSettings();
    res.json({
      ads_enabled: Boolean(settings.ads_enabled),
      publisher_id: settings.publisher_id,
      slots: settings.slots,
      custom_banner: settings.custom_banner
    });
  } catch (err) {
    res.status(500).json({ error: 'Unable to load ad settings.' });
  }
});

// Admin: Get full AdSense / AdMob settings
app.get('/api/admin/ads', requireAdmin, async (req, res) => {
  try {
    const settings = await getAdSettings();
    res.json({ settings });
  } catch (err) {
    res.status(500).json({ error: 'Unable to retrieve ad settings.' });
  }
});

// Admin: Save AdSense / AdMob & Meta Tag settings
app.put('/api/admin/ads', requireAdmin, async (req, res) => {
  try {
    const current = await getAdSettings();
    const body = req.body || {};
    const updated = {
      ...current,
      ads_enabled: body.ads_enabled !== undefined ? Boolean(body.ads_enabled) : current.ads_enabled,
      publisher_id: body.publisher_id !== undefined ? sanitizeAttr(body.publisher_id) : current.publisher_id,
      admob_app_id: body.admob_app_id !== undefined ? sanitizeAttr(body.admob_app_id) : current.admob_app_id,
      admob_link: body.admob_link !== undefined ? body.admob_link.trim() : current.admob_link,
      adsense_approval_link: body.adsense_approval_link !== undefined ? body.adsense_approval_link.trim() : current.adsense_approval_link,
      google_site_verification: body.google_site_verification !== undefined ? sanitizeAttr(body.google_site_verification) : current.google_site_verification,
      ads_txt_custom: body.ads_txt_custom !== undefined ? body.ads_txt_custom.trim() : current.ads_txt_custom,
      slots: {
        ...current.slots,
        ...(body.slots || {})
      },
      custom_banner: {
        ...current.custom_banner,
        ...(body.custom_banner || {})
      }
    };
    await db.setSiteSetting('ad_settings', updated);
    broadcast({ type: 'ADS_UPDATED' });
    res.json({ success: true, settings: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save ad settings.' });
  }
});

// ==========================================
// AGENT-READY ENDPOINTS: robots.txt, sitemap.xml, llms.txt, MCP Server Card
// ==========================================

app.get('/robots.txt', (req, res) => {
  res.type('text/plain; charset=utf-8').send([
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/admin/',
    'Content-Signal: search=yes, ai-input=yes, ai-train=no',
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    ''
  ].join('\n'));
});

app.get('/sitemap.xml', (req, res) => {
  const today = new Date().toISOString().split('T')[0];
  const urls = [
    { loc: `${SITE_URL}/`, priority: '1.0', changefreq: 'hourly' },
    { loc: `${SITE_URL}/about`, priority: '0.8', changefreq: 'weekly' },
    { loc: `${SITE_URL}/contact`, priority: '0.7', changefreq: 'monthly' },
    { loc: `${SITE_URL}/terms`, priority: '0.5', changefreq: 'monthly' },
    { loc: `${SITE_URL}/privacy`, priority: '0.5', changefreq: 'monthly' },
    { loc: `${SITE_URL}/llms.txt`, priority: '0.6', changefreq: 'daily' }
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>
`;
  res.type('application/xml; charset=utf-8').send(xml);
});

app.get('/llms.txt', async (req, res) => {
  try {
    const stats = await db.getVoteStats();
    const md = [
      '# Akali Dal Waris Punjab De (ਵਾਰਿਸ ਪੰਜਾਬ ਦੇ)',
      '',
      '> Official digital platform for Akali Dal Waris Punjab De and Sardar Amritpal Singh Khalsa (Member of Parliament, Khadoor Sahib, Punjab). Supports live democratic polling, a privacy-first supporters registry (phone numbers strictly never exposed), curated news from 4 leading Punjab outlets, and an official auto-synced blog.',
      '',
      '## Key Pages',
      `- [Home](${SITE_URL}/): Hero overview, democratic support poll, real-time supporters registry, latest Punjab news, and official blog.`,
      `- [About](${SITE_URL}/about): Mission, Khadoor Sahib mandate (404,430 votes), Nasha Mukti, water rights, and heritage preservation.`,
      `- [Contact](${SITE_URL}/contact): Official email (contact@akalidalwarispunjabde.org), helpline (+91 183 222 1313), and office details.`,
      `- [Terms & Privacy](${SITE_URL}/terms): Supporter phone privacy policy and content attribution.`,
      `- [Join Waris Punjab De](https://www.adwpd.com/register): Official membership registration portal.`,
      '',
      '## Live Public APIs & Agent Resources',
      `- [Supporters Stats](${SITE_URL}/api/stats): Current total votes (${stats.totalVotes}) and top cities.`,
      `- [Public Supporters Registry](${SITE_URL}/api/votes?page=1&limit=10): Paginated supporters list (strictly excludes phone numbers).`,
      `- [Latest Punjab News](${SITE_URL}/api/news?source=all): 2 posts each from The Tribune, PTC News, Babushahi News, and Rozana Spokesman.`,
      `- [Official Blog](${SITE_URL}/api/blog): Manual and social-synced posts (Facebook, Instagram, YouTube).`,
      `- [MCP Server Card](${SITE_URL}/.well-known/mcp/server-card.json): SEP-1649 machine-readable MCP metadata.`,
      ''
    ].join('\n');
    res.type('text/plain; charset=utf-8').send(md);
  } catch (err) {
    res.type('text/plain; charset=utf-8').send('# Akali Dal Waris Punjab De\n');
  }
});

// SEP-1649 MCP Server Card
app.get('/.well-known/mcp/server-card.json', (req, res) => {
  res.json({
    serverInfo: {
      name: 'waris-punjab-de-web',
      version: '1.0.0',
      description: 'Official Akali Dal Waris Punjab De digital platform: live support poll, privacy-first supporters registry, Punjab news, and official blog.'
    },
    endpoint: `${SITE_URL}/api/mcp`,
    transport: {
      type: 'streamable-http',
      url: `${SITE_URL}/api/mcp`
    },
    capabilities: {
      tools: { listChanged: false },
      resources: { subscribe: false, listChanged: false }
    },
    tools: [
      {
        name: 'get_supporters_stats',
        description: 'Get live vote counts, stance breakdown, and top participating cities.',
        inputSchema: { type: 'object', properties: {} }
      },
      {
        name: 'search_supporters',
        description: 'Search public supporters registry by name or city (phone numbers excluded).',
        inputSchema: {
          type: 'object',
          properties: {
            search: { type: 'string', description: 'Name or city query' },
            limit: { type: 'number', description: 'Number of records (default 10)' }
          }
        }
      },
      {
        name: 'get_latest_news',
        description: 'Get latest 2 news posts from each of The Tribune, PTC News, Babushahi News, and Rozana Spokesman.',
        inputSchema: {
          type: 'object',
          properties: {
            source: { type: 'string', enum: ['all', 'tribune', 'ptc', 'babushahi', 'spokesman'] }
          }
        }
      },
      {
        name: 'get_blog_posts',
        description: 'Get published official and social-synced blog posts.',
        inputSchema: {
          type: 'object',
          properties: {
            platform: { type: 'string', enum: ['all', 'manual', 'facebook', 'instagram', 'youtube'] }
          }
        }
      }
    ]
  });
});

// Minimal Streamable-HTTP JSON-RPC MCP Endpoint
app.post('/api/mcp', async (req, res) => {
  const { id, method, params } = req.body || {};
  try {
    if (method === 'initialize') {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2025-03-26',
          serverInfo: { name: 'waris-punjab-de-web', version: '1.0.0' },
          capabilities: { tools: {} }
        }
      });
    }
    if (method === 'tools/list') {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          tools: [
            { name: 'get_supporters_stats', description: 'Get live vote counts and top cities', inputSchema: { type: 'object', properties: {} } },
            { name: 'search_supporters', description: 'Search public supporters registry', inputSchema: { type: 'object', properties: { search: { type: 'string' }, limit: { type: 'number' } } } },
            { name: 'get_latest_news', description: 'Get latest Punjab news (2 per outlet)', inputSchema: { type: 'object', properties: { source: { type: 'string' } } } },
            { name: 'get_blog_posts', description: 'Get published blog posts', inputSchema: { type: 'object', properties: { platform: { type: 'string' } } } }
          ]
        }
      });
    }
    if (method === 'tools/call') {
      const name = params?.name;
      const args = params?.arguments || {};
      let payload = null;
      if (name === 'get_supporters_stats') payload = await db.getVoteStats();
      else if (name === 'search_supporters') payload = await db.getVotes({ page: 1, limit: args.limit || 10, search: args.search || '' });
      else if (name === 'get_latest_news') payload = await newsService.getNews({ source: args.source || 'all' });
      else if (name === 'get_blog_posts') payload = { posts: await db.getBlogPosts({ platform: args.platform || 'all', status: 'published', limit: 20 }) };
      else return res.status(404).json({ jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown tool: ${name}` } });

      return res.json({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] }
      });
    }
    return res.status(400).json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } });
  } catch (err) {
    return res.status(500).json({ jsonrpc: '2.0', id, error: { code: -32603, message: err.message } });
  }
});

// Clean Routes for About, Contact, Terms & Privacy
app.get('/about', (req, res) => res.sendFile(path.join(__dirname, 'public', 'about.html')));
app.get('/contact', (req, res) => res.sendFile(path.join(__dirname, 'public', 'contact.html')));
app.get(['/terms', '/privacy'], (req, res) => res.sendFile(path.join(__dirname, 'public', 'terms.html')));

// Build Markdown representation for AI agents requesting Accept: text/markdown
async function buildHomepageMarkdown() {
  const stats = await db.getVoteStats();
  const newsData = await newsService.getNews({ source: 'all' });
  const blogPosts = await db.getBlogPosts({ platform: 'all', status: 'published', limit: 6 });

  const lines = [
    '# Akali Dal Waris Punjab De (ਵਾਰਿਸ ਪੰਜਾਬ ਦੇ)',
    '',
    '> Official digital platform for Akali Dal Waris Punjab De and Sardar Amritpal Singh Khalsa, Member of Parliament from Khadoor Sahib, Punjab (404,430 votes).',
    '',
    '## Live Support Poll',
    `- **Total Recorded Votes**: ${stats.totalVotes}`,
    `- **Top Cities**: ${(stats.topCities || []).map(c => `${c.city} (${c.count})`).join(', ')}`,
    `- **Join Membership**: https://www.adwpd.com/register`,
    '',
    '## Latest Punjab News (2 per Leading Outlet)',
    ...(newsData.articles || []).map(a => `- **[${a.source_name}]** [${a.title}](${a.link}) (${a.pub_date})`),
    '',
    '## Latest Official & Social Blog Posts',
    ...(blogPosts || []).map(p => `- **${p.title}** (${p.source_platform}) — ${p.excerpt || ''}`),
    '',
    '## Organization & Legal Links',
    `- [About](${SITE_URL}/about)`,
    `- [Contact](${SITE_URL}/contact) | Email: contact@akalidalwarispunjabde.org | Tel: +91 183 222 1313`,
    `- [Terms & Privacy Policy](${SITE_URL}/terms)`,
    `- [llms.txt](${SITE_URL}/llms.txt)`,
    `- [MCP Server Card](${SITE_URL}/.well-known/mcp/server-card.json)`,
    ''
  ];
  return lines.join('\n');
}

// Serve frontend SPA with dynamic AdSense / AdMob / Verification Meta Tags, RFC 8288 Link headers, and Markdown negotiation
async function serveIndexWithMeta(req, res) {
  try {
    res.setHeader(
      'Link',
      `<${SITE_URL}/llms.txt>; rel="alternate"; type="text/plain", <${SITE_URL}/>; rel="alternate"; type="text/markdown", <${SITE_URL}/.well-known/mcp/server-card.json>; rel="service-desc"; type="application/json"`
    );

    const accept = (req.headers.accept || '').toLowerCase();
    if (accept.includes('text/markdown') && req.accepts(['text/markdown', 'text/html']) === 'text/markdown') {
      const md = await buildHomepageMarkdown();
      return res.type('text/markdown; charset=utf-8').send(md);
    }

    const htmlPath = path.join(__dirname, 'public', 'index.html');
    let html = fs.readFileSync(htmlPath, 'utf-8');
    const settings = await getAdSettings();

    const metaTags = [];
    if (settings.publisher_id) {
      const pubId = sanitizeAttr(settings.publisher_id);
      metaTags.push(`<meta name="google-adsense-account" content="${pubId}">`);
      if (settings.ads_enabled) {
        metaTags.push(`<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${pubId}" crossorigin="anonymous"></script>`);
      }
    }
    if (settings.google_site_verification) {
      metaTags.push(`<meta name="google-site-verification" content="${sanitizeAttr(settings.google_site_verification)}">`);
    }

    html = html.replace('<!-- DYNAMIC_AD_META_PLACEHOLDER -->', metaTags.join('\n  '));
    res.type('html').send(html);
  } catch (err) {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
}

app.get('/', serveIndexWithMeta);
app.use(serveIndexWithMeta);

// Bootstrap Database and Start Server
async function startServer() {
  console.log('🚀 Initializing Waris Punjab De Platform...');
  await db.initDatabase();
  
  // Start background news sync
  const interval = parseInt(process.env.NEWS_FETCH_INTERVAL || '15', 10);
  newsService.startNewsCron(interval);

  // Start background blog social auto-sync (Facebook, Instagram, YouTube)
  const blogInterval = parseInt(process.env.BLOG_SYNC_INTERVAL || '15', 10);
  blogService.startBlogSyncCron(blogInterval, (summary) => {
    broadcast({ type: 'BLOG_UPDATED', action: 'auto_sync', added: summary.totalAdded });
  });

  // Start daily midnight auto-supporters batch (20 random supporters per day)
  autoSupportersService.startMidnightSupportersCron((result) => {
    broadcast({
      type: 'SUPPORTERS_BULK_UPDATE',
      added: result.added,
      stats: result.stats
    });
  });

  server.listen(PORT, () => {
    console.log(`========================================================`);
    console.log(`🇮🇳 ☬ Waris Punjab De - Amritpal Singh Khalsa Web App`);
    console.log(`🌐 Server running at: http://localhost:${PORT}`);
    console.log(`📊 Real-time WebSocket: ws://localhost:${PORT}`);
    console.log(`🗄️ Database mode: ${db.getDatabaseStatus().mode}`);
    console.log(`========================================================`);
  });
}

startServer().catch(err => {
  console.error('Fatal startup error:', err);
});
