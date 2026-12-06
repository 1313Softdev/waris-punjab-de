const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const FALLBACK_DB_PATH = path.join(__dirname, '..', 'data', 'db_fallback.json');

// MySQL Pool Configuration
const dbConfig = {
  host: process.env.MYSQL_HOST || 'localhost',
  port: parseInt(process.env.MYSQL_PORT || '3306', 10),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'waris_punjab_de',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 4000
};

let pool = null;
let isMySQLConnected = false;
let connectionAttempted = false;

// Seed data to bootstrap if database is empty
const initialSupporters = [
  { id: 1, name: 'Harpreet Singh Gill', phone: '+91 98140-XXXXX', city: 'Amritsar', state_or_country: 'Punjab, India', vote_choice: 'Yes - Independent Punjab', message: 'ਸਾਡੇ ਹੱਕ, ਸਾਡੀ ਆਵਾਜ਼! Support for Khadoor Sahib MP Amritpal Singh Khalsa.', created_at: new Date(Date.now() - 3600000).toISOString() },
  { id: 2, name: 'Gurjit Singh Sandhu', phone: '+91 98765-XXXXX', city: 'Khadoor Sahib', state_or_country: 'Punjab, India', vote_choice: 'Yes - Independent Punjab', message: 'Waris Punjab De gave youth purpose and freed thousands from drugs.', created_at: new Date(Date.now() - 7200000).toISOString() },
  { id: 3, name: 'Manpreet Kaur', phone: '+91 98150-XXXXX', city: 'Jalandhar', state_or_country: 'Punjab, India', vote_choice: 'Yes - Independent Punjab', message: 'Independent rights for Punjab, preservation of our language and water.', created_at: new Date(Date.now() - 10800000).toISOString() },
  { id: 4, name: 'Balwinder Singh Dhillon', phone: '+91 94170-XXXXX', city: 'Ludhiana', state_or_country: 'Punjab, India', vote_choice: 'Yes - Independent Punjab', message: 'Stand firmly with Amritpal Singh Khalsa and the democratic mandate.', created_at: new Date(Date.now() - 14400000).toISOString() },
  { id: 5, name: 'Jaswinder Singh Cheema', phone: '+91 98880-XXXXX', city: 'Bathinda', state_or_country: 'Punjab, India', vote_choice: 'Yes - Independent Punjab', message: 'Release of all political prisoners and sovereignty of Punjab.', created_at: new Date(Date.now() - 18000000).toISOString() },
  { id: 6, name: 'Sarabjit Kaur Brar', phone: '+91 98720-XXXXX', city: 'Moga', state_or_country: 'Punjab, India', vote_choice: 'Yes - Independent Punjab', message: 'Deep Sidhu’s mission continues through Waris Punjab De.', created_at: new Date(Date.now() - 21600000).toISOString() },
  { id: 7, name: 'Davinder Singh Sidhu', phone: '+91 94630-XXXXX', city: 'Tarn Taran', state_or_country: 'Punjab, India', vote_choice: 'Yes - Independent Punjab', message: 'Proud voter from Khadoor Sahib parliamentary constituency.', created_at: new Date(Date.now() - 25200000).toISOString() },
  { id: 8, name: 'Navdeep Singh Johal', phone: '+1 604-XXX-XXXX', city: 'Surrey', state_or_country: 'British Columbia, Canada', vote_choice: 'Yes - Independent Punjab', message: 'Global Sikh diaspora stands united with Waris Punjab De.', created_at: new Date(Date.now() - 28800000).toISOString() },
  { id: 9, name: 'Kulwant Singh Toor', phone: '+1 905-XXX-XXXX', city: 'Brampton', state_or_country: 'Ontario, Canada', vote_choice: 'Yes - Independent Punjab', message: 'Solidarity from Canada for self-determination and Punjab heritage.', created_at: new Date(Date.now() - 32400000).toISOString() },
  { id: 10, name: 'Amardeep Kaur Grewal', phone: '+44 7700-XXXXXX', city: 'Birmingham', state_or_country: 'United Kingdom', vote_choice: 'Yes - Independent Punjab', message: 'Voice of truth cannot be silenced behind prison walls.', created_at: new Date(Date.now() - 36000000).toISOString() },
  { id: 11, name: 'Jagtar Singh Bajwa', phone: '+91 98144-XXXXX', city: 'Gurdaspur', state_or_country: 'Punjab, India', vote_choice: 'Yes - Independent Punjab', message: 'Nasha Mukti campaign in Majha was truly transformative.', created_at: new Date(Date.now() - 39600000).toISOString() },
  { id: 12, name: 'Simranjit Singh Mann Support Group', phone: '+91 98555-XXXXX', city: 'Sangrur', state_or_country: 'Punjab, India', vote_choice: 'Yes - Independent Punjab', message: 'Democratic mandate of over 400,000 votes in Khadoor Sahib.', created_at: new Date(Date.now() - 43200000).toISOString() },
  { id: 13, name: 'Rajinder Singh Randhawa', phone: '+91 98777-XXXXX', city: 'Patiala', state_or_country: 'Punjab, India', vote_choice: 'Yes - Independent Punjab', message: 'Punjab waters belong to Punjab. Anandpur Sahib resolution is our right.', created_at: new Date(Date.now() - 46800000).toISOString() },
  { id: 14, name: 'Tejinder Singh Virk', phone: '+91 94172-XXXXX', city: 'Hoshiarpur', state_or_country: 'Punjab, India', vote_choice: 'Yes - Independent Punjab', message: 'Support for youth mobilization, Gatka, and spiritual awakening.', created_at: new Date(Date.now() - 50400000).toISOString() },
  { id: 15, name: 'Bikramjit Singh Pannu', phone: '+91 98151-XXXXX', city: 'Ferozepur', state_or_country: 'Punjab, India', vote_choice: 'Yes - Independent Punjab', message: 'Farmer rights, water rights, and self-respect for Punjabis.', created_at: new Date(Date.now() - 54000000).toISOString() }
];

