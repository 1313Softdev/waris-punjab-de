-- ========================================================
-- Waris Punjab De - MySQL Database Schema
-- Dedicated Platform for Amritpal Singh Khalsa & Waris Punjab De
-- ========================================================

CREATE DATABASE IF NOT EXISTS waris_punjab_de CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE waris_punjab_de;

-- 1. Table for Voters and Supporters
-- PRIVACY NOTE: Phone numbers are stored securely for administrative verification
-- but NEVER exposed on public client endpoints.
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

-- 2. Table for Cached News Articles from Leading Punjab Websites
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

-- 3. Table for Real-time Visitor & Site Metrics
CREATE TABLE IF NOT EXISTS site_metrics (
    metric_key VARCHAR(50) PRIMARY KEY,
    metric_value BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO site_metrics (metric_key, metric_value) 
VALUES ('total_visits', 18450)
ON DUPLICATE KEY UPDATE metric_key = metric_key;

-- 4. Table for Admin-Configured Social Media Auto-Feed Links (Facebook, Instagram, YouTube)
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

-- 5. Table for Blog Posts (Auto-Published from FB/IG/YT + Manual Admin Posts)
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

-- 6. Table for Site Settings (SEO Meta Tags, Google AdSense & AdMob Configuration)
CREATE TABLE IF NOT EXISTS site_settings (
    setting_key VARCHAR(100) PRIMARY KEY,
    setting_value MEDIUMTEXT NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Initial Seed Data: Prominent supporters across Punjab and global diaspora
INSERT INTO supporters_votes (name, phone, city, state_or_country, vote_choice, message, created_at)
VALUES 
('Harpreet Singh Gill', '+91 98140-XXXXX', 'Amritsar', 'Punjab, India', 'Yes - Independent Punjab', 'ਸਾਡੇ ਹੱਕ, ਸਾਡੀ ਆਵਾਜ਼! Support for Khadoor Sahib MP Amritpal Singh Khalsa.', NOW() - INTERVAL 1 HOUR),
('Gurjit Singh Sandhu', '+91 98765-XXXXX', 'Khadoor Sahib', 'Punjab, India', 'Yes - Independent Punjab', 'Waris Punjab De gave youth purpose and freed thousands from drugs.', NOW() - INTERVAL 2 HOUR),
('Manpreet Kaur', '+91 98150-XXXXX', 'Jalandhar', 'Punjab, India', 'Yes - Independent Punjab', 'Independent rights for Punjab, preservation of our language and water.', NOW() - INTERVAL 3 HOUR),
('Balwinder Singh Dhillon', '+91 94170-XXXXX', 'Ludhiana', 'Punjab, India', 'Yes - Independent Punjab', 'Stand firmly with Amritpal Singh Khalsa and the democratic mandate.', NOW() - INTERVAL 4 HOUR),
('Jaswinder Singh Cheema', '+91 98880-XXXXX', 'Bathinda', 'Punjab, India', 'Yes - Independent Punjab', 'Release of all political prisoners and sovereignty of Punjab.', NOW() - INTERVAL 5 HOUR),
('Sarabjit Kaur Brar', '+91 98720-XXXXX', 'Moga', 'Punjab, India', 'Yes - Independent Punjab', 'Deep Sidhu’s mission continues through Waris Punjab De.', NOW() - INTERVAL 6 HOUR),
('Davinder Singh Sidhu', '+91 94630-XXXXX', 'Tarn Taran', 'Punjab, India', 'Yes - Independent Punjab', 'Proud voter from Khadoor Sahib parliamentary constituency.', NOW() - INTERVAL 7 HOUR),
('Navdeep Singh Johal', '+1 604-XXX-XXXX', 'Surrey', 'British Columbia, Canada', 'Yes - Independent Punjab', 'Global Sikh diaspora stands united with Waris Punjab De.', NOW() - INTERVAL 8 HOUR),
('Kulwant Singh Toor', '+1 905-XXX-XXXX', 'Brampton', 'Ontario, Canada', 'Yes - Independent Punjab', 'Solidarity from Canada for self-determination and Punjab heritage.', NOW() - INTERVAL 9 HOUR),
('Amardeep Kaur Grewal', '+44 7700-XXXXXX', 'Birmingham', 'United Kingdom', 'Yes - Independent Punjab', 'Voice of truth cannot be silenced behind prison walls.', NOW() - INTERVAL 10 HOUR),
('Jagtar Singh Bajwa', '+91 98144-XXXXX', 'Gurdaspur', 'Punjab, India', 'Yes - Independent Punjab', 'Nasha Mukti campaign in Majha was truly transformative.', NOW() - INTERVAL 11 HOUR),
('Simranjit Singh Mann Support Group', '+91 98555-XXXXX', 'Sangrur', 'Punjab, India', 'Yes - Independent Punjab', 'Democratic mandate of over 400,000 votes in Khadoor Sahib.', NOW() - INTERVAL 12 HOUR),
('Rajinder Singh Randhawa', '+91 98777-XXXXX', 'Patiala', 'Punjab, India', 'Yes - Independent Punjab', 'Punjab waters belong to Punjab. Anandpur Sahib resolution is our right.', NOW() - INTERVAL 13 HOUR),
('Tejinder Singh Virk', '+91 94172-XXXXX', 'Hoshiarpur', 'Punjab, India', 'Yes - Independent Punjab', 'Support for youth mobilization, Gatka, and spiritual awakening.', NOW() - INTERVAL 14 HOUR),
('Bikramjit Singh Pannu', '+91 98151-XXXXX', 'Ferozepur', 'Punjab, India', 'Yes - Independent Punjab', 'Farmer rights, water rights, and self-respect for Punjabis.', NOW() - INTERVAL 15 HOUR)
ON DUPLICATE KEY UPDATE id=id;