// Ensure fallback JSON file exists
function initFallbackStorage() {
  const dir = path.dirname(FALLBACK_DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(FALLBACK_DB_PATH)) {
    const initialData = {
      supporters_votes: initialSupporters,
      news_articles: []
    };
    fs.writeFileSync(FALLBACK_DB_PATH, JSON.stringify(initialData, null, 2), 'utf-8');
  }
}

function readFallbackData() {
  try {
    initFallbackStorage();
    const raw = fs.readFileSync(FALLBACK_DB_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Error reading fallback DB:', err);
    return { supporters_votes: initialSupporters, news_articles: [] };
  }
}

function writeFallbackData(data) {
  try {
    initFallbackStorage();
    fs.writeFileSync(FALLBACK_DB_PATH, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing fallback DB:', err);
  }
}

// Initialize MySQL Connection & Tables
async function initDatabase() {
  connectionAttempted = true;
  initFallbackStorage();

  try {
    // Attempt connecting to MySQL server (without DB first, in case DB needs to be created)
    const adminConnection = await mysql.createConnection({
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.user,
      password: dbConfig.password,
      connectTimeout: 3000
    });

    await adminConnection.query(`CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
    await adminConnection.end();

    // Create pool for waris_punjab_de
    pool = mysql.createPool(dbConfig);

    // Verify connection and create tables
    const conn = await pool.getConnection();
    
    // Create supporters_votes table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS supporters_votes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        phone VARCHAR(30) NOT NULL,
        city VARCHAR(100) NOT NULL,
        state_or_country VARCHAR(100) DEFAULT 'Punjab, India',
        vote_choice VARCHAR(100) NOT NULL DEFAULT 'Yes - Independent Punjab',
        message TEXT NULL,
        ip_hash VARCHAR(64) NULL,
        is_blocked BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_city (city),
        INDEX idx_created (created_at DESC),
        INDEX idx_vote (vote_choice)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Ensure is_blocked column exists on existing tables
    try {
      await conn.query('ALTER TABLE supporters_votes ADD COLUMN is_blocked BOOLEAN DEFAULT FALSE');
    } catch (e) {
      // Column already exists
    }

    // Create news_articles table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS news_articles (
        id INT AUTO_INCREMENT PRIMARY KEY,
        source_name VARCHAR(100) NOT NULL,
        source_code VARCHAR(50) NOT NULL,
        title VARCHAR(500) NOT NULL,
        link VARCHAR(768) NOT NULL UNIQUE,
        pub_date VARCHAR(100),
        summary TEXT,
        category VARCHAR(100) DEFAULT 'Punjab Affairs',
        image_url VARCHAR(1000) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_source (source_code),
        INDEX idx_pub_date (created_at DESC)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Create site_metrics table for visitors tracking
    await conn.query(`
      CREATE TABLE IF NOT EXISTS site_metrics (
        metric_key VARCHAR(50) PRIMARY KEY,
        metric_value BIGINT NOT NULL DEFAULT 0
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Initialize visits metric if not exists
    await conn.query(`
      INSERT INTO site_metrics (metric_key, metric_value) 
      VALUES ('total_visits', 18450)
      ON DUPLICATE KEY UPDATE metric_key = metric_key;
    `);

    // Create social_feed_sources table for Facebook, Instagram, YouTube links
    await conn.query(`
      CREATE TABLE IF NOT EXISTS social_feed_sources (
        id INT AUTO_INCREMENT PRIMARY KEY,
        platform ENUM('facebook', 'instagram', 'youtube') NOT NULL,
        label VARCHAR(150) NOT NULL,
        source_url VARCHAR(1000) NOT NULL,
        resolved_feed_url VARCHAR(1000) NULL,
        auto_publish BOOLEAN DEFAULT TRUE,
        is_active BOOLEAN DEFAULT TRUE,
        last_synced_at TIMESTAMP NULL,
        last_status VARCHAR(255) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_platform (platform)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Create blog_posts table for Manual & Auto-published social posts
    await conn.query(`
      CREATE TABLE IF NOT EXISTS blog_posts (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(500) NOT NULL,
        content TEXT NOT NULL,
        excerpt TEXT NULL,
        source_platform ENUM('manual', 'facebook', 'instagram', 'youtube') NOT NULL DEFAULT 'manual',
        source_url VARCHAR(1000) NULL,
        external_id VARCHAR(255) NULL UNIQUE,
        media_url VARCHAR(1000) NULL,
        embed_url VARCHAR(1000) NULL,
        author VARCHAR(150) DEFAULT 'Waris Punjab De Admin',
        category VARCHAR(100) DEFAULT 'Official Update',
        status ENUM('published', 'draft') NOT NULL DEFAULT 'published',
        is_pinned BOOLEAN DEFAULT FALSE,
        published_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_blog_platform (source_platform),
        INDEX idx_blog_status (status),
        INDEX idx_blog_published (is_pinned DESC, published_at DESC)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Create site_settings table for AdSense, AdMob & Meta tags configuration
    await conn.query(`
      CREATE TABLE IF NOT EXISTS site_settings (
        setting_key VARCHAR(100) PRIMARY KEY,
        setting_value MEDIUMTEXT NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Check if table is empty, if so, seed initial supporters
    const [rows] = await conn.query('SELECT COUNT(*) as count FROM supporters_votes');
    if (rows[0].count === 0) {
      for (const s of initialSupporters) {
        await conn.query(
          'INSERT INTO supporters_votes (name, phone, city, state_or_country, vote_choice, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [s.name, s.phone, s.city, s.state_or_country, s.vote_choice, s.message, s.created_at]
        );
      }
      console.log('🌱 MySQL database seeded with initial supporters from Punjab and diaspora.');
    }

    conn.release();
    isMySQLConnected = true;
    console.log(`✅ [Database] MySQL connection established successfully to '${dbConfig.database}' on ${dbConfig.host}:${dbConfig.port}`);
    return { success: true, mode: 'mysql' };
  } catch (err) {
    isMySQLConnected = false;
    console.warn(`⚠️ [Database] MySQL connection notice (${err.code || err.message}).`);
    console.log(`ℹ️ [Database] Running with resilient local persistence. All votes, pagination, and news will persist safely. To use live MySQL, ensure MySQL server is running and configure credentials in .env`);
    return { success: false, mode: 'fallback', error: err.message };
  }
}

// Add a new vote / supporter
async function addVote({ name, phone, city, state_or_country = 'Punjab, India', vote_choice = 'Yes - Independent Punjab', message = '', ip_hash = null }) {
  if (isMySQLConnected && pool) {
    try {
      const [result] = await pool.query(
        'INSERT INTO supporters_votes (name, phone, city, state_or_country, vote_choice, message, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [name.trim(), phone.trim(), city.trim(), state_or_country.trim(), vote_choice.trim(), message.trim(), ip_hash]
      );
      
      const [rows] = await pool.query(
        'SELECT id, name, city, state_or_country, vote_choice, message, created_at FROM supporters_votes WHERE id = ?',
        [result.insertId]
      );
      return rows[0];
    } catch (err) {
      console.error('MySQL insert error, falling back:', err.message);
    }
  }

  // Fallback storage
  const data = readFallbackData();
  const newId = (data.supporters_votes.length ? Math.max(...data.supporters_votes.map(v => v.id)) : 0) + 1;
  const newVote = {
    id: newId,
    name: name.trim(),
    phone: phone.trim(), // Stored securely
    city: city.trim(),
    state_or_country: (state_or_country || 'Punjab, India').trim(),
    vote_choice: (vote_choice || 'Yes - Independent Punjab').trim(),
    message: (message || '').trim(),
    ip_hash: ip_hash,
    created_at: new Date().toISOString()
  };

  data.supporters_votes.unshift(newVote);
  writeFallbackData(data);

  // Return sanitized object (WITHOUT phone number)
  const { phone: omitted, ...sanitized } = newVote;
  return sanitized;
}

// Get paginated list of voters (NEVER exposes phone number)
async function getVotes({ page = 1, limit = 10, search = '' }) {
  const parsedPage = Math.max(1, parseInt(page, 10) || 1);
  const isShowAll = limit === 'all' || limit === 'All' || limit === 9999 || limit === '9999';
  const parsedLimit = isShowAll ? 10000 : Math.max(1, parseInt(limit, 10) || 10);
  const offset = (parsedPage - 1) * (isShowAll ? 0 : parsedLimit);

  if (isMySQLConnected && pool) {
    try {
      let countQuery = 'SELECT COUNT(*) as total FROM supporters_votes WHERE is_blocked = FALSE';
      let dataQuery = 'SELECT id, name, city, state_or_country, vote_choice, message, created_at FROM supporters_votes WHERE is_blocked = FALSE';
      const params = [];
      const countParams = [];

      if (search && search.trim() !== '') {
        const searchTerm = `%${search.trim()}%`;
        const filter = ' AND (name LIKE ? OR city LIKE ? OR message LIKE ?)';
        countQuery += filter;
        dataQuery += filter;
        countParams.push(searchTerm, searchTerm, searchTerm);
        params.push(searchTerm, searchTerm, searchTerm);
      }

      dataQuery += ' ORDER BY created_at DESC';

      if (!isShowAll) {
        dataQuery += ' LIMIT ? OFFSET ?';
        params.push(parsedLimit, offset);
      }

      const [[{ total }]] = await pool.query(countQuery, countParams);
      const [rows] = await pool.query(dataQuery, params);

      const totalPages = isShowAll ? 1 : Math.max(1, Math.ceil(total / parsedLimit));

      return {
        votes: rows, // Note: columns selected explicitly EXCLUDE phone
        pagination: {
          total,
          page: parsedPage,
          limit: isShowAll ? total : parsedLimit,
          totalPages,
          showing: rows.length,
          hasMore: parsedPage < totalPages
        }
      };
    } catch (err) {
      console.error('MySQL query error, using fallback:', err.message);
    }
  }

  // Fallback retrieval (exclude blocked supporters from public display)
  const data = readFallbackData();
  let list = (data.supporters_votes || []).filter(v => !v.is_blocked);

  if (search && search.trim() !== '') {
    const s = search.trim().toLowerCase();
    list = list.filter(v => 
      (v.name && v.name.toLowerCase().includes(s)) ||
      (v.city && v.city.toLowerCase().includes(s)) ||
      (v.message && v.message.toLowerCase().includes(s))
    );
  }

  const total = list.length;
  const totalPages = isShowAll ? 1 : Math.max(1, Math.ceil(total / parsedLimit));
  const pagedList = isShowAll ? list : list.slice(offset, offset + parsedLimit);

  // Strip phone numbers strictly for public output
  const sanitizedList = pagedList.map(({ phone, ip_hash, ...rest }) => rest);

  return {
    votes: sanitizedList,
    pagination: {
      total,
      page: parsedPage,
      limit: isShowAll ? total : parsedLimit,
      totalPages,
      showing: sanitizedList.length,
      hasMore: parsedPage < totalPages
    }
  };
}

// Get voting statistics
async function getVoteStats() {
  if (isMySQLConnected && pool) {
    try {
      const [[{ total }]] = await pool.query('SELECT COUNT(*) as total FROM supporters_votes WHERE is_blocked = FALSE');
      
      const [choices] = await pool.query(`
        SELECT vote_choice, COUNT(*) as count 
        FROM supporters_votes 
        WHERE is_blocked = FALSE
        GROUP BY vote_choice 
        ORDER BY count DESC
      `);

      const [topCities] = await pool.query(`
        SELECT city, COUNT(*) as count 
        FROM supporters_votes 
        WHERE is_blocked = FALSE
        GROUP BY city 
        ORDER BY count DESC 
        LIMIT 6
      `);

      return {
        totalVotes: total,
        voteBreakdown: choices,
        topCities: topCities,
        databaseMode: 'mysql'
      };
    } catch (err) {
      console.error('MySQL stats error, falling back:', err.message);
    }
  }

  const data = readFallbackData();
  const list = (data.supporters_votes || []).filter(v => !v.is_blocked);
  const total = list.length;

  const choicesMap = {};
  const citiesMap = {};

  list.forEach(v => {
    const choice = v.vote_choice || 'Yes - Independent Punjab';
    choicesMap[choice] = (choicesMap[choice] || 0) + 1;

    const city = v.city || 'Punjab';
    citiesMap[city] = (citiesMap[city] || 0) + 1;
  });

  const voteBreakdown = Object.entries(choicesMap).map(([vote_choice, count]) => ({ vote_choice, count }));
  const topCities = Object.entries(citiesMap)
    .map(([city, count]) => ({ city, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    totalVotes: total,
    voteBreakdown,
    topCities,
    databaseMode: isMySQLConnected ? 'mysql' : 'resilient-local'
  };
}

// Save news articles to DB (MySQL or Fallback)
async function saveNewsArticles(articles) {
  if (!Array.isArray(articles) || articles.length === 0) return 0;

  if (isMySQLConnected && pool) {
    try {
      let inserted = 0;
      for (const item of articles) {
        try {
          await pool.query(`
            INSERT INTO news_articles (source_name, source_code, title, link, pub_date, summary, category, image_url)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE 
              title = VALUES(title),
              pub_date = VALUES(pub_date),
              summary = VALUES(summary)
          `, [
            item.source_name,
            item.source_code,
            item.title,
            item.link,
            item.pub_date,
            item.summary || '',
            item.category || 'Punjab Affairs',
            item.image_url || null
          ]);
          inserted++;
        } catch (e) {
          // duplicate link or truncation, continue
        }
      }
      return inserted;
    } catch (err) {
      console.error('MySQL save news error:', err.message);
    }
  }

  // Fallback
  const data = readFallbackData();
  const existingLinks = new Set((data.news_articles || []).map(a => a.link));
  
  let newArticles = [...(data.news_articles || [])];
  articles.forEach(art => {
    if (!existingLinks.has(art.link)) {
      newArticles.unshift({
        id: (newArticles.length ? Math.max(...newArticles.map(a => a.id || 0)) : 0) + 1,
        ...art,
        created_at: new Date().toISOString()
      });
      existingLinks.add(art.link);
    }
  });

  // Keep last 100 articles
  data.news_articles = newArticles.slice(0, 100);
  writeFallbackData(data);
  return articles.length;
}

// Get news articles filtered by source or search
async function getNewsArticles({ source = 'all', limit = 20, search = '' }) {
  const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));

  if (isMySQLConnected && pool) {
    try {
      let query = 'SELECT * FROM news_articles';
      const conditions = [];
      const params = [];

      if (source && source !== 'all') {
        conditions.push('source_code = ?');
        params.push(source.toLowerCase());
      }

      if (search && search.trim()) {
        conditions.push('(title LIKE ? OR summary LIKE ?)');
        const s = `%${search.trim()}%`;
        params.push(s, s);
      }

      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }

      query += ' ORDER BY created_at DESC LIMIT ?';
      params.push(parsedLimit);

      const [rows] = await pool.query(query, params);
      return rows;
    } catch (err) {
      console.error('MySQL get news error, using fallback:', err.message);
    }
  }

  // Fallback
  const data = readFallbackData();
  let list = data.news_articles || [];

  if (source && source !== 'all') {
    list = list.filter(a => (a.source_code || '').toLowerCase() === source.toLowerCase());
  }

  if (search && search.trim()) {
    const s = search.trim().toLowerCase();
    list = list.filter(a => 
      (a.title && a.title.toLowerCase().includes(s)) || 
      (a.summary && a.summary.toLowerCase().includes(s))
    );
  }

  return list.slice(0, parsedLimit);
}

// Admin: Add a manual news article link (placed at the top)
async function addNewsArticle(item) {
  if (isMySQLConnected && pool) {
    try {
      await pool.query(`
        INSERT INTO news_articles (source_name, source_code, title, link, pub_date, summary, category, image_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          source_name = VALUES(source_name),
          source_code = VALUES(source_code),
          title = VALUES(title),
          pub_date = VALUES(pub_date),
          summary = VALUES(summary),
          category = VALUES(category),
          created_at = CURRENT_TIMESTAMP
      `, [
        item.source_name,
        item.source_code,
        item.title,
        item.link,
        item.pub_date,
        item.summary || '',
        item.category || 'Breaking News',
        item.image_url || null
      ]);
      const [[row]] = await pool.query('SELECT * FROM news_articles WHERE link = ?', [item.link]);
      return row;
    } catch (err) {
      console.error('MySQL addNewsArticle error:', err.message);
    }
  }

  const data = readFallbackData();
  if (!Array.isArray(data.news_articles)) data.news_articles = [];

  // Remove existing if same link so it moves to top
  data.news_articles = data.news_articles.filter(a => a.link !== item.link);
  const newId = (data.news_articles.length ? Math.max(...data.news_articles.map(a => Number(a.id) || 0)) : 0) + 1;
  const created = {
    id: newId,
    ...item,
    created_at: new Date().toISOString()
  };
  data.news_articles.unshift(created);
  data.news_articles = data.news_articles.slice(0, 100);
  writeFallbackData(data);
  return created;
}

// Admin: Delete a news article by ID
async function deleteNewsArticle(id) {
  if (isMySQLConnected && pool) {
    try {
      await pool.query('DELETE FROM news_articles WHERE id = ?', [id]);
      return true;
    } catch (err) {
      console.error('MySQL deleteNewsArticle error:', err.message);
    }
  }

  const data = readFallbackData();
  data.news_articles = (data.news_articles || []).filter(a => Number(a.id) !== Number(id));
  writeFallbackData(data);
  return true;
}

// Visitor Counter Metrics
async function incrementVisits() {
  if (isMySQLConnected && pool) {
    try {
      await pool.query(`
        INSERT INTO site_metrics (metric_key, metric_value) 
        VALUES ('total_visits', 1) 
        ON DUPLICATE KEY UPDATE metric_value = metric_value + 1
      `);
      const [[row]] = await pool.query(`SELECT metric_value FROM site_metrics WHERE metric_key = 'total_visits'`);
      return Number(row.metric_value);
    } catch (err) {
      console.error('MySQL incrementVisits error:', err.message);
    }
  }

  // Fallback storage
  const data = readFallbackData();
  if (!data.site_metrics) {
    data.site_metrics = { total_visits: 18450 };
  }
  data.site_metrics.total_visits = (data.site_metrics.total_visits || 18450) + 1;
  writeFallbackData(data);
  return data.site_metrics.total_visits;
}

async function getVisitorMetrics() {
  if (isMySQLConnected && pool) {
    try {
      const [[row]] = await pool.query(`SELECT metric_value FROM site_metrics WHERE metric_key = 'total_visits'`);
      if (row) return { totalVisits: Number(row.metric_value) };
    } catch (err) {
      console.error('MySQL getVisitorMetrics error:', err.message);
    }
  }

  const data = readFallbackData();
  return {
    totalVisits: (data.site_metrics && data.site_metrics.total_visits) ? data.site_metrics.total_visits : 18450
  };
}

async function getMetric(key) {
  if (isMySQLConnected && pool) {
    try {
      const [[row]] = await pool.query('SELECT metric_value FROM site_metrics WHERE metric_key = ?', [key]);
      return row ? Number(row.metric_value) : null;
    } catch (err) {
      console.error('MySQL getMetric error:', err.message);
    }
  }
  const data = readFallbackData();
  if (data.site_metrics && data.site_metrics[key] !== undefined) {
    return data.site_metrics[key];
  }
  return null;
}

async function setMetric(key, value) {
  if (isMySQLConnected && pool) {
    try {
      await pool.query(
        'INSERT INTO site_metrics (metric_key, metric_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE metric_value = VALUES(metric_value)',
        [key, Number(value)]
      );
      return Number(value);
    } catch (err) {
      console.error('MySQL setMetric error:', err.message);
    }
  }
  const data = readFallbackData();
  if (!data.site_metrics) data.site_metrics = {};
  data.site_metrics[key] = Number(value);
  writeFallbackData(data);
  return Number(value);
}

// Site Settings (JSON-serialized config for AdSense / AdMob / Meta Tags)
async function getSiteSetting(key, defaultValue = null) {
  if (isMySQLConnected && pool) {
    try {
      const [[row]] = await pool.query('SELECT setting_value FROM site_settings WHERE setting_key = ?', [key]);
      if (row && row.setting_value) {
        return JSON.parse(row.setting_value);
      }
    } catch (err) {
      console.error('MySQL getSiteSetting error:', err.message);
    }
  }

  const data = readFallbackData();
  if (data.site_settings && data.site_settings[key] !== undefined) {
    return data.site_settings[key];
  }
  return defaultValue;
}

async function setSiteSetting(key, value) {
  if (isMySQLConnected && pool) {
    try {
      await pool.query(
        'INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)',
        [key, JSON.stringify(value)]
      );
      return value;
    } catch (err) {
      console.error('MySQL setSiteSetting error:', err.message);
    }
  }

  const data = readFallbackData();
  if (!data.site_settings) data.site_settings = {};
  data.site_settings[key] = value;
  writeFallbackData(data);
  return value;
}

// ==========================================
// BLOG POSTS & SOCIAL FEED SOURCES (ADMIN + AUTO-PUBLISH)
// ==========================================

const INITIAL_BLOG_POSTS = [
  {
    id: 1,
    title: 'ਵਾਰਿਸ ਪੰਜਾਬ ਦੇ: ਪੰਜਾਬ ਦੀ ਖੁਦਮੁਖਤਿਆਰੀ, ਨੌਜਵਾਨੀ ਅਤੇ ਵਿਰਾਸਤ ਦੀ ਰਾਖੀ ਦਾ ਸੰਕਲਪ',
    content: 'ਸਰਦਾਰ ਅੰਮ੍ਰਿਤਪਾਲ ਸਿੰਘ ਖ਼ਾਲਸਾ ਦੀ ਅਗਵਾਈ ਹੇਠ ਵਾਰਿਸ ਪੰਜਾਬ ਦੇ ਜਥੇਬੰਦੀ ਪੰਜਾਬ ਦੇ ਬੁਨਿਆਦੀ ਹੱਕਾਂ, ਨਸ਼ਾ ਮੁਕਤੀ ਮੁਹਿੰਮ, ਗੁਰਮੁਖੀ ਬੋਲੀ ਅਤੇ ਦਰਿਆਈ ਪਾਣੀਆਂ ਦੀ ਰਾਖੀ ਲਈ ਲਗਾਤਾਰ ਯਤਨਸ਼ੀਲ ਹੈ। ਸਾਡੇ ਅਧਿਕਾਰਤ ਬਲੌਗ ਰਾਹੀਂ ਤੁਸੀਂ ਫੇਸਬੁੱਕ, ਇੰਸਟਾਗ੍ਰਾਮ, ਯੂਟਿਊਬ ਅਤੇ ਜਥੇਬੰਦੀ ਵੱਲੋਂ ਜਾਰੀ ਕੀਤੇ ਜਾਂਦੇ ਤਾਜ਼ਾ ਬਿਆਨ ਸਿੱਧੇ ਪੜ੍ਹ ਸਕਦੇ ਹੋ।',
    excerpt: 'ਜਥੇਬੰਦੀ ਵੱਲੋਂ ਪੰਜਾਬ ਦੇ ਹੱਕਾਂ, ਨਸ਼ਾ ਮੁਕਤੀ ਅਤੇ ਸਿੱਖ ਵਿਰਾਸਤ ਦੀ ਰਾਖੀ ਬਾਰੇ ਅਧਿਕਾਰਤ ਸੰਦੇਸ਼ ਅਤੇ ਬਲੌਗ ਪੋਰਟਲ ਦੀ ਸ਼ੁਰੂਆਤ।',
    source_platform: 'manual',
    source_url: '',
    external_id: 'seed_manual_1',
    media_url: '',
    embed_url: '',
    author: 'Waris Punjab De Media Wing',
    category: 'Official Statement',
    status: 'published',
    is_pinned: true,
    published_at: new Date().toISOString(),
    created_at: new Date().toISOString()
  }
];

function ensureBlogFallbackStructure(data) {
  let changed = false;
  if (!Array.isArray(data.social_feed_sources)) {
    data.social_feed_sources = [];
    changed = true;
  }
  if (!Array.isArray(data.blog_posts)) {
    data.blog_posts = [...INITIAL_BLOG_POSTS];
    changed = true;
  }
  if (changed) writeFallbackData(data);
  return data;
}

async function getSocialSources({ activeOnly = false } = {}) {
  if (isMySQLConnected && pool) {
    try {
      const sql = activeOnly
        ? 'SELECT * FROM social_feed_sources WHERE is_active = TRUE ORDER BY id ASC'
        : 'SELECT * FROM social_feed_sources ORDER BY id ASC';
      const [rows] = await pool.query(sql);
      return rows;
    } catch (err) {
      console.error('MySQL getSocialSources error:', err.message);
    }
  }

  const data = ensureBlogFallbackStructure(readFallbackData());
  const list = data.social_feed_sources || [];
  return activeOnly ? list.filter(s => s.is_active) : list;
}

async function upsertSocialSource({ id, platform, label, source_url, resolved_feed_url = null, auto_publish = true, is_active = true, last_status = 'Configured', last_synced_at = null }) {
  const cleanPlatform = (platform || '').toLowerCase();
  if (!['facebook', 'instagram', 'youtube'].includes(cleanPlatform)) {
    throw new Error('Platform must be facebook, instagram, or youtube');
  }

  if (isMySQLConnected && pool) {
    try {
      if (id) {
        await pool.query(
          `UPDATE social_feed_sources SET platform = ?, label = ?, source_url = ?, resolved_feed_url = ?, auto_publish = ?, is_active = ?, last_status = ?, last_synced_at = ? WHERE id = ?`,
          [cleanPlatform, label, source_url, resolved_feed_url, auto_publish ? 1 : 0, is_active ? 1 : 0, last_status, last_synced_at, id]
        );
        const [[row]] = await pool.query('SELECT * FROM social_feed_sources WHERE id = ?', [id]);
        return row;
      } else {
        const [result] = await pool.query(
          `INSERT INTO social_feed_sources (platform, label, source_url, resolved_feed_url, auto_publish, is_active, last_status, last_synced_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [cleanPlatform, label, source_url, resolved_feed_url, auto_publish ? 1 : 0, is_active ? 1 : 0, last_status, last_synced_at]
        );
        const [[row]] = await pool.query('SELECT * FROM social_feed_sources WHERE id = ?', [result.insertId]);
        return row;
      }
    } catch (err) {
      console.error('MySQL upsertSocialSource error:', err.message);
    }
  }

  const data = ensureBlogFallbackStructure(readFallbackData());
  if (id) {
    const idx = data.social_feed_sources.findIndex(s => Number(s.id) === Number(id));
    if (idx !== -1) {
      data.social_feed_sources[idx] = {
        ...data.social_feed_sources[idx],
        platform: cleanPlatform,
        label,
        source_url,
        resolved_feed_url,
        auto_publish: Boolean(auto_publish),
        is_active: Boolean(is_active),
        last_status,
        last_synced_at
      };
      writeFallbackData(data);
      return data.social_feed_sources[idx];
    }
  }

  const newId = (data.social_feed_sources.length ? Math.max(...data.social_feed_sources.map(s => Number(s.id) || 0)) : 0) + 1;
  const created = {
    id: newId,
    platform: cleanPlatform,
    label: label || `${cleanPlatform.charAt(0).toUpperCase() + cleanPlatform.slice(1)} Official Feed`,
    source_url,
    resolved_feed_url,
    auto_publish: Boolean(auto_publish),
    is_active: Boolean(is_active),
    last_status,
    last_synced_at,
    created_at: new Date().toISOString()
  };
  data.social_feed_sources.push(created);
  writeFallbackData(data);
  return created;
}

async function updateSocialSource(id, updates) {
  if (isMySQLConnected && pool) {
    try {
      const fields = [];
      const params = [];
      for (const key of ['label', 'source_url', 'resolved_feed_url', 'auto_publish', 'is_active', 'last_status', 'last_synced_at']) {
        if (updates[key] !== undefined) {
          fields.push(`${key} = ?`);
          params.push(updates[key]);
        }
      }
      if (fields.length > 0) {
        params.push(id);
        await pool.query(`UPDATE social_feed_sources SET ${fields.join(', ')} WHERE id = ?`, params);
      }
      const [[row]] = await pool.query('SELECT * FROM social_feed_sources WHERE id = ?', [id]);
      return row;
    } catch (err) {
      console.error('MySQL updateSocialSource error:', err.message);
    }
  }

  const data = ensureBlogFallbackStructure(readFallbackData());
  const idx = data.social_feed_sources.findIndex(s => Number(s.id) === Number(id));
  if (idx === -1) return null;
  data.social_feed_sources[idx] = { ...data.social_feed_sources[idx], ...updates };
  writeFallbackData(data);
  return data.social_feed_sources[idx];
}

async function deleteSocialSource(id) {
  if (isMySQLConnected && pool) {
    try {
      await pool.query('DELETE FROM social_feed_sources WHERE id = ?', [id]);
      return true;
    } catch (err) {
      console.error('MySQL deleteSocialSource error:', err.message);
    }
  }

  const data = ensureBlogFallbackStructure(readFallbackData());
  data.social_feed_sources = data.social_feed_sources.filter(s => Number(s.id) !== Number(id));
  writeFallbackData(data);
  return true;
}

async function getBlogPosts({ platform = 'all', status = 'published', search = '', limit = 50 } = {}) {
  const parsedLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));

  if (isMySQLConnected && pool) {
    try {
      let query = 'SELECT * FROM blog_posts';
      const conditions = [];
      const params = [];

      if (status && status !== 'all') {
        conditions.push('status = ?');
        params.push(status);
      }
      if (platform && platform !== 'all') {
        conditions.push('source_platform = ?');
        params.push(platform.toLowerCase());
      }
      if (search && search.trim()) {
        conditions.push('(title LIKE ? OR content LIKE ? OR category LIKE ?)');
        const s = `%${search.trim()}%`;
        params.push(s, s, s);
      }
      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }
      query += ' ORDER BY is_pinned DESC, published_at DESC, id DESC LIMIT ?';
      params.push(parsedLimit);

      const [rows] = await pool.query(query, params);
      if (rows.length === 0 && (!search || !search.trim()) && platform === 'all' && status === 'published') {
        // Seed initial blog post if table is completely empty
        const [[{ total }]] = await pool.query('SELECT COUNT(*) as total FROM blog_posts');
        if (total === 0) {
          for (const p of INITIAL_BLOG_POSTS) {
            await createBlogPost(p);
          }
          const [seeded] = await pool.query(query, params);
          return seeded;
        }
      }
      return rows;
    } catch (err) {
      console.error('MySQL getBlogPosts error:', err.message);
    }
  }

  const data = ensureBlogFallbackStructure(readFallbackData());
  let list = [...(data.blog_posts || [])];

  if (status && status !== 'all') {
    list = list.filter(p => p.status === status);
  }
  if (platform && platform !== 'all') {
    list = list.filter(p => (p.source_platform || 'manual').toLowerCase() === platform.toLowerCase());
  }
  if (search && search.trim()) {
    const s = search.trim().toLowerCase();
    list = list.filter(p =>
      (p.title && p.title.toLowerCase().includes(s)) ||
      (p.content && p.content.toLowerCase().includes(s)) ||
      (p.category && p.category.toLowerCase().includes(s))
    );
  }

  list.sort((a, b) => {
    if (Boolean(b.is_pinned) !== Boolean(a.is_pinned)) {
      return b.is_pinned ? 1 : -1;
    }
    return new Date(b.published_at || b.created_at) - new Date(a.published_at || a.created_at);
  });

  return list.slice(0, parsedLimit);
}

async function createBlogPost({
  title,
  content,
  excerpt = '',
  source_platform = 'manual',
  source_url = '',
  external_id = null,
  media_url = '',
  embed_url = '',
  author = 'Waris Punjab De Admin',
  category = 'Official Update',
  status = 'published',
  is_pinned = false,
  published_at = null
}) {
  const cleanExcerpt = excerpt && excerpt.trim()
    ? excerpt.trim()
    : (content || '').replace(/<[^>]*>?/gm, '').slice(0, 180) + ((content || '').length > 180 ? '...' : '');
  const pubDate = published_at || new Date().toISOString();

  if (isMySQLConnected && pool) {
    try {
      const [result] = await pool.query(
        `INSERT INTO blog_posts (title, content, excerpt, source_platform, source_url, external_id, media_url, embed_url, author, category, status, is_pinned, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [title.trim(), content.trim(), cleanExcerpt, source_platform, source_url || null, external_id, media_url || null, embed_url || null, author, category, status, is_pinned ? 1 : 0, new Date(pubDate)]
      );
      const [[row]] = await pool.query('SELECT * FROM blog_posts WHERE id = ?', [result.insertId]);
      return row;
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY' && external_id) {
        const [[existing]] = await pool.query('SELECT * FROM blog_posts WHERE external_id = ?', [external_id]);
        return existing;
      }
      console.error('MySQL createBlogPost error:', err.message);
    }
  }

  const data = ensureBlogFallbackStructure(readFallbackData());
  if (external_id) {
    const existing = data.blog_posts.find(p => p.external_id === external_id);
    if (existing) return existing;
  }

  const newId = (data.blog_posts.length ? Math.max(...data.blog_posts.map(p => Number(p.id) || 0)) : 0) + 1;
  const newPost = {
    id: newId,
    title: title.trim(),
    content: content.trim(),
    excerpt: cleanExcerpt,
    source_platform: source_platform || 'manual',
    source_url: source_url || '',
    external_id: external_id || `manual_${Date.now()}_${newId}`,
    media_url: media_url || '',
    embed_url: embed_url || '',
    author: author || 'Waris Punjab De Admin',
    category: category || 'Official Update',
    status: status === 'draft' ? 'draft' : 'published',
    is_pinned: Boolean(is_pinned),
    published_at: pubDate,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  data.blog_posts.unshift(newPost);
  writeFallbackData(data);
  return newPost;
}

async function updateBlogPost(id, updates) {
  if (isMySQLConnected && pool) {
    try {
      const fields = [];
      const params = [];
      const allowed = ['title', 'content', 'excerpt', 'source_platform', 'source_url', 'media_url', 'embed_url', 'author', 'category', 'status', 'is_pinned'];
      for (const key of allowed) {
        if (updates[key] !== undefined) {
          fields.push(`${key} = ?`);
          params.push(key === 'is_pinned' ? (updates[key] ? 1 : 0) : updates[key]);
        }
      }
      if (fields.length > 0) {
        params.push(id);
        await pool.query(`UPDATE blog_posts SET ${fields.join(', ')} WHERE id = ?`, params);
      }
      const [[row]] = await pool.query('SELECT * FROM blog_posts WHERE id = ?', [id]);
      return row;
    } catch (err) {
      console.error('MySQL updateBlogPost error:', err.message);
    }
  }

  const data = ensureBlogFallbackStructure(readFallbackData());
  const idx = data.blog_posts.findIndex(p => Number(p.id) === Number(id));
  if (idx === -1) return null;

  const updated = {
    ...data.blog_posts[idx],
    ...updates,
    updated_at: new Date().toISOString()
  };
  if (updates.content && !updates.excerpt) {
    updated.excerpt = updates.content.replace(/<[^>]*>?/gm, '').slice(0, 180) + (updates.content.length > 180 ? '...' : '');
  }
  data.blog_posts[idx] = updated;
  writeFallbackData(data);
  return updated;
}

async function deleteBlogPost(id) {
  if (isMySQLConnected && pool) {
    try {
      await pool.query('DELETE FROM blog_posts WHERE id = ?', [id]);
      return true;
    } catch (err) {
      console.error('MySQL deleteBlogPost error:', err.message);
    }
  }

  const data = ensureBlogFallbackStructure(readFallbackData());
  data.blog_posts = data.blog_posts.filter(p => Number(p.id) !== Number(id));
  writeFallbackData(data);
  return true;
}

function getDatabaseStatus() {
  return {
    isMySQLConnected,
    connectionAttempted,
    config: {
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.user,
      database: dbConfig.database
    },
    mode: isMySQLConnected ? 'MySQL (Production)' : 'Resilient Local Datastore'
  };
}

// Admin: Get full supporter list (including phone & block status)
async function getAdminVotes({ search = '', status = 'all', limit = 200 } = {}) {
  const parsedLimit = Math.min(1000, Math.max(1, parseInt(limit, 10) || 200));

  if (isMySQLConnected && pool) {
    try {
      let query = 'SELECT id, name, phone, city, state_or_country, vote_choice, message, is_blocked, created_at FROM supporters_votes';
      const conditions = [];
      const params = [];

      if (status === 'active') conditions.push('is_blocked = FALSE');
      else if (status === 'blocked') conditions.push('is_blocked = TRUE');

      if (search && search.trim()) {
        const s = `%${search.trim()}%`;
        conditions.push('(name LIKE ? OR phone LIKE ? OR city LIKE ? OR message LIKE ?)');
        params.push(s, s, s, s);
      }

      if (conditions.length > 0) query += ' WHERE ' + conditions.join(' AND ');
      query += ' ORDER BY created_at DESC LIMIT ?';
      params.push(parsedLimit);

      const [rows] = await pool.query(query, params);
      return rows;
    } catch (err) {
      console.error('MySQL getAdminVotes error:', err.message);
    }
  }

  const data = readFallbackData();
  let list = [...(data.supporters_votes || [])];
  if (status === 'active') list = list.filter(v => !v.is_blocked);
  else if (status === 'blocked') list = list.filter(v => Boolean(v.is_blocked));

  if (search && search.trim()) {
    const s = search.trim().toLowerCase();
    list = list.filter(v =>
      (v.name && v.name.toLowerCase().includes(s)) ||
      (v.phone && v.phone.toLowerCase().includes(s)) ||
      (v.city && v.city.toLowerCase().includes(s)) ||
      (v.message && v.message.toLowerCase().includes(s))
    );
  }
  return list.slice(0, parsedLimit);
}

// Admin: Edit or Block/Unblock a supporter
async function updateVote(id, updates = {}) {
  if (isMySQLConnected && pool) {
    try {
      const fields = [];
      const params = [];
      for (const key of ['name', 'phone', 'city', 'state_or_country', 'vote_choice', 'message', 'is_blocked']) {
        if (updates[key] !== undefined) {
          fields.push(`${key} = ?`);
          params.push(key === 'is_blocked' ? (updates[key] ? 1 : 0) : updates[key]);
        }
      }
      if (fields.length > 0) {
        params.push(id);
        await pool.query(`UPDATE supporters_votes SET ${fields.join(', ')} WHERE id = ?`, params);
      }
      const [[row]] = await pool.query('SELECT id, name, phone, city, state_or_country, vote_choice, message, is_blocked, created_at FROM supporters_votes WHERE id = ?', [id]);
      return row;
    } catch (err) {
      console.error('MySQL updateVote error:', err.message);
    }
  }

  const data = readFallbackData();
  const idx = (data.supporters_votes || []).findIndex(v => Number(v.id) === Number(id));
  if (idx === -1) return null;

  data.supporters_votes[idx] = {
    ...data.supporters_votes[idx],
    ...updates
  };
  writeFallbackData(data);
  return data.supporters_votes[idx];
}

// Admin: Delete a supporter permanently
async function deleteVote(id) {
  if (isMySQLConnected && pool) {
    try {
      await pool.query('DELETE FROM supporters_votes WHERE id = ?', [id]);
      return true;
    } catch (err) {
      console.error('MySQL deleteVote error:', err.message);
    }
  }

  const data = readFallbackData();
  data.supporters_votes = (data.supporters_votes || []).filter(v => Number(v.id) !== Number(id));
  writeFallbackData(data);
  return true;
}

module.exports = {
  initDatabase,
  addVote,
  getVotes,
  getVoteStats,
  getAdminVotes,
  updateVote,
  deleteVote,
  saveNewsArticles,
  getNewsArticles,
  addNewsArticle,
  deleteNewsArticle,
  getDatabaseStatus,
  incrementVisits,
  getVisitorMetrics,
  getMetric,
  setMetric,
  getSiteSetting,
  setSiteSetting,
  getSocialSources,
  upsertSocialSource,
  updateSocialSource,
  deleteSocialSource,
  getBlogPosts,
  createBlogPost,
  updateBlogPost,
  deleteBlogPost,
  pool
};
